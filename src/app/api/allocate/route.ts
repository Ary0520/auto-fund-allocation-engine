import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { fetchAave } from '@/lib/fetchers/aave';
import { fetchUniswap } from '@/lib/fetchers/uniswap';
import { fetchVault } from '@/lib/fetchers/vault';
import { normalize } from '@/lib/normalizer';
import { computeAllocation, INSUFFICIENT_PROTOCOL_DATA } from '@/lib/engine';
import { explain } from '@/lib/explainer';
import logger, { truncateAddress } from '@/lib/logger';
import * as cache from '@/lib/cache';
import { recordAllocation } from '@/app/api/stats/route';

const AllocateSchema = z.object({
  amount: z.number().min(1).max(10_000_000),
  riskLevel: z.enum(['low', 'medium', 'high']),
  goal: z.enum(['passive_income', 'growth', 'balanced']).optional().or(z.literal('').transform(() => undefined)),
  walletAddress: z.string().min(1),
  chainId: z.union([z.literal(8453), z.literal(84532), z.literal(1)]),
});

export async function POST(req: NextRequest) {
  const requestId = uuidv4();
  const start = Date.now();

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'VALIDATION_ERROR', issues: [{ field: 'body', message: 'Invalid JSON' }] },
      { status: 400 }
    );
  }

  const parsed = AllocateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: 'VALIDATION_ERROR',
        issues: parsed.error.issues.map((i: { path: (string | number)[]; message: string }) => ({
          field: i.path.join('.'),
          message: i.message,
        })),
      },
      { status: 400 }
    );
  }

  const { amount, riskLevel, goal, walletAddress, chainId } = parsed.data;
  // Map testnet (84532) to mainnet Base (8453) for fetcher calls
  const supportedChainId = chainId === 84532 ? 8453 : (chainId as 8453 | 1);

  // Run all fetchers concurrently
  const [aaveResult, uniswapResult, vaultResult] = await Promise.allSettled([
    fetchAave(supportedChainId),
    fetchUniswap(supportedChainId),
    fetchVault(supportedChainId),
  ]);

  const rawData = [
    aaveResult.status === 'fulfilled'
      ? aaveResult.value
      : { protocol: 'aave' as const, available: false, fetchDurationMs: 0, cached: false },
    uniswapResult.status === 'fulfilled'
      ? uniswapResult.value
      : { protocol: 'uniswap' as const, available: false, fetchDurationMs: 0, cached: false },
    vaultResult.status === 'fulfilled'
      ? vaultResult.value
      : { protocol: 'vault' as const, available: false, fetchDurationMs: 0, cached: false },
  ];

  const degraded = rawData.some(d => !d.available);

  // Update unavailable request percentage metric
  const prevPct = cache.get<number>('health:unavailablePct') ?? 0;
  const newPct = degraded ? Math.min(100, prevPct + 1) : Math.max(0, prevPct - 0.1);
  cache.set('health:unavailablePct', newPct);

  const opportunities = normalize(rawData);
  const engineResult = computeAllocation(opportunities, riskLevel, goal, amount);

  if (engineResult === INSUFFICIENT_PROTOCOL_DATA) {
    const latencyMs = Date.now() - start;
    logger.info({
      requestId,
      wallet: truncateAddress(walletAddress),
      riskLevel,
      goal,
      latencyMs,
      error: INSUFFICIENT_PROTOCOL_DATA,
    }, 'Allocation request failed — insufficient protocol data');

    return NextResponse.json(
      {
        error: INSUFFICIENT_PROTOCOL_DATA,
        message: 'Fewer than 2 protocol data sources are available. Please retry.',
        availableProtocols: rawData.filter(d => d.available).map(d => d.protocol),
      },
      { status: 503 }
    );
  }

  const explanation = await explain(engineResult, riskLevel, goal);

  // Record stats
  recordAllocation(walletAddress, amount);

  // Save allocation snapshot for rebalance checks (25h TTL — slightly longer than daily check)
  const snapshotKey = `rebalance:snapshot:${walletAddress.toLowerCase()}:${supportedChainId}`;
  cache.set(snapshotKey, engineResult, 25 * 60 * 60 * 1000);

  const latencyMs = Date.now() - start;
  logger.info({
    requestId,
    wallet: truncateAddress(walletAddress),
    riskLevel,
    goal,
    latencyMs,
    degraded,
  }, 'Allocation request completed');

  return NextResponse.json({
    plan: engineResult,
    explanation,
    fetchedAt: new Date().toISOString(),
    degraded,
  });
}
