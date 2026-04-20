import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { InvestmentFormSchema } from '@/lib/validation';

// ── Unit tests ────────────────────────────────────────────────────────────────

describe('InvestmentFormSchema — unit tests', () => {
  it('accepts amount at minimum boundary (1)', () => {
    const result = InvestmentFormSchema.safeParse({ amount: 1, riskLevel: 'low' });
    expect(result.success).toBe(true);
  });

  it('accepts amount at maximum boundary (10_000_000)', () => {
    const result = InvestmentFormSchema.safeParse({ amount: 10_000_000, riskLevel: 'low' });
    expect(result.success).toBe(true);
  });

  it('rejects amount below minimum with correct message', () => {
    const result = InvestmentFormSchema.safeParse({ amount: 0.5, riskLevel: 'low' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Minimum investment is 1 USDC');
    }
  });

  it('rejects amount above maximum with correct message', () => {
    const result = InvestmentFormSchema.safeParse({ amount: 10_000_001, riskLevel: 'low' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Maximum investment is 10,000,000 USDC');
    }
  });

  it('rejects missing riskLevel with correct message', () => {
    const result = InvestmentFormSchema.safeParse({ amount: 100 });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe('Please select a risk level to continue');
    }
  });

  it('accepts all valid risk levels', () => {
    for (const level of ['low', 'medium', 'high'] as const) {
      expect(InvestmentFormSchema.safeParse({ amount: 100, riskLevel: level }).success).toBe(true);
    }
  });

  it('accepts optional goal', () => {
    const result = InvestmentFormSchema.safeParse({ amount: 100, riskLevel: 'low', goal: 'growth' });
    expect(result.success).toBe(true);
  });

  it('accepts missing goal (optional)', () => {
    const result = InvestmentFormSchema.safeParse({ amount: 100, riskLevel: 'low' });
    expect(result.success).toBe(true);
  });
});

// ── Property 1: Input Validation Range ───────────────────────────────────────

describe('Property 1: Input Validation Range', () => {
  it('accepts all amounts in [1, 10_000_000]', () => {
    fc.assert(
      fc.property(
        fc.float({ min: 1, max: 10_000_000, noNaN: true }),
        (amount) => {
          const result = InvestmentFormSchema.safeParse({ amount, riskLevel: 'low' });
          return result.success === true;
        }
      )
    );
  });

  it('rejects all amounts below 1', () => {
    fc.assert(
      fc.property(
        fc.double({ min: -1_000_000, max: Math.fround(0.99), noNaN: true }),
        (amount) => {
          const result = InvestmentFormSchema.safeParse({ amount, riskLevel: 'low' });
          return result.success === false;
        }
      )
    );
  });

  it('rejects all amounts above 10_000_000', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 10_000_001, max: 1_000_000_000, noNaN: true }),
        (amount) => {
          const result = InvestmentFormSchema.safeParse({ amount, riskLevel: 'low' });
          return result.success === false;
        }
      )
    );
  });
});
