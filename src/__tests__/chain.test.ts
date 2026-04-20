import { describe, it, expect } from 'vitest';
import * as fc from 'fast-check';
import { isSupportedChain } from '@/lib/chain';

const SUPPORTED = [8453, 84532, 1];

// ── Unit tests ────────────────────────────────────────────────────────────────

describe('isSupportedChain — unit tests', () => {
  it('returns true for Base mainnet (8453)', () => {
    expect(isSupportedChain(8453)).toBe(true);
  });

  it('returns true for Base Sepolia (84532)', () => {
    expect(isSupportedChain(84532)).toBe(true);
  });

  it('returns true for Ethereum mainnet (1)', () => {
    expect(isSupportedChain(1)).toBe(true);
  });

  it('returns false for Polygon (137)', () => {
    expect(isSupportedChain(137)).toBe(false);
  });

  it('returns false for Arbitrum (42161)', () => {
    expect(isSupportedChain(42161)).toBe(false);
  });

  it('returns false for 0', () => {
    expect(isSupportedChain(0)).toBe(false);
  });
});

// ── Property 2: Chain ID Classification ──────────────────────────────────────

describe('Property 2: Chain ID Classification', () => {
  it('supported chain IDs are exactly {8453, 84532, 1}', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        (chainId) => {
          const expected = SUPPORTED.includes(chainId);
          return isSupportedChain(chainId) === expected;
        }
      )
    );
  });
});
