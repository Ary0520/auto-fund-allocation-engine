import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { computeAllocation, INSUFFICIENT_PROTOCOL_DATA } from '@/lib/engine';
import type { NormalizedOpportunity, RiskLevel, Goal } from '@/types';

function makeOpp(
  protocol: 'aave' | 'uniswap' | 'vault',
  apy: number,
  riskScore = 20
): NormalizedOpportunity {
  return {
    protocol,
    protocolName: protocol,
    opportunityType: protocol === 'aave' ? 'lending' : protocol === 'uniswap' ? 'lp' : 'vault',
    apy,
    riskScore,
    tvlUsd: 10_000_000,
    ilRisk: 'none',
    smartContractRisk: 'low',
    liquidityRisk: 'low',
  };
}

const ALL_THREE = [makeOpp('aave', 0.05), makeOpp('uniswap', 0.10), makeOpp('vault', 0.03)];
const RISK_LEVELS: RiskLevel[] = ['low', 'medium', 'high'];
const GOALS: (Goal | undefined)[] = ['passive_income', 'growth', 'balanced', undefined];

// ── Unit tests ────────────────────────────────────────────────────────────────

describe('AllocationEngine — unit tests', () => {
  it('returns INSUFFICIENT_PROTOCOL_DATA with fewer than 2 protocols', () => {
    expect(computeAllocation([makeOpp('aave', 0.05)], 'low', undefined, 1000))
      .toBe(INSUFFICIENT_PROTOCOL_DATA);
    expect(computeAllocation([], 'low', undefined, 1000))
      .toBe(INSUFFICIENT_PROTOCOL_DATA);
  });

  it('returns a valid plan with exactly 2 protocols', () => {
    const result = computeAllocation(
      [makeOpp('aave', 0.05), makeOpp('vault', 0.03)],
      'medium', undefined, 1000
    );
    expect(result).not.toBe(INSUFFICIENT_PROTOCOL_DATA);
    if (result !== INSUFFICIENT_PROTOCOL_DATA) {
      expect(result.lineItems.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('line item percentages sum to exactly 100', () => {
    const result = computeAllocation(ALL_THREE, 'medium', undefined, 1000);
    expect(result).not.toBe(INSUFFICIENT_PROTOCOL_DATA);
    if (result !== INSUFFICIENT_PROTOCOL_DATA) {
      const sum = result.lineItems.reduce((s, i) => s + i.percentage, 0);
      expect(sum).toBe(100);
    }
  });

  it('blended APY equals weighted sum of line item APYs', () => {
    const result = computeAllocation(ALL_THREE, 'medium', undefined, 1000);
    if (result === INSUFFICIENT_PROTOCOL_DATA) return;
    const expected = result.lineItems.reduce((s, i) => s + (i.percentage / 100) * i.apy, 0);
    expect(Math.abs(result.blendedApy - expected)).toBeLessThan(1e-10);
  });

  it('projected yearly return = totalAmount * blendedApy', () => {
    const result = computeAllocation(ALL_THREE, 'medium', undefined, 1000);
    if (result === INSUFFICIENT_PROTOCOL_DATA) return;
    expect(Math.abs(result.projectedYearlyReturnUsd - result.totalAmountUsd * result.blendedApy)).toBeLessThan(0.01);
  });

  it('projected monthly return = yearly / 12', () => {
    const result = computeAllocation(ALL_THREE, 'medium', undefined, 1000);
    if (result === INSUFFICIENT_PROTOCOL_DATA) return;
    expect(Math.abs(result.projectedMonthlyReturnUsd - result.projectedYearlyReturnUsd / 12)).toBeLessThan(0.001);
  });

  it('low risk excludes Uniswap (too risky)', () => {
    const result = computeAllocation(ALL_THREE, 'low', undefined, 1000);
    if (result === INSUFFICIENT_PROTOCOL_DATA) return;
    const uniswapItem = result.lineItems.find(i => i.protocol === 'uniswap');
    expect(uniswapItem).toBeUndefined();
  });

  it('amountBigInt is a valid uint256 string', () => {
    const result = computeAllocation(ALL_THREE, 'medium', undefined, 1000);
    if (result === INSUFFICIENT_PROTOCOL_DATA) return;
    for (const item of result.lineItems) {
      expect(() => BigInt(item.amountBigInt)).not.toThrow();
      expect(BigInt(item.amountBigInt)).toBeGreaterThanOrEqual(0n);
    }
  });

  it('redistributes unavailable protocol allocation to remaining protocols', () => {
    // Only aave + vault available (no uniswap)
    const result = computeAllocation(
      [makeOpp('aave', 0.05), makeOpp('vault', 0.03)],
      'high', undefined, 1000
    );
    if (result === INSUFFICIENT_PROTOCOL_DATA) return;
    const sum = result.lineItems.reduce((s, i) => s + i.percentage, 0);
    expect(sum).toBe(100);
  });
});

// ── Property 7: Allocation Percentages Sum to 100 ────────────────────────────

describe('Property 7: Allocation Percentages Sum to 100', () => {
  it('always sums to 100 for any valid risk/goal/protocol combination', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...RISK_LEVELS),
        fc.constantFrom(...GOALS),
        fc.float({ min: 10, max: 1_000_000, noNaN: true }),
        (riskLevel, goal, amount) => {
          const result = computeAllocation(ALL_THREE, riskLevel, goal, amount);
          if (result === INSUFFICIENT_PROTOCOL_DATA) return true;
          const sum = result.lineItems.reduce((s, i) => s + i.percentage, 0);
          return sum === 100;
        }
      )
    );
  });
});

// ── Property 9: Allocation Plan Structural Completeness ──────────────────────

describe('Property 9: Allocation Plan Structural Completeness', () => {
  it('every line item has all required fields', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...RISK_LEVELS),
        fc.constantFrom(...GOALS),
        fc.float({ min: 10, max: 1_000_000, noNaN: true }),
        (riskLevel, goal, amount) => {
          const result = computeAllocation(ALL_THREE, riskLevel, goal, amount);
          if (result === INSUFFICIENT_PROTOCOL_DATA) return true;

          for (const item of result.lineItems) {
            if (
              typeof item.protocol !== 'string' ||
              typeof item.protocolName !== 'string' ||
              typeof item.opportunityType !== 'string' ||
              typeof item.percentage !== 'number' ||
              typeof item.usdAmount !== 'number' ||
              typeof item.amountBigInt !== 'string' ||
              typeof item.apy !== 'number' ||
              typeof item.riskScore !== 'number' ||
              typeof item.ilRisk !== 'string' ||
              typeof item.smartContractRisk !== 'string' ||
              typeof item.liquidityRisk !== 'string'
            ) return false;
          }

          return (
            typeof result.blendedApy === 'number' &&
            typeof result.projectedMonthlyReturnUsd === 'number' &&
            typeof result.projectedYearlyReturnUsd === 'number' &&
            typeof result.totalAmountUsd === 'number'
          );
        }
      )
    );
  });

  it('projected returns satisfy the formula', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...RISK_LEVELS),
        fc.float({ min: 10, max: 1_000_000, noNaN: true }),
        (riskLevel, amount) => {
          const result = computeAllocation(ALL_THREE, riskLevel, undefined, amount);
          if (result === INSUFFICIENT_PROTOCOL_DATA) return true;

          const expectedYearly = result.totalAmountUsd * result.blendedApy;
          const expectedMonthly = expectedYearly / 12;

          return (
            Math.abs(result.projectedYearlyReturnUsd - expectedYearly) < 0.01 &&
            Math.abs(result.projectedMonthlyReturnUsd - expectedMonthly) < 0.001
          );
        }
      )
    );
  });
});

// ── Property 10: Serialization Round-Trip ────────────────────────────────────

describe('Property 10: Serialization Round-Trip', () => {
  it('JSON serialize/deserialize preserves all plan fields', () => {
    const result = computeAllocation(ALL_THREE, 'medium', 'growth', 5000);
    if (result === INSUFFICIENT_PROTOCOL_DATA) return;

    const serialized = JSON.stringify(result);
    const deserialized = JSON.parse(serialized);

    expect(deserialized.blendedApy).toBeCloseTo(result.blendedApy, 10);
    expect(deserialized.totalAmountUsd).toBe(result.totalAmountUsd);
    expect(deserialized.lineItems).toHaveLength(result.lineItems.length);

    for (let i = 0; i < result.lineItems.length; i++) {
      expect(deserialized.lineItems[i].percentage).toBe(result.lineItems[i].percentage);
      expect(deserialized.lineItems[i].amountBigInt).toBe(result.lineItems[i].amountBigInt);
      // BigInt round-trip via string
      expect(BigInt(deserialized.lineItems[i].amountBigInt))
        .toBe(BigInt(result.lineItems[i].amountBigInt));
    }
  });
});

// ── Property 11: BigInt Amount Round-Trip ────────────────────────────────────

describe('Property 11: BigInt Amount Round-Trip', () => {
  it('parseUnits(formatUnits(x, 6), 6) === x for valid USDC amounts', async () => {
    const { parseUnits, formatUnits } = await import('viem');

    fc.assert(
      fc.property(
        fc.bigInt({ min: 0n, max: BigInt(10_000_000) * BigInt(1_000_000) }),
        (amount) => {
          const formatted = formatUnits(amount, 6);
          const reparsed = parseUnits(formatted, 6);
          return reparsed === amount;
        }
      )
    );
  });
});
