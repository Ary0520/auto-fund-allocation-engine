import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { fetchAave } from '@/lib/fetchers/aave';
import { fetchUniswap } from '@/lib/fetchers/uniswap';
import { fetchVault } from '@/lib/fetchers/vault';
import { normalize } from '@/lib/normalizer';
import { computeAllocation, INSUFFICIENT_PROTOCOL_DATA } from '@/lib/engine';
import * as cache from '@/lib/cache';
import type { AllocationPlan, RiskLevel, Goal } from '@/types';

const Schema = z.object({
  walletAddress: z.string().min(1),
  riskLevel: z.enum(['low', 'medium', 'high']),
  goal: z.enum(['passive_income', 'growth', 'balanced']).optional(),
  amount: z.number().min(1),
  chainId: z.union([z.literal(8453), z.literal(84532), z.literal(1)]),
  // APY shift threshold in percentage points (e.g. 2 = 2pp)
  threshold: z.number().min(0.5).max(20).default(2),
});

export interface RebalanceCheckResult {
  shouldRebalance: boolean;
  reason: string | null;
  currentBlendedApy: number | null;
  previousBlendedApy: number | null;
  apyDelta: number | null;
  newPlan: AllocationPlan | null;
  checkedAt: string;
}

function snapshotKey(wallet: string, chainId: number) {
  return `rebalance:snapshot:${wallet.toLowerCase()}:${chainId}`;
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', issues: parsed.error.issues }, { status: 400 });
  }

  const { walletAddress, riskLevel, goal, amount, chainId, threshold } = parsed.data;
  const supportedChainId = chainId === 84532 ? 8453 : (chainId as 8453 | 1);

  // Fetch current APYs
  const [aaveResult, uniswapResult, vaultResult] = await Promise.allSettled([
    fetchAave(supportedChainId),
    fetchUniswap(supportedChainId),
    fetchVault(supportedChainId),
  ]);

  const rawData = [
    aaveResult.status === 'fulfilled' ? aaveResult.value : { protocol: 'aave' as const, available: false, fetchDurationMs: 0, cached: false },
    uniswapResult.status === 'fulfilled' ? uniswapResult.value : { protocol: 'uniswap' as const, available: false, fetchDurationMs: 0, cached: false },
    vaultResult.status === 'fulfilled' ? vaultResult.value : { protocol: 'vault' as const, available: false, fetchDurationMs: 0, cached: false },
  ];

  const opportunities = normalize(rawData);
  const newPlanResult = computeAllocation(opportunities, riskLevel as RiskLevel, goal as Goal | undefined, amount);

  if (newPlanResult === INSUFFICIENT_PROTOCOL_DATA) {
    return NextResponse.json<RebalanceCheckResult>({
      shouldRebalance: false,
      reason: 'Insufficient protocol data to compute allocation',
      currentBlendedApy: null,
      previousBlendedApy: null,
      apyDelta: null,
      newPlan: null,
      checkedAt: new Date().toISOString(),
    });
  }

  const currentBlendedApy = newPlanResult.blendedApy;

  // Load previous snapshot
  const key = snapshotKey(walletAddress, supportedChainId);
  const previousPlan = cache.get<AllocationPlan>(key);

  // Save current as new snapshot (24h TTL)
  cache.set(key, newPlanResult, 25 * 60 * 60 * 1000);

  if (!previousPlan) {
    // First check — just store, no rebalance needed
    return NextResponse.json<RebalanceCheckResult>({
      shouldRebalance: false,
      reason: 'No previous allocation on record — baseline saved',
      currentBlendedApy,
      previousBlendedApy: null,
      apyDelta: null,
      newPlan: newPlanResult,
      checkedAt: new Date().toISOString(),
    });
  }

  const previousBlendedApy = previousPlan.blendedApy;
  const apyDelta = Math.abs(currentBlendedApy - previousBlendedApy) * 100; // in pp

  // Check if allocation percentages have shifted significantly
  const allocationShifted = newPlanResult.lineItems.some(newItem => {
    const oldItem = previousPlan.lineItems.find(i => i.protocol === newItem.protocol);
    return !oldItem || Math.abs(newItem.percentage - oldItem.percentage) >= 5;
  });

  const shouldRebalance = apyDelta >= threshold || allocationShifted;

  let reason: string | null = null;
  if (shouldRebalance) {
    if (apyDelta >= threshold) {
      reason = `Blended APY shifted by ${apyDelta.toFixed(2)}pp (threshold: ${threshold}pp). New optimal APY: ${(currentBlendedApy * 100).toFixed(2)}%`;
    } else {
      reason = `Optimal allocation has shifted. A rebalance could improve your yield.`;
    }
  }

  return NextResponse.json<RebalanceCheckResult>({
    shouldRebalance,
    reason,
    currentBlendedApy,
    previousBlendedApy,
    apyDelta,
    newPlan: shouldRebalance ? newPlanResult : null,
    checkedAt: new Date().toISOString(),
  });
}
