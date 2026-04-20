'use client';

import { useState } from 'react';
import { useWriteContract, usePublicClient, useAccount } from 'wagmi';
import { ADDRESSES } from '@/constants/addresses';
import { AAVE_POOL_ABI, ERC4626_ABI, ERC20_ABI, UNISWAP_NFT_PM_ABI, UNISWAP_POOL_ABI } from '@/constants/abis';
import type { AllocationPlan } from '@/types';
import { saveDepositSnapshot } from '@/lib/usePortfolio';

interface TxStatus {
  step: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'reverted' | 'idle';
  hash?: `0x${string}`;
  error?: string;
}

interface TransactionExecutorProps {
  plan: AllocationPlan;
  chainId: 8453 | 84532 | 1;
}

// USDC/ETH 0.05% pool on Base — tick spacing for 0.05% fee tier
const USDC_ETH_POOL_BASE = '0xd0b53D9277642d899DF5C87A3966A349A798F224' as const;
const TICK_SPACING = 10;
const MAX_SLIPPAGE = 0.005; // 0.5%

function extractRevertReason(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  // Try to extract a human-readable revert reason from the RPC error message
  const revertMatch = msg.match(/reverted with reason string '([^']+)'/);
  if (revertMatch) return revertMatch[1];
  const customMatch = msg.match(/reverted with custom error/);
  if (customMatch) return 'Contract reverted (custom error)';
  return msg.length > 200 ? msg.slice(0, 200) + '…' : msg;
}

function isUserRejection(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.toLowerCase().includes('user rejected') ||
    msg.toLowerCase().includes('user denied') ||
    msg.toLowerCase().includes('rejected the request')
  );
}

export function TransactionExecutor({ plan, chainId }: TransactionExecutorProps) {
  const [statuses, setStatuses] = useState<TxStatus[]>([]);
  const [isExecuting, setIsExecuting] = useState(false);
  const [halted, setHalted] = useState(false);
  const [allDone, setAllDone] = useState(false);

  const { address } = useAccount();
  const publicClient = usePublicClient();
  const { writeContractAsync } = useWriteContract();

  // Base Sepolia (84532) uses Base mainnet addresses — testnet for tx signing, mainnet addresses for contracts
  const addressChainId = chainId === 84532 ? 8453 : chainId;
  const addresses = ADDRESSES[addressChainId];
  const explorerBase = chainId === 84532
    ? 'https://sepolia.basescan.org/tx/'
    : chainId === 8453
    ? 'https://basescan.org/tx/'
    : 'https://etherscan.io/tx/';

  function updateStatus(index: number, update: Partial<TxStatus>) {
    setStatuses(prev => {
      const next = [...prev];
      next[index] = { ...next[index], ...update };
      return next;
    });
  }

  async function executeAllocation() {
    if (!address || !publicClient) return;
    setIsExecuting(true);
    setHalted(false);
    setAllDone(false);

    const initialStatuses: TxStatus[] = plan.lineItems.flatMap(item => [
      { step: `Approve USDC for ${item.protocolName}`, status: 'idle' },
      { step: `Deposit to ${item.protocolName}`, status: 'idle' },
    ]);
    setStatuses(initialStatuses);

    let statusIdx = 0;

    for (const item of plan.lineItems) {
      const amountBigInt = BigInt(item.amountBigInt);
      const usdcAddress = addresses.usdc as `0x${string}`;

      // Determine spender from hardcoded addresses only — never from API response
      let spenderAddress: `0x${string}`;
      if (item.protocol === 'aave') {
        spenderAddress = addresses.aavePool as `0x${string}`;
      } else if (item.protocol === 'uniswap') {
        spenderAddress = addresses.uniswapNFTPM as `0x${string}`;
      } else {
        // vault — mwUSDC may be null on chain 1
        if (!addresses.mwUSDC) {
          updateStatus(statusIdx, {
            status: 'reverted',
            error: 'Moonwell vault not available on this chain',
          });
          updateStatus(statusIdx + 1, {
            status: 'reverted',
            error: 'Moonwell vault not available on this chain',
          });
          statusIdx += 2;
          continue;
        }
        spenderAddress = addresses.mwUSDC as `0x${string}`;
      }

      // ── Step 1: Approve ──────────────────────────────────────────────────
      updateStatus(statusIdx, { status: 'pending' });
      try {
        const approveTxHash = await writeContractAsync({
          address: usdcAddress,
          abi: ERC20_ABI,
          functionName: 'approve',
          args: [spenderAddress, amountBigInt],
        });
        updateStatus(statusIdx, { status: 'pending', hash: approveTxHash });
        await publicClient.waitForTransactionReceipt({ hash: approveTxHash });
        updateStatus(statusIdx, { status: 'confirmed', hash: approveTxHash });
      } catch (err) {
        if (isUserRejection(err)) {
          updateStatus(statusIdx, { status: 'rejected', error: extractRevertReason(err) });
          setHalted(true);
          setIsExecuting(false);
          return;
        }
        updateStatus(statusIdx, { status: 'reverted', error: extractRevertReason(err) });
        setHalted(true);
        setIsExecuting(false);
        return;
      }

      statusIdx++;

      // ── Step 2: Deposit ──────────────────────────────────────────────────
      updateStatus(statusIdx, { status: 'pending' });
      try {
        let depositTxHash: `0x${string}`;

        if (item.protocol === 'aave') {
          depositTxHash = await writeContractAsync({
            address: addresses.aavePool as `0x${string}`,
            abi: AAVE_POOL_ABI,
            functionName: 'supply',
            args: [usdcAddress, amountBigInt, address, 0],
          });
        } else if (item.protocol === 'uniswap') {
          // Read current tick from the USDC/ETH pool using the POOL ABI (not NFT PM)
          const slot0Result = await publicClient.readContract({
            address: USDC_ETH_POOL_BASE,
            abi: UNISWAP_POOL_ABI,
            functionName: 'slot0',
            args: [],
          }) as readonly [bigint, number, number, number, number, number, boolean];

          const currentTick = slot0Result[1];
          const tickLower = Math.floor((currentTick - 200) / TICK_SPACING) * TICK_SPACING;
          const tickUpper = Math.ceil((currentTick + 200) / TICK_SPACING) * TICK_SPACING;

          const block = await publicClient.getBlock();
          const deadline = block.timestamp + BigInt(300);

          // Uniswap requires token0 < token1 by address (lexicographic sort)
          const WETH = '0x4200000000000000000000000000000000000006' as `0x${string}`;
          const isUsdcToken0 = usdcAddress.toLowerCase() < WETH.toLowerCase();
          const token0 = isUsdcToken0 ? usdcAddress : WETH;
          const token1 = isUsdcToken0 ? WETH : usdcAddress;
          // USDC is the asset we're providing; WETH desired is 0
          const amount0Desired = isUsdcToken0 ? amountBigInt : BigInt(0);
          const amount1Desired = isUsdcToken0 ? BigInt(0) : amountBigInt;
          const amount0Min = isUsdcToken0
            ? BigInt(Math.floor(Number(amountBigInt) * (1 - MAX_SLIPPAGE)))
            : BigInt(0);
          const amount1Min = isUsdcToken0
            ? BigInt(0)
            : BigInt(Math.floor(Number(amountBigInt) * (1 - MAX_SLIPPAGE)));

          depositTxHash = await writeContractAsync({
            address: addresses.uniswapNFTPM as `0x${string}`,
            abi: UNISWAP_NFT_PM_ABI,
            functionName: 'mint',
            args: [{
              token0,
              token1,
              fee: 500,
              tickLower,
              tickUpper,
              amount0Desired,
              amount1Desired,
              amount0Min,
              amount1Min,
              recipient: address,
              deadline,
            }],
          });
        } else {
          // ERC-4626 vault (Moonwell mwUSDC)
          depositTxHash = await writeContractAsync({
            address: addresses.mwUSDC as `0x${string}`,
            abi: ERC4626_ABI,
            functionName: 'deposit',
            args: [amountBigInt, address],
          });
        }

        await publicClient.waitForTransactionReceipt({ hash: depositTxHash });
        updateStatus(statusIdx, { status: 'confirmed', hash: depositTxHash });

        // Save deposit snapshot for portfolio tracking
        if (address) {
          saveDepositSnapshot(address, addressChainId, item.protocol, item.usdAmount);
        }
      } catch (err) {
        if (isUserRejection(err)) {
          updateStatus(statusIdx, { status: 'rejected', error: extractRevertReason(err) });
          setHalted(true);
          setIsExecuting(false);
          return;
        }
        updateStatus(statusIdx, { status: 'reverted', error: extractRevertReason(err) });
        setHalted(true);
        setIsExecuting(false);
        return;
      }

      statusIdx++;
    }

    setIsExecuting(false);
    setAllDone(true);
  }

  const statusColor: Record<TxStatus['status'], string> = {
    confirmed: 'var(--green)',
    pending:   'var(--yellow)',
    rejected:  'var(--red)',
    reverted:  'var(--red)',
    idle:      '#444',
  };

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '20px', overflow: 'hidden', marginTop: '4px' }}>
      {/* Header */}
      <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(0,255,135,0.1)', border: '1px solid rgba(0,255,135,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>⚡</div>
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Execute Allocation</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Approve and deposit to each protocol</p>
        </div>
      </div>

      <div style={{ padding: '24px' }}>
        {chainId === 84532 && (
          <div style={{ marginBottom: '20px', background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: '10px', padding: '12px 16px', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
            <span style={{ fontSize: '16px', flexShrink: 0 }}>⚠️</span>
            <p style={{ fontSize: '13px', color: 'var(--yellow)', lineHeight: 1.5 }}>
              You are on Base Sepolia (testnet). Transactions will fail — protocol contracts only exist on Base mainnet. Switch to Base mainnet to execute real allocations.
            </p>
          </div>
        )}

        {statuses.length === 0 && !isExecuting && (
          <button
            onClick={executeAllocation}
            disabled={!address}
            className={address ? 'btn-green' : ''}
            style={{ padding: '14px 28px', borderRadius: '12px', fontSize: '15px', fontWeight: 700, border: 'none', background: address ? 'var(--green)' : 'rgba(255,255,255,0.06)', color: address ? '#000' : 'var(--text-muted)', cursor: address ? 'pointer' : 'not-allowed', boxShadow: address ? '0 0 32px rgba(0,255,135,0.2)' : 'none', transition: 'all 0.15s' }}
          >
            Execute Allocation →
          </button>
        )}

        {statuses.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {statuses.map((s, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 14px', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', borderRadius: '10px', fontSize: '14px' }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: statusColor[s.status], flexShrink: 0, boxShadow: s.status === 'confirmed' ? '0 0 8px rgba(0,255,135,0.5)' : 'none' }} />
                <span style={{ flex: 1, color: s.status === 'idle' ? 'var(--text-muted)' : 'var(--text)' }}>{s.step}</span>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{s.status}</span>
                {s.hash && (
                  <a href={`${explorerBase}${s.hash}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: '12px', color: 'var(--green)', textDecoration: 'none', fontWeight: 600 }}>View ↗</a>
                )}
                {s.error && (
                  <span title={s.error} style={{ fontSize: '12px', color: 'var(--red)', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.error}</span>
                )}
              </div>
            ))}
          </div>
        )}

        {halted && (
          <div style={{ marginTop: '16px', background: 'rgba(255,68,68,0.06)', border: '1px solid rgba(255,68,68,0.2)', borderRadius: '10px', padding: '12px 16px', display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span>❌</span>
            <p style={{ color: 'var(--red)', fontSize: '14px' }}>
              {statuses.some(s => s.status === 'rejected') ? 'Transaction rejected — allocation not executed' : 'Transaction reverted — check the error above'}
            </p>
          </div>
        )}

        {allDone && (
          <div style={{ marginTop: '16px', background: 'rgba(0,255,135,0.06)', border: '1px solid rgba(0,255,135,0.2)', borderRadius: '10px', padding: '12px 16px', display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span>✅</span>
            <p style={{ color: 'var(--green)', fontSize: '14px', fontWeight: 600 }}>All transactions confirmed. Allocation executed successfully.</p>
          </div>
        )}
      </div>
    </div>
  );
}

