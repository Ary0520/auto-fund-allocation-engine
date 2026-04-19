import { parseUnits } from 'viem';
import type { NormalizedOpportunity, AllocationPlan, AllocationLineItem, RiskLevel, Goal } from '@/types';

export const INSUFFICIENT_PROTOCOL_DATA = 'INSUFFICIENT_PROTOCOL_DATA' as const;

// Base allocations: [aave%, uniswap%, vault%]
const BASE_ALLOCATIONS: Record<RiskLevel, Record<string, number>> = {
  low:    { aave: 70, uniswap: 0,  vault: 30 },
  medium: { aave: 50, uniswap: 30, vault: 20 },
  high:   { aave: 20, uniswap: 50, vault: 30 },
};

function applyGoalModifiers(
  allocs: Record<string, number>,
  goal: Goal | null | undefined
): Record<string, number> {
  const result = { ...allocs };

  if (goal === 'passive_income') {
    // +10pp to Aave, reduce others proportionally
    const reduction = 10;
    const othersTotal = (result.uniswap ?? 0) + (result.vault ?? 0);
    result.aave = (result.aave ?? 0) + reduction;
    if (othersTotal > 0) {
      const uniswapShare = (result.uniswap ?? 0) / othersTotal;
      const vaultShare = (result.vault ?? 0) / othersTotal;
      result.uniswap = Math.max(0, (result.uniswap ?? 0) - reduction * uniswapShare);
      result.vault = Math.max(0, (result.vault ?? 0) - reduction * vaultShare);
    }
  } else if (goal === 'growth') {
    // +10pp to LP + Vault, reduce Aave
    const addition = 10;
    result.aave = Math.max(0, (result.aave ?? 0) - addition);
    const lpVaultTotal = (result.uniswap ?? 0) + (result.vault ?? 0);
    if (lpVaultTotal > 0) {
      const uniswapShare = (result.uniswap ?? 0) / lpVaultTotal;
      const vaultShare = (result.vault ?? 0) / lpVaultTotal;
      result.uniswap = (result.uniswap ?? 0) + addition * uniswapShare;
      result.vault = (result.vault ?? 0) + addition * vaultShare;
    } else {
      // If both are 0, split evenly
      result.uniswap = (result.uniswap ?? 0) + addition / 2;
      result.vault = (result.vault ?? 0) + addition / 2;
    }
  }
  // 'balanced' or null: no adjustment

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
  // Floor all values
  const floored: Record<string, number> = {};
  let sum = 0;
  for (const [k, v] of Object.entries(allocs)) {
    floored[k] = Math.floor(v);
    sum += floored[k];
  }

  const remainder = 100 - sum;

  if (remainder > 0) {
    // Assign remainder to highest-APY available protocol
    const sorted = opportunities
      .filter(o => floored[o.protocol] !== undefined)
      .sort((a, b) => b.apy - a.apy);
    if (sorted.length > 0) {
      floored[sorted[0].protocol] += remainder;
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

  // Start with base allocations
  let allocs = { ...BASE_ALLOCATIONS[riskLevel] };

  // Apply goal modifiers
  allocs = applyGoalModifiers(allocs, goal);

  // Redistribute unavailable protocols
  allocs = redistributeUnavailable(allocs, available);

  // Round to integers summing to 100
  const rounded = roundToHundred(allocs, opportunities);

  // Build line items
  const lineItems: AllocationLineItem[] = [];
  for (const opp of opportunities) {
    const percentage = rounded[opp.protocol] ?? 0;
    if (percentage === 0) continue;

    const usdAmount = (percentage / 100) * totalAmountUsd;
    const amountBigInt = parseUnits(usdAmount.toFixed(6), 6).toString();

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
