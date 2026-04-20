import type { NormalizedOpportunity, AllocationPlan, AllocationLineItem, RiskLevel, Goal } from '@/types';

export const INSUFFICIENT_PROTOCOL_DATA = 'INSUFFICIENT_PROTOCOL_DATA' as const;

/**
 * Risk band constraints — these are floors/ceilings, not fixed targets.
 * The engine tilts within these bounds toward the highest-APY protocol.
 * min/max are percentage points.
 */
const RISK_BANDS: Record<RiskLevel, Record<string, { min: number; max: number }>> = {
  low: {
    aave:    { min: 60, max: 100 },
    uniswap: { min: 0,  max: 0   }, // excluded at low risk
    vault:   { min: 0,  max: 40  },
  },
  medium: {
    aave:    { min: 30, max: 65 },
    uniswap: { min: 15, max: 45 },
    vault:   { min: 10, max: 35 },
  },
  high: {
    aave:    { min: 10, max: 40 },
    uniswap: { min: 30, max: 70 },
    vault:   { min: 10, max: 50 },
  },
};

/**
 * Compute APY-optimized allocations within risk band constraints.
 * Starts from the midpoint of each band, then shifts up to 15pp
 * toward the highest-APY available protocol.
 */
function computeApyOptimizedAllocs(
  opportunities: NormalizedOpportunity[],
  riskLevel: RiskLevel,
): Record<string, number> {
  const bands = RISK_BANDS[riskLevel];
  const available = new Set(opportunities.map(o => o.protocol));

  // Start at midpoint of each band for available protocols
  const allocs: Record<string, number> = {};
  for (const [protocol, band] of Object.entries(bands)) {
    if (!available.has(protocol as 'aave' | 'uniswap' | 'vault')) {
      allocs[protocol] = 0;
    } else {
      allocs[protocol] = (band.min + band.max) / 2;
    }
  }

  // Normalize to 100 first
  const total = Object.values(allocs).reduce((s, v) => s + v, 0);
  if (total > 0) {
    for (const k of Object.keys(allocs)) {
      allocs[k] = (allocs[k] / total) * 100;
    }
  }

  // APY tilt: shift up to 15pp from lowest-APY to highest-APY protocol
  // while staying within band constraints
  const sorted = opportunities
    .filter(o => available.has(o.protocol) && bands[o.protocol])
    .sort((a, b) => b.apy - a.apy);

  if (sorted.length >= 2) {
    const best = sorted[0];
    const worst = sorted[sorted.length - 1];
    const TILT = 15; // max pp to shift

    const bestBand = bands[best.protocol];
    const worstBand = bands[worst.protocol];

    const canAddToBest = Math.min(TILT, bestBand.max - allocs[best.protocol]);
    const canRemoveFromWorst = Math.min(TILT, allocs[worst.protocol] - worstBand.min);
    const shift = Math.max(0, Math.min(canAddToBest, canRemoveFromWorst));

    allocs[best.protocol] += shift;
    allocs[worst.protocol] -= shift;
  }

  return allocs;
}

function applyGoalModifiers(
  allocs: Record<string, number>,
  goal: Goal | null | undefined,
  riskLevel: RiskLevel,
): Record<string, number> {
  const result = { ...allocs };
  const bands = RISK_BANDS[riskLevel];

  if (goal === 'passive_income') {
    const addition = 8;
    const othersTotal = (result.uniswap ?? 0) + (result.vault ?? 0);
    const newAave = Math.min((result.aave ?? 0) + addition, bands.aave?.max ?? 100);
    const actualAdd = newAave - (result.aave ?? 0);
    result.aave = newAave;
    if (othersTotal > 0 && actualAdd > 0) {
      const uniswapShare = (result.uniswap ?? 0) / othersTotal;
      const vaultShare = (result.vault ?? 0) / othersTotal;
      result.uniswap = Math.max(bands.uniswap?.min ?? 0, (result.uniswap ?? 0) - actualAdd * uniswapShare);
      result.vault = Math.max(bands.vault?.min ?? 0, (result.vault ?? 0) - actualAdd * vaultShare);
    }
  } else if (goal === 'growth') {
    const addition = 8;
    const newAave = Math.max((result.aave ?? 0) - addition, bands.aave?.min ?? 0);
    const actualRemove = (result.aave ?? 0) - newAave;
    result.aave = newAave;
    const lpVaultTotal = (result.uniswap ?? 0) + (result.vault ?? 0);
    if (lpVaultTotal > 0 && actualRemove > 0) {
      const uniswapShare = (result.uniswap ?? 0) / lpVaultTotal;
      const vaultShare = (result.vault ?? 0) / lpVaultTotal;
      result.uniswap = Math.min(bands.uniswap?.max ?? 100, (result.uniswap ?? 0) + actualRemove * uniswapShare);
      result.vault = Math.min(bands.vault?.max ?? 100, (result.vault ?? 0) + actualRemove * vaultShare);
    }
  }

  return result;
}
function redistributeUnavailable(
  allocs: Record<string, number>,
  available: Set<string>
): Record<string, number> {
  const result: Record<string, number> = {};
  let unavailableTotal = 0;

  for (const [protocol, pct] of Object.entries(allocs)) {
    if (!available.has(protocol)) {
      unavailableTotal += pct;
    } else {
      result[protocol] = pct;
    }
  }

  if (unavailableTotal === 0) return result;

  // Redistribute proportionally to available protocols
  const availableTotal = Object.values(result).reduce((s, v) => s + v, 0);
  if (availableTotal === 0) return result;

  for (const protocol of Object.keys(result)) {
    result[protocol] += unavailableTotal * (result[protocol] / availableTotal);
  }

  return result;
}

function roundToHundred(allocs: Record<string, number>, opportunities: NormalizedOpportunity[]): Record<string, number> {
  // Only include protocols that are in the opportunities list
  const activeProtocols = new Set(opportunities.map(o => o.protocol));

  // Floor all active values
  const floored: Record<string, number> = {};
  let sum = 0;
  for (const [k, v] of Object.entries(allocs)) {
    if (activeProtocols.has(k as 'aave' | 'uniswap' | 'vault') && v > 0) {
      floored[k] = Math.floor(v);
      sum += floored[k];
    }
  }

  const remainder = 100 - sum;

  if (remainder > 0) {
    // Assign remainder to highest-APY active protocol
    const sorted = opportunities
      .filter(o => (floored[o.protocol] ?? 0) > 0)
      .sort((a, b) => b.apy - a.apy);
    if (sorted.length > 0) {
      floored[sorted[0].protocol] = (floored[sorted[0].protocol] ?? 0) + remainder;
    } else if (opportunities.length > 0) {
      // Fallback: give remainder to first available protocol
      floored[opportunities[0].protocol] = (floored[opportunities[0].protocol] ?? 0) + remainder;
    }
  } else if (remainder < 0) {
    // Over 100 due to floating point — remove from lowest-APY protocol
    const sorted = opportunities
      .filter(o => (floored[o.protocol] ?? 0) > 0)
      .sort((a, b) => a.apy - b.apy);
    if (sorted.length > 0) {
      floored[sorted[0].protocol] = Math.max(0, (floored[sorted[0].protocol] ?? 0) + remainder);
    }
  }

  return floored;
}

export function computeAllocation(
  opportunities: NormalizedOpportunity[],
  riskLevel: RiskLevel,
  goal: Goal | null | undefined,
  totalAmountUsd: number
): AllocationPlan | typeof INSUFFICIENT_PROTOCOL_DATA {
  if (opportunities.length < 2) {
    return INSUFFICIENT_PROTOCOL_DATA;
  }

  const available = new Set(opportunities.map(o => o.protocol));

  // Compute APY-optimized allocations within risk band constraints
  let allocs = computeApyOptimizedAllocs(opportunities, riskLevel);

  // Apply goal modifiers
  allocs = applyGoalModifiers(allocs, goal, riskLevel);

  // Redistribute unavailable protocols
  allocs = redistributeUnavailable(allocs, available);

  // Round to integers summing to 100
  const rounded = roundToHundred(allocs, opportunities);

  // Build line items
  const lineItems: AllocationLineItem[] = [];
  for (const opp of opportunities) {
    const percentage = rounded[opp.protocol] ?? 0;
    if (percentage === 0) continue;

    // Use exact integer arithmetic: convert to micro-USDC first, then back
    const amountMicro = Math.round((percentage / 100) * totalAmountUsd * 1_000_000);
    const usdAmount = amountMicro / 1_000_000;
    const amountBigInt = BigInt(amountMicro).toString();

    lineItems.push({
      protocol: opp.protocol,
      protocolName: opp.protocolName,
      opportunityType: opp.opportunityType,
      percentage,
      usdAmount,
      amountBigInt,
      apy: opp.apy,
      riskScore: opp.riskScore,
      ilRisk: opp.ilRisk,
      smartContractRisk: opp.smartContractRisk,
      liquidityRisk: opp.liquidityRisk,
    });
  }

  // Compute blended APY
  const blendedApy = lineItems.reduce((sum, item) => sum + (item.percentage / 100) * item.apy, 0);
  const projectedYearlyReturnUsd = totalAmountUsd * blendedApy;
  const projectedMonthlyReturnUsd = projectedYearlyReturnUsd / 12;

  return {
    lineItems,
    blendedApy,
    projectedMonthlyReturnUsd,
    projectedYearlyReturnUsd,
    totalAmountUsd,
    riskLevel,
    goal: goal ?? null,
  };
}
