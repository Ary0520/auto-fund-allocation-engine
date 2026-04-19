'use client';

import { useState } from 'react';
import { useWriteContract, usePublicClient, useAccount } from 'wagmi';
import { formatUnits, parseUnits } from 'viem';
import { ADDRESSES } from '@/constants/addresses';
import {
  AAVE_WITHDRAW_ABI,
  ERC4626_REDEEM_ABI,
  ERC20_READ_ABI,
  UNISWAP_DECREASE_ABI,
  UNISWAP_NFT_PM_READ_ABI,
} from '@/constants/abis';
import type { PortfolioPosition } from '@/lib/usePortfolio';

interface WithdrawPanelProps {
  positions: PortfolioPosition[];
  chainId: 8453 | 84532 | 1;
  onSuccess: () => void;
}

type WithdrawStatus = 'idle' | 'pending' | 'confirmed' | 'error';

interface PositionWithdrawState {
  status: WithdrawStatus;
  hash?: `0x${string}`;
  error?: string;
  percentage: number; // 0-100
}

export function WithdrawPanel({ positions, chainId, onSuccess }: WithdrawPanelProps) {
  const { address } = useAccount();
  const publicClient = usePublicClient();
  const { writeContractAsync } = useWriteContract();

  const addrChainId = chainId === 84532 ? 8453 : chainId;
  const addrs = ADDRESSES[addrChainId];
  const explorerBase = chainId === 84532
    ? 'https://sepolia.basescan.org/tx/'
    : chainId === 8453
    ? 'https://basescan.org/tx/'
    : 'https://etherscan.io/tx/';

  const [states, setStates] = useState<Record<string, PositionWithdrawState>>(() =>
    Object.fromEntries(positions.map(p => [p.protocol + (p.tokenId ?? ''), { status: 'idle', percentage: 100 }]))
  );

  function updateState(key: string, update: Partial<PositionWithdrawState>) {
    setStates(prev => ({ ...prev, [key]: { ...prev[key], ...update } }));
  }

  async function withdrawAave() {
    if (!address || !publicClient) return;
    const key = 'aave';
    updateState(key, { status: 'pending', error: undefined });

    try {
      // Read current aUSDC balance
      const aUsdcBalance = await publicClient.readContract({
        address: addrs.aaveAUsdc as `0x${string}`,
        abi: ERC20_READ_ABI,
        functionName: 'balanceOf',
        args: [address],
      }) as bigint;

      const pct = (states[key]?.percentage ?? 100) / 100;
      const withdrawAmount = BigInt(Math.floor(Number(aUsdcBalance) * pct));

      const hash = await writeContractAsync({
        address: addrs.aavePool as `0x${string}`,
        abi: AAVE_WITHDRAW_ABI,
        functionName: 'withdraw',
        args: [addrs.usdc as `0x${string}`, withdrawAmount, address],
      });

      updateState(key, { status: 'pending', hash });
      await publicClient.waitForTransactionReceipt({ hash });
      updateState(key, { status: 'confirmed', hash });
      onSuccess();
    } catch (err) {
      updateState(key, { status: 'error', error: extractError(err) });
    }
  }

  async function withdrawVault() {
    if (!address || !publicClient || !addrs.mwUSDC) return;
    const key = 'vault';
    updateState(key, { status: 'pending', error: undefined });

    try {
      const sharesBalance = await publicClient.readContract({
        address: addrs.mwUSDC as `0x${string}`,
        abi: ERC4626_REDEEM_ABI,
        functionName: 'balanceOf',
        args: [address],
      }) as bigint;

      const pct = (states[key]?.percentage ?? 100) / 100;
      const redeemShares = BigInt(Math.floor(Number(sharesBalance) * pct));

      const hash = await writeContractAsync({
        address: addrs.mwUSDC as `0x${string}`,
        abi: ERC4626_REDEEM_ABI,
        functionName: 'redeem',
        args: [redeemShares, address, address],
      });

      updateState(key, { status: 'pending', hash });
      await publicClient.waitForTransactionReceipt({ hash });
      updateState(key, { status: 'confirmed', hash });
      onSuccess();
    } catch (err) {
      updateState(key, { status: 'error', error: extractError(err) });
    }
  }

  async function withdrawUniswap(pos: PortfolioPosition) {
    if (!address || !publicClient || !pos.tokenId || !pos.liquidity) return;
    const key = `uniswap${pos.tokenId}`;
    updateState(key, { status: 'pending', error: undefined });

    try {
      const pct = (states[key]?.percentage ?? 100) / 100;
      const liquidityToRemove = BigInt(Math.floor(Number(pos.liquidity) * pct));

      const block = await publicClient.getBlock();
      const deadline = block.timestamp + BigInt(300);

      // Step 1: decreaseLiquidity
      const decreaseHash = await writeContractAsync({
        address: addrs.uniswapNFTPM as `0x${string}`,
        abi: UNISWAP_DECREASE_ABI,
        functionName: 'decreaseLiquidity',
        args: [{
          tokenId: pos.tokenId,
          liquidity: liquidityToRemove,
          amount0Min: BigInt(0),
          amount1Min: BigInt(0),
          deadline,
        }],
      });

      updateState(key, { status: 'pending', hash: decreaseHash });
      await publicClient.waitForTransactionReceipt({ hash: decreaseHash });

      // Step 2: collect tokens
      const MAX_UINT128 = BigInt('340282366920938463463374607431768211455');
      const collectHash = await writeContractAsync({
        address: addrs.uniswapNFTPM as `0x${string}`,
        abi: UNISWAP_DECREASE_ABI,
        functionName: 'collect',
        args: [{
          tokenId: pos.tokenId,
          recipient: address,
          amount0Max: MAX_UINT128,
          amount1Max: MAX_UINT128,
        }],
      });

      updateState(key, { status: 'pending', hash: collectHash });
      await publicClient.waitForTransactionReceipt({ hash: collectHash });
      updateState(key, { status: 'confirmed', hash: collectHash });
      onSuccess();
    } catch (err) {
      updateState(key, { status: 'error', error: extractError(err) });
    }
  }

  if (positions.length === 0) return null;

  return (
    <div style={{ background: 'var(--bg-card)', borderRadius: '12px', padding: '24px', marginTop: '24px' }}>
      <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Withdraw</h3>
      <p style={{ fontSize: '13px', color: '#888', marginBottom: '20px' }}>
        Withdraw your funds directly from each protocol.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {positions.map((pos) => {
          const key = pos.protocol + (pos.tokenId ?? '');
          const state = states[key] ?? { status: 'idle', percentage: 100 };

          return (
            <div
              key={key}
              style={{
                background: 'var(--bg-card-hover)',
                borderRadius: '10px',
                padding: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '16px',
              }}
            >
              <div style={{ flex: 1 }}>
                <p style={{ fontWeight: 600, marginBottom: '2px', fontSize: '14px' }}>{pos.protocolName}</p>
                <p style={{ fontSize: '13px', color: '#888' }}>
                  Available: ${pos.currentValueUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>

              {/* Percentage slider */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="range"
                  min={1}
                  max={100}
                  value={state.percentage}
                  onChange={e => updateState(key, { percentage: parseInt(e.target.value) })}
                  disabled={state.status === 'pending' || state.status === 'confirmed'}
                  style={{ width: '80px', accentColor: '#0052ff' }}
                />
                <span style={{ fontSize: '13px', color: '#888', minWidth: '36px' }}>{state.percentage}%</span>
              </div>

              {/* Action / status */}
              {state.status === 'idle' || state.status === 'error' ? (
                <button
                  onClick={() => {
                    if (pos.protocol === 'aave') withdrawAave();
                    else if (pos.protocol === 'vault') withdrawVault();
                    else withdrawUniswap(pos);
                  }}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0052ff',
                    color: 'white',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  Withdraw
                </button>
              ) : state.status === 'pending' ? (
                <span style={{ fontSize: '13px', color: '#facc15', flexShrink: 0 }}>Pending...</span>
              ) : (
                <a
                  href={`${explorerBase}${state.hash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ fontSize: '13px', color: '#4ade80', flexShrink: 0 }}
                >
                  Confirmed ↗
                </a>
              )}

              {state.error && (
                <span
                  title={state.error}
                  style={{ fontSize: '12px', color: '#ff6b6b', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                >
                  {state.error}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function extractError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const match = msg.match(/reverted with reason string '([^']+)'/);
  if (match) return match[1];
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}

