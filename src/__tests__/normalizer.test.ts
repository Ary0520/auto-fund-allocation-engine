import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { normalize, computeIL } from '@/lib/normalizer';
import type { RawProtocolData } from '@/types';

function makeRaw(protocol: 'aave' | 'uniswap' | 'vault', apy: number, tvlUsd?: number): RawProtocolData {
  return { protocol, available: true, rawApy: apy, tvlUsd, fetchDurationMs: 10, cached: false };
}

// ── Unit tests ────────────────────────────────────────────────────────────────

describe('DataNormalizer — unit tests', () => {
  it('filters out unavailable protocols', () => {
    const raw: RawProtocolData[] = [
      { protocol: 'aave', available: false, fetchDurationMs: 0, cached: false },
      makeRaw('uniswap', 0.05),
    ];
    const result = normalize(raw);
    expect(result).toHaveLength(1);
    expect(result[0].protocol).toBe('uniswap');
  });

  it('discards APY values outside [0, 100]', () => {
    const raw = [makeRaw('aave', 150), makeRaw('uniswap', -0.01), makeRaw('vault', 0.05)];
    const result = normalize(raw);
    expect(result).toHaveLength(1);
    expect(result[0].protocol).toBe('vault');
  });

  it('applies liquidity penalty at TVL < 1_000_000', () => {
    const withPenalty = normalize([makeRaw('vault', 0.05, 999_999)]);
    const withoutPenalty = normalize([makeRaw('vault', 0.05, 1_000_000)]);
    expect(withPenalty[0].riskScore).toBeGreaterThan(withoutPenalty[0].riskScore);
  });

  it('does NOT apply liquidity penalty at TVL exactly 1_000_000', () => {
    const base = normalize([makeRaw('vault', 0.05, 10_000_000)])[0].riskScore;
    const atBoundary = normalize([makeRaw('vault', 0.05, 1_000_000)])[0].riskScore;
    expect(atBoundary).toBe(base);
  });

  it('caps risk score at 100 after penalty', () => {
    // vault base is 30, max is 80, penalty is +15 → should cap at 100 if base is near max
    const result = normalize([makeRaw('vault', 0.05, 500_000)]);
    expect(result[0].riskScore).toBeLessThanOrEqual(100);
  });

  it('assigns correct protocol names', () => {
    const result = normalize([makeRaw('aave', 0.05), makeRaw('uniswap', 0.1), makeRaw('vault', 0.03)]);
    const names = result.map(r => r.protocolName);
    expect(names).toContain('Aave V3 USDC');
    expect(names).toContain('Uniswap V3 USDC/ETH');
    expect(names).toContain('Moonwell mwUSDC');
  });
});

// ── Property 5: Risk Score Range Invariant ────────────────────────────────────

describe('Property 5: Risk Score Range Invariant', () => {
  const RANGES = {
    aave:    [0, 25],
    uniswap: [30, 70],
    vault:   [20, 80],
  } as const;

  it('Aave risk score stays in [0, 25] (no liquidity penalty)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 1_000_000, max: 1_000_000_000, noNaN: true }),
        (apy, tvl) => {
          const result = normalize([makeRaw('aave', apy, tvl)]);
          if (result.length === 0) return true;
          return result[0].riskScore >= 0 && result[0].riskScore <= 25;
        }
      )
    );
  });

  it('Uniswap risk score stays in [30, 70] (no liquidity penalty)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 1_000_000, max: 1_000_000_000, noNaN: true }),
        (apy, tvl) => {
          const result = normalize([makeRaw('uniswap', apy, tvl)]);
          if (result.length === 0) return true;
          return result[0].riskScore >= 30 && result[0].riskScore <= 70;
        }
      )
    );
  });

  it('Vault risk score stays in [20, 80] (no liquidity penalty)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 1_000_000, max: 1_000_000_000, noNaN: true }),
        (apy, tvl) => {
          const result = normalize([makeRaw('vault', apy, tvl)]);
          if (result.length === 0) return true;
          return result[0].riskScore >= 20 && result[0].riskScore <= 80;
        }
      )
    );
  });

  it('risk score never exceeds 100 even with liquidity penalty', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('aave', 'uniswap', 'vault') as fc.Arbitrary<'aave' | 'uniswap' | 'vault'>,
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 999_999, noNaN: true }),
        (protocol, apy, tvl) => {
          const result = normalize([makeRaw(protocol, apy, tvl)]);
          if (result.length === 0) return true;
          return result[0].riskScore <= 100;
        }
      )
    );
  });
});

// ── Property 6: IL Formula Correctness ───────────────────────────────────────

describe('Property 6: IL Formula Correctness', () => {
  it('IL is exactly 0 when price ratio is 1 (no price change)', () => {
    expect(computeIL(1)).toBe(0);
  });

  it('IL is always in [0, 1) for any positive price ratio', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.001, max: 1000, noNaN: true }),
        (priceRatio) => {
          const il = computeIL(priceRatio);
          return il >= 0 && il < 1;
        }
      )
    );
  });

  it('IL is symmetric: IL(r) === IL(1/r)', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.01, max: 100, noNaN: true }),
        (r) => {
          const il1 = computeIL(r);
          const il2 = computeIL(1 / r);
          return Math.abs(il1 - il2) < 1e-10;
        }
      )
    );
  });

  it('IL increases as price ratio moves further from 1', () => {
    expect(computeIL(2)).toBeGreaterThan(computeIL(1.5));
    expect(computeIL(1.5)).toBeGreaterThan(computeIL(1.1));
    expect(computeIL(0.5)).toBeGreaterThan(computeIL(0.8));
  });

  it('returns 0 for non-positive price ratio', () => {
    expect(computeIL(0)).toBe(0);
    expect(computeIL(-1)).toBe(0);
  });
});

// ── Property 12: APY Plausibility Validation ─────────────────────────────────

describe('Property 12: APY Plausibility Validation', () => {
  it('accepts APY values in [0, 100]', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 100, noNaN: true }),
        (apy) => {
          const result = normalize([makeRaw('aave', apy, 5_000_000)]);
          return result.length === 1;
        }
      )
    );
  });

  it('discards APY values above 100', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 100.001, max: 1_000_000, noNaN: true }),
        (apy) => {
          const result = normalize([makeRaw('aave', apy, 5_000_000)]);
          return result.length === 0;
        }
      )
    );
  });

  it('discards negative APY values', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1_000_000, max: -0.001, noNaN: true }),
        (apy) => {
          const result = normalize([makeRaw('aave', apy, 5_000_000)]);
          return result.length === 0;
        }
      )
    );
  });
});

