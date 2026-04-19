import { NextResponse } from 'next/server';
import * as cache from '@/lib/cache';

// In-memory counters — persist within a serverless instance lifetime
// For production, replace with a Redis/KV store
let totalAllocations = 0;
let totalVolumeUsd = 0;
const uniqueWallets = new Set<string>();

export function recordAllocation(walletAddress: string, amountUsd: number) {
  totalAllocations++;
  totalVolumeUsd += amountUsd;
  uniqueWallets.add(walletAddress.toLowerCase());
  cache.set('stats:allocations', totalAllocations, 365 * 24 * 60 * 60 * 1000);
  cache.set('stats:volume', totalVolumeUsd, 365 * 24 * 60 * 60 * 1000);
  cache.set('stats:wallets', uniqueWallets.size, 365 * 24 * 60 * 60 * 1000);
}

export async function GET() {
  return NextResponse.json({
    totalAllocations: cache.get<number>('stats:allocations') ?? 0,
    totalVolumeUsd: cache.get<number>('stats:volume') ?? 0,
    uniqueWallets: cache.get<number>('stats:wallets') ?? 0,
  });
}
