import { createPublicClient, http } from 'viem';
import { base } from 'viem/chains';
import { ADDRESSES } from '@/constants/addresses';
import { ERC4626_ABI } from '@/constants/abis';
import * as cache from '@/lib/cache';
import logger from '@/lib/logger';
import type { RawProtocolData } from '@/types';

const SHARES_IN = BigInt(1_000_000); // 1 USDC in 6-decimal units

export async function fetchVault(chainId: 8453 | 1): Promise<RawProtocolData> {
  // Vault only available on Base
  if (chainId !== 8453) {
    return {
      protocol: 'vault',
      available: false,
      fetchDurationMs: 0,
      cached: false,
      error: 'Vault not available on this chain',
    };
  }

  const cacheKey = `vault:${chainId}`;
  const cached = cache.get<RawProtocolData>(cacheKey);
  if (cached) {
    logger.info({ protocol: 'vault', chainId, cached: true }, 'Cache hit for Vault');
    return { ...cached, cached: true };
  }

  const start = Date.now();

  try {
    const client = createPublicClient({
      chain: base,
      transport: http(`https://base-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`),
    });

    const vaultAddress = ADDRESSES[8453].mwUSDC as `0x${string}`;

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Vault fetch timeout')), 5_000)
    );

    const assetsNow = await Promise.race([
      client.readContract({
        address: vaultAddress,
        abi: ERC4626_ABI,
        functionName: 'convertToAssets',
        args: [SHARES_IN],
      }) as Promise<bigint>,
      timeoutPromise,
    ]);

    // Try to get APY from Morpho API (mwUSDC is a Morpho vault)
    let apy = 0;
    try {
      const MWUSDC_ADDRESS = ADDRESSES[8453].mwUSDC!.toLowerCase();
      const morphoRes = await fetch(
        `https://blue-api.morpho.org/graphql`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: `{ vaultByAddress(address: "${MWUSDC_ADDRESS}", chainId: 8453) { state { netApy } } }`,
          }),
          signal: AbortSignal.timeout(4_000),
        }
      );
      if (morphoRes.ok) {
        const morphoData = await morphoRes.json();
        const netApy = morphoData?.data?.vaultByAddress?.state?.netApy;
        if (netApy != null && typeof netApy === 'number') {
          apy = netApy; // Morpho returns APY as a decimal (e.g. 0.045 = 4.5%)
        }
      }
    } catch {
      // Fallback to 24h snapshot delta method
      const assets24h = cache.get<bigint>('vault:snapshot:24h');
      if (assets24h && assets24h !== assetsNow) {
        const dailyRate = Number(assetsNow - assets24h) / Number(assets24h);
        apy = isFinite(dailyRate) ? dailyRate * 365 : 0;
      }
    }

    // Always store snapshot for future delta calculations
    cache.set('vault:snapshot:24h', assetsNow, 24 * 60 * 60 * 1_000);

    const fetchDurationMs = Date.now() - start;

    const result: RawProtocolData = {
      protocol: 'vault',
      available: true,
      rawApy: apy,
      tvlUsd: undefined,
      fetchDurationMs,
      cached: false,
    };

    cache.set(cacheKey, result);
    cache.set('health:vault', { status: 'ok', lastFetchAt: new Date().toISOString() });

    logger.info({ protocol: 'vault', chainId, fetchDurationMs, cached: false, apy }, 'Vault fetch success');

    return result;
  } catch (err) {
    const fetchDurationMs = Date.now() - start;
    const error = err instanceof Error ? err.message : String(err);

    cache.set('health:vault', { status: 'error', lastFetchAt: new Date().toISOString() });

    logger.warn({ protocol: 'vault', chainId, fetchDurationMs, cached: false, error }, 'Vault fetch failed');

    return {
      protocol: 'vault',
      available: false,
      fetchDurationMs,
      cached: false,
      error,
    };
  }
}
