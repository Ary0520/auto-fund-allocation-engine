import { NextResponse } from 'next/server';
import * as cache from '@/lib/cache';

interface ProtocolHealth {
  status: 'ok' | 'error';
  lastFetchAt: string | null;
}

export async function GET() {
  const aave = cache.get<ProtocolHealth>('health:aave') ?? { status: 'ok', lastFetchAt: null };
  const uniswap = cache.get<ProtocolHealth>('health:uniswap') ?? { status: 'ok', lastFetchAt: null };
  const vault = cache.get<ProtocolHealth>('health:vault') ?? { status: 'ok', lastFetchAt: null };
  const unavailableRequestPct = cache.get<number>('health:unavailablePct') ?? 0;

  const allOk = aave.status === 'ok' && uniswap.status === 'ok' && vault.status === 'ok';

  return NextResponse.json({
    status: allOk ? 'ok' : 'degraded',
    protocols: { aave, uniswap, vault },
    unavailableRequestPct,
  });
}
