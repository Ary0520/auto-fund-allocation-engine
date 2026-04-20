'use client';

import { useState } from 'react';
import { useWriteContract, usePublicClient, useAccount } from 'wagmi';
import { formatUnits } from 'viem';
import { ADDRESSES } from '@/constants/addresses';
import {
  AAVE_WITHDRAW_ABI,
  ERC4626_REDEEM_ABI,
  ERC20_READ_ABI,
  UNISWAP_DECREASE_ABI,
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
  percentage: number;
}

const PROTOCOL_META: Record<string, { emoji: string; color: string; label: string }> = {
  aave:    { emoji: '🏦', color: '#b6509e', label: 'Lending position' },
  uniswap: { emoji: '🦄', color: '#ff007a', label: 'Liquidity position' },
  vault:   { emoji: '🌙', color: '#00d4aa', label: 'Vault position' },
};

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
      const decreaseHash = await writeContractAsync({
        address: addrs.uniswapNFTPM as `0x${string}`,
        abi: UNISWAP_DECREASE_ABI,
        functionName: 'decreaseLiquidity',
        args: [{ tokenId: pos.tokenId, liquidity: liquidityToRemove, amount0Min: BigInt(0), amount1Min: BigInt(0), deadline }],
      });
      updateState(key, { status: 'pending', hash: decreaseHash });
      await publicClient.waitForTransactionReceipt({ hash: decreaseHash });
      const MAX_UINT128 = BigInt('340282366920938463463374607431768211455');
      const collectHash = await writeContractAsync({
        address: addrs.uniswapNFTPM as `0x${string}`,
        abi: UNISWAP_DECREASE_ABI,
        functionName: 'collect',
        args: [{ tokenId: pos.tokenId, recipient: address, amount0Max: MAX_UINT128, amount1Max: MAX_UINT128 }],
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
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '20px', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>↩</div>
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Withdraw Funds</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Select amount and withdraw from each protocol</p>
        </div>
      </div>

      {/* Position rows */}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {positions.map((pos, idx) => {
          const key = pos.protocol + (pos.tokenId ?? '');
          const state = states[key] ?? { status: 'idle', percentage: 100 };
          const meta = PROTOCOL_META[pos.protocol] ?? { emoji: '💰', color: '#888', label: 'Position' };
          const withdrawUsd = (state.percentage / 100) * pos.currentValueUsd;

          return (
            <div key={key} style={{ padding: '20px 24px', borderBottom: idx < positions.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none' }}>
              {/* Protocol info row */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: meta.color + '20', border: `1px solid ${meta.color}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                  {meta.emoji}
                </div>
                <div style={{ flex: 1 }}>
                  <p style={{ fontWeight: 700, fontSize: '15px', marginBottom: '2px' }}>{pos.protocolName}</p>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{meta.label} · Available: <strong style={{ color: 'var(--text)' }}>${pos.currentValueUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></p>
                </div>
                {/* Status badge */}
                {state.status === 'confirmed' && (
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--green)', background: 'rgba(0,255,135,0.1)', padding: '4px 10px', borderRadius: '100px' }}>✓ Withdrawn</span>
                )}
                {state.status === 'pending' && (
                  <span style={{ fontSize: '12px', color: 'var(--yellow)', background: 'rgba(251,191,36,0.1)', padding: '4px 10px', borderRadius: '100px' }}>Pending...</span>
                )}
              </div>

              {/* Slider + amount */}
              {state.status !== 'confirmed' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '14px' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Withdraw amount</span>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text)' }}>${withdrawUsd.toFixed(2)} ({state.percentage}%)</span>
                    </div>
                    <input
                      type="range" min={1} max={100} value={state.percentage}
                      onChange={e => updateState(key, { percentage: parseInt(e.target.value) })}
                      disabled={state.status === 'pending'}
                      style={{ width: '100%', accentColor: 'var(--green)', cursor: 'pointer' }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>1%</span>
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>100%</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Action row */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {(state.status === 'idle' || state.status === 'error') && (
                  <button
                    onClick={() => {
                      if (pos.protocol === 'aave') withdrawAave();
                      else if (pos.protocol === 'vault') withdrawVault();
                      else withdrawUniswap(pos);
                    }}
                    className="btn-green"
                    style={{ padding: '10px 20px', fontSize: '14px', borderRadius: '10px' }}
                  >
                    Withdraw ${withdrawUsd.toFixed(2)} →
                  </button>
                )}
                {state.hash && state.status === 'confirmed' && (
                  <a href={`${explorerBase}${state.hash}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px', color: 'var(--green)', textDecoration: 'none', fontWeight: 600 }}>
                    View transaction ↗
                  </a>
                )}
                {state.error && (
                  <p style={{ fontSize: '13px', color: 'var(--red)' }} title={state.error}>
                    ⚠ {state.error.length > 80 ? state.error.slice(0, 80) + '…' : state.error}
                  </p>
                )}
              </div>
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
