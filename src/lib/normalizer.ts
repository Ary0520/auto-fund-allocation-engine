import logger from '@/lib/logger';
import type { RawProtocolData, NormalizedOpportunity } from '@/types';

// Base risk scores per protocol
const BASE_RISK: Record<string, number> = {
  aave: 10,
  uniswap: 45,
  vault: 30,
};

// Risk score clamp ranges per protocol
const RISK_RANGES: Record<string, [number, number]> = {
  aave: [0, 25],
  uniswap: [30, 70],
  vault: [20, 80],
};

const PROTOCOL_NAMES: Record<string, string> = {
  aave: 'Aave V3 USDC',
  uniswap: 'Uniswap V3 USDC/ETH',
  vault: 'Moonwell mwUSDC',
};

const OPPORTUNITY_TYPES: Record<string, 'lending' | 'lp' | 'vault'> = {
  aave: 'lending',
  uniswap: 'lp',
  vault: 'vault',
};

/**
 * IL formula: |2 * sqrt(priceRatio) / (1 + priceRatio) - 1|
 * Returns a value in [0, 1)
 */
export function computeIL(priceRatio: number): number {
  if (priceRatio <= 0) return 0;
  return Math.abs((2 * Math.sqrt(priceRatio)) / (1 + priceRatio) - 1);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function ilRiskRating(ilScore: number): 'none' | 'low' | 'medium' | 'high' {
  if (ilScore === 0) return 'none';
  if (ilScore < 20) return 'low';
  if (ilScore < 50) return 'medium';
  return 'high';
}

function smartContractRiskRating(riskScore: number): 'low' | 'medium' | 'high' {
  if (riskScore <= 25) return 'low';
  if (riskScore <= 60) return 'medium';
  return 'high';
}

function liquidityRiskRating(tvlUsd: number): 'low' | 'medium' | 'high' {
  if (tvlUsd >= 10_000_000) return 'low';
  if (tvlUsd >= 1_000_000) return 'medium';
  return 'high';
}

export function normalize(rawData: RawProtocolData[]): NormalizedOpportunity[] {
  const results: NormalizedOpportunity[] = [];

  for (const raw of rawData) {
    if (!raw.available || raw.rawApy === undefined) continue;

    // Validate APY range [0, 100]
    if (raw.rawApy < 0 || raw.rawApy > 100) {
      logger.warn(
        { protocol: raw.protocol, rawValue: raw.rawApy },
        'APY value out of plausible range — discarding'
      );
      continue;
    }

    const protocol = raw.protocol;
    const [rangeMin, rangeMax] = RISK_RANGES[protocol];
    let riskScore = BASE_RISK[protocol];

    // Apply IL contribution for Uniswap (use price ratio of 1.0 as default if no TWAP available)
    if (protocol === 'uniswap') {
      const priceRatio = 1.0; // Default: no price change from entry
      const il = computeIL(priceRatio);
      const ilScore = Math.round(il * 100);
      riskScore = clamp(riskScore + ilScore, rangeMin, rangeMax);
    } else {
      riskScore = clamp(riskScore, rangeMin, rangeMax);
    }

    // Apply liquidity penalty
    const tvlUsd = raw.tvlUsd ?? 0;
    if (tvlUsd < 1_000_000) {
      riskScore = Math.min(riskScore + 15, 100);
    }

    const ilScore = protocol === 'uniswap' ? Math.round(computeIL(1.0) * 100) : 0;

    results.push({
      protocol,
      protocolName: PROTOCOL_NAMES[protocol],
      opportunityType: OPPORTUNITY_TYPES[protocol],
      apy: raw.rawApy,
      riskScore,
      tvlUsd,
      ilRisk: protocol === 'uniswap' ? ilRiskRating(ilScore) : 'none',
      smartContractRisk: smartContractRiskRating(riskScore),
      liquidityRisk: liquidityRiskRating(tvlUsd),
    });
  }

  return results;
}
