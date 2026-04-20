'use client';

export interface PortfolioSnapshot {
  timestamp: number;       // unix ms
  totalValueUsd: number;
  totalDepositedUsd: number;
  earnedUsd: number;
}

const HISTORY_KEY = (address: string) =>
  `portfolio_history_${address.toLowerCase()}`;

const MAX_SNAPSHOTS = 365; // keep up to 1 year of daily snapshots

export function recordSnapshot(
  address: string,
  totalValueUsd: number,
  totalDepositedUsd: number
): void {
  if (typeof window === 'undefined') return;
  if (totalValueUsd <= 0) return;

  const key = HISTORY_KEY(address);
  const existing: PortfolioSnapshot[] = JSON.parse(
    localStorage.getItem(key) ?? '[]'
  );

  const now = Date.now();
  const lastSnapshot = existing[existing.length - 1];

  // Only record if last snapshot was > 1 hour ago (prevents spam on page refresh)
  if (lastSnapshot && now - lastSnapshot.timestamp < 60 * 60 * 1000) {
    // Update the last snapshot in place instead of adding a new one
    existing[existing.length - 1] = {
      timestamp: lastSnapshot.timestamp,
      totalValueUsd,
      totalDepositedUsd,
      earnedUsd: totalValueUsd - totalDepositedUsd,
    };
  } else {
    existing.push({
      timestamp: now,
      totalValueUsd,
      totalDepositedUsd,
      earnedUsd: totalValueUsd - totalDepositedUsd,
    });
  }

  // Trim to max snapshots
  const trimmed = existing.slice(-MAX_SNAPSHOTS);
  localStorage.setItem(key, JSON.stringify(trimmed));
}

export function getHistory(address: string): PortfolioSnapshot[] {
  if (typeof window === 'undefined') return [];
  const key = HISTORY_KEY(address);
  return JSON.parse(localStorage.getItem(key) ?? '[]');
}

export function clearHistory(address: string): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(HISTORY_KEY(address));
}
