'use client';

import { useEffect, useState } from 'react';

interface Stats {
  totalAllocations: number;
  totalVolumeUsd: number;
  uniqueWallets: number;
}

export function SocialProof() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch('/api/stats')
      .then(r => r.json())
      .then(setStats)
      .catch(() => {});
  }, []);

  if (!stats || stats.uniqueWallets === 0) return null;

  return (
    <div style={{
      display: 'flex',
      gap: '24px',
      justifyContent: 'center',
      padding: '12px 0',
      marginBottom: '24px',
      borderBottom: '1px solid #222',
    }}>
      <Stat value={stats.uniqueWallets} label="wallets" />
      <Stat value={`$${fmt(stats.totalVolumeUsd)}`} label="allocated" />
      <Stat value={stats.totalAllocations} label="plans generated" />
    </div>
  );
}

function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <p style={{ fontSize: '18px', fontWeight: 700, color: '#f0f0f0' }}>{value}</p>
      <p style={{ fontSize: '12px', color: '#666' }}>{label}</p>
    </div>
  );
}

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(0);
}
