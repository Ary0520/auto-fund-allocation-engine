import { createPublicClient, http } from 'viem';
import { base, mainnet } from 'viem/chains';
import { ADDRESSES } from '@/constants/addresses';
import { AAVE_POOL_ABI } from '@/constants/abis';
import * as cache from '@/lib/cache';
import logger from '@/lib/logger';
import type { RawProtocolData } from '@/types';

const CHAIN_MAP = {
  8453: base,
  1: mainnet,
} as const;

const RPC_URLS: Record<number, string> = {
  8453: `https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`,
  1: `https://eth-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`,
};

export async function fetchAave(chainId: 8453 | 1): Promise<RawProtocolData> {
  const cacheKey = `aave:${chainId}`;
  const cached = cache.get<RawProtocolData>(cacheKey);
  if (cached) {
    logger.info({ protocol: 'aave', chainId, cached: true }, 'Cache hit for Aave');
    return { ...cached, cached: true };
  }

  const start = Date.now();

  try {
    const chain = CHAIN_MAP[chainId];
    const client = createPublicClient({
      chain,
      transport: http(RPC_URLS[chainId]),
    });

    const addresses = ADDRESSES[chainId];
    const usdcAddress = addresses.usdc as `0x${string}`;
    const aavePoolAddress = addresses.aavePool as `0x${string}`;

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Aave fetch timeout')), 5_000)
    );

    const fetchPromise = client.readContract({
      address: aavePoolAddress,
      abi: AAVE_POOL_ABI,
      functionName: 'getReserveData',
      args: [usdcAddress],
    });

    const reserveData = await Promise.race([fetchPromise, timeoutPromise]);

    const currentLiquidityRate = (reserveData as { currentLiquidityRate: bigint }).currentLiquidityRate;
    const apy = Number(currentLiquidityRate) / 1e27;
    const fetchDurationMs = Date.now() - start;

    const result: RawProtocolData = {
      protocol: 'aave',
      available: true,
      rawApy: apy,
      tvlUsd: undefined,
      fetchDurationMs,
      cached: false,
    };

    cache.set(cacheKey, result);
    cache.set('health:aave', { status: 'ok', lastFetchAt: new Date().toISOString() });

    logger.info({ protocol: 'aave', chainId, fetchDurationMs, cached: false, apy }, 'Aave fetch success');

    return result;
  } catch (err) {
    const fetchDurationMs = Date.now() - start;
    const error = err instanceof Error ? err.message : String(err);

    cache.set('health:aave', { status: 'error', lastFetchAt: new Date().toISOString() });

    logger.warn({ protocol: 'aave', chainId, fetchDurationMs, cached: false, error }, 'Aave fetch failed');

    return {
      protocol: 'aave',
      available: false,
      fetchDurationMs,
      cached: false,
      error,
    };
  }
}
