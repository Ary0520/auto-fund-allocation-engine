'use client';

import { useEffect, useState } from 'react';
import { usePublicClient, useAccount } from 'wagmi';
import { formatUnits } from 'viem';
import { ADDRESSES } from '@/constants/addresses';
import { ERC20_READ_ABI, ERC4626_ABI, UNISWAP_NFT_PM_READ_ABI } from '@/constants/abis';
import { recordSnapshot, getHistory, type PortfolioSnapshot as HistorySnapshot } from '@/lib/portfolioHistory';

export interface PositionSnapshot {
  depositedUsd: number;
  depositedAt: number; // unix ms
}

export interface PortfolioPosition {
  protocol: 'aave' | 'uniswap' | 'vault';
  protocolName: string;
  currentValueUsd: number;
  depositedUsd: number;
  earnedUsd: number;
  apy: number | null;
  // Uniswap-specific
  tokenId?: bigint;
  liquidity?: bigint;
}

export interface Portfolio {
  positions: PortfolioPosition[];
  totalCurrentUsd: number;
  totalDepositedUsd: number;
  totalEarnedUsd: number;
  history: HistorySnapshot[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

const SNAPSHOT_KEY = (address: string, chainId: number) =>
  `portfolio_snapshot_${address.toLowerCase()}_${chainId}`;

export function saveDepositSnapshot(
  address: string,
  chainId: number,
  protocol: 'aave' | 'uniswap' | 'vault',
  amountUsd: number
) {
  const key = SNAPSHOT_KEY(address, chainId);
  const existing = JSON.parse(localStorage.getItem(key) ?? '{}');
  existing[protocol] = {
    depositedUsd: (existing[protocol]?.depositedUsd ?? 0) + amountUsd,
    depositedAt: existing[protocol]?.depositedAt ?? Date.now(),
  };
  localStorage.setItem(key, JSON.stringify(existing));
}

export function usePortfolio(): Portfolio {
  const { address, chainId } = useAccount();
  const publicClient = usePublicClient();
  const [positions, setPositions] = useState<PortfolioPosition[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = () => setTick(t => t + 1);

  useEffect(() => {
    if (!address || !publicClient || !chainId) return;
    const addrChainId = chainId === 84532 ? 8453 : (chainId as 8453 | 1);
    const addrs = ADDRESSES[addrChainId];
    if (!addrs) return;

    const snapshots: Record<string, PositionSnapshot> = JSON.parse(
      localStorage.getItem(SNAPSHOT_KEY(address, addrChainId)) ?? '{}'
    );

    setLoading(true);
    setError(null);

    async function fetchAll() {
      const results: PortfolioPosition[] = [];

      // ── Aave: read aUSDC balance ──────────────────────────────────────
      try {
        const aUsdcBalance = await publicClient!.readContract({
          address: addrs.aaveAUsdc as `0x${string}`,
          abi: ERC20_READ_ABI,
          functionName: 'balanceOf',
          args: [address!],
        }) as bigint;

        const currentValueUsd = parseFloat(formatUnits(aUsdcBalance, 6));
        if (currentValueUsd > 0 || snapshots.aave) {
          const snap = snapshots.aave;
          results.push({
            protocol: 'aave',
            protocolName: 'Aave V3 USDC',
            currentValueUsd,
            depositedUsd: snap?.depositedUsd ?? currentValueUsd,
            earnedUsd: snap ? currentValueUsd - snap.depositedUsd : 0,
            apy: null,
          });
        }
      } catch { /* no aUSDC position */ }

      // ── Moonwell mwUSDC: read shares + convert ────────────────────────
      if (addrs.mwUSDC) {
        try {
          const [sharesBalance, assetsPerShare] = await Promise.all([
            publicClient!.readContract({
              address: addrs.mwUSDC as `0x${string}`,
              abi: ERC20_READ_ABI,
              functionName: 'balanceOf',
              args: [address!],
            }) as Promise<bigint>,
            publicClient!.readContract({
              address: addrs.mwUSDC as `0x${string}`,
              abi: ERC4626_ABI,
              functionName: 'convertToAssets',
              args: [BigInt(1_000_000)],
            }) as Promise<bigint>,
          ]);

          if (sharesBalance > 0n) {
            // assetsPerShare is assets per 1 USDC of shares (6 decimals)
            const currentValueUsd =
              (parseFloat(formatUnits(sharesBalance, 6)) *
                parseFloat(formatUnits(assetsPerShare, 6)));
            const snap = snapshots.vault;
            results.push({
              protocol: 'vault',
              protocolName: 'Moonwell mwUSDC',
              currentValueUsd,
              depositedUsd: snap?.depositedUsd ?? currentValueUsd,
              earnedUsd: snap ? currentValueUsd - snap.depositedUsd : 0,
              apy: null,
            });
          }
        } catch { /* no vault position */ }
      }

      // ── Uniswap V3: enumerate NFT positions ───────────────────────────
      try {
        const nftBalance = await publicClient!.readContract({
          address: addrs.uniswapNFTPM as `0x${string}`,
          abi: UNISWAP_NFT_PM_READ_ABI,
          functionName: 'balanceOf',
          args: [address!],
        }) as bigint;

        const USDC = addrs.usdc.toLowerCase();
        const WETH = '0x4200000000000000000000000000000000000006';

        for (let i = 0n; i < nftBalance; i++) {
          try {
            const tokenId = await publicClient!.readContract({
              address: addrs.uniswapNFTPM as `0x${string}`,
              abi: UNISWAP_NFT_PM_READ_ABI,
              functionName: 'tokenOfOwnerByIndex',
              args: [address!, i],
            }) as bigint;

            const pos = await publicClient!.readContract({
              address: addrs.uniswapNFTPM as `0x${string}`,
              abi: UNISWAP_NFT_PM_READ_ABI,
              functionName: 'positions',
              args: [tokenId],
            }) as readonly [bigint, `0x${string}`, `0x${string}`, `0x${string}`, number, number, number, bigint, bigint, bigint, bigint, bigint];

            const [, , token0, token1, , , , liquidity, , , tokensOwed0, tokensOwed1] = pos;

            // Only show USDC/WETH positions from this app
            const isOurPool =
              (token0.toLowerCase() === USDC && token1.toLowerCase() === WETH) ||
              (token1.toLowerCase() === USDC && token0.toLowerCase() === WETH);

            if (!isOurPool || liquidity === 0n) continue;

            // Rough USD value: tokensOwed0 + tokensOwed1 in USDC terms
            // For a USDC/WETH pool, tokensOwed0 is USDC (6 dec), tokensOwed1 is WETH (18 dec)
            // We show the USDC portion as a proxy — full calculation requires sqrtPrice math
            const usdcOwed = token0.toLowerCase() === USDC
              ? parseFloat(formatUnits(tokensOwed0, 6))
              : parseFloat(formatUnits(tokensOwed1, 6));

            const snap = snapshots.uniswap;
            results.push({
              protocol: 'uniswap',
              protocolName: `Uniswap V3 LP #${tokenId}`,
              currentValueUsd: snap?.depositedUsd ?? usdcOwed,
              depositedUsd: snap?.depositedUsd ?? usdcOwed,
              earnedUsd: usdcOwed, // fees earned
              apy: null,
              tokenId,
              liquidity,
            });
          } catch { /* skip this NFT */ }
        }
      } catch { /* no Uniswap positions */ }

      setPositions(results);
      setLoading(false);
    }

    fetchAll().catch(e => {
      setError(String(e));
      setLoading(false);
    });
  }, [address, chainId, publicClient, tick]);

  const totalCurrentUsd = positions.reduce((s, p) => s + p.currentValueUsd, 0);
  const totalDepositedUsd = positions.reduce((s, p) => s + p.depositedUsd, 0);
  const totalEarnedUsd = positions.reduce((s, p) => s + p.earnedUsd, 0);

  // Record snapshot whenever we have real data
  useEffect(() => {
    if (address && totalCurrentUsd > 0) {
      recordSnapshot(address, totalCurrentUsd, totalDepositedUsd);
    }
  }, [address, totalCurrentUsd, totalDepositedUsd]);

  const history = address ? getHistory(address) : [];

  return { positions, totalCurrentUsd, totalDepositedUsd, totalEarnedUsd, history, loading, error, refresh };
}
