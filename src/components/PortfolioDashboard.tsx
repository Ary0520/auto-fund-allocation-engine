'use client';

import { usePortfolio } from '@/lib/usePortfolio';

function fmt(n: number, dec = 2): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

interface PortfolioDashboardProps {
  onRebalance: () => void;
}

export function PortfolioDashboard({ onRebalance }: PortfolioDashboardProps) {
  const { positions, totalCurrentUsd, totalDepositedUsd, totalEarnedUsd, loading, error, refresh } = usePortfolio();

  if (loading) return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '32px', textAlign: 'center' }}>
      <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Loading positions...</p>
    </div>
  );

  if (error) return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '24px' }}>
      <p style={{ color: 'var(--red)', fontSize: '14px' }}>Could not load portfolio: {error}</p>
    </div>
  );

  if (positions.length === 0) return null;

  const earnedPositive = totalEarnedUsd >= 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
        {[
          { label: 'Total Value', value: `$${fmt(totalCurrentUsd)}`, color: 'var(--text)' },
          { label: 'Deposited', value: `$${fmt(totalDepositedUsd)}`, color: 'var(--text)' },
          { label: 'Earned', value: `${earnedPositive ? '+' : ''}$${fmt(totalEarnedUsd)}`, color: earnedPositive ? 'var(--green)' : 'var(--red)' },
        ].map(m => (
          <div key={m.label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '18px' }}>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>{m.label}</p>
            <p style={{ fontSize: '24px', fontWeight: 800, color: m.color }}>{m.value}</p>
          </div>
        ))}
      </div>

      {/* Positions */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 700 }}>Active Positions</h3>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={refresh} className="btn-ghost" style={{ padding: '6px 12px', fontSize: '12px', borderRadius: '8px' }}>Refresh</button>
            <button onClick={onRebalance} className="btn-green" style={{ padding: '6px 14px', fontSize: '12px', borderRadius: '8px' }}>Rebalance</button>
          </div>
        </div>
        {positions.map((pos, i) => (
          <div key={i} style={{
            display: 'grid', gridTemplateColumns: '1fr repeat(3, auto)',
            alignItems: 'center', gap: '24px', padding: '16px 20px',
            borderBottom: i < positions.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
          }}>
            <div>
              <p style={{ fontWeight: 600, fontSize: '14px', marginBottom: '2px' }}>{pos.protocolName}</p>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{pos.protocol}</p>
            </div>
            {[
              { label: 'Value', value: `$${fmt(pos.currentValueUsd)}` },
              { label: 'Deposited', value: `$${fmt(pos.depositedUsd)}` },
              { label: 'Earned', value: `${pos.earnedUsd >= 0 ? '+' : ''}$${fmt(pos.earnedUsd)}`, color: pos.earnedUsd >= 0 ? 'var(--green)' : 'var(--red)' },
            ].map(m => (
              <div key={m.label} style={{ textAlign: 'right' }}>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>{m.label}</p>
                <p style={{ fontSize: '14px', fontWeight: 600, color: m.color ?? 'var(--text)' }}>{m.value}</p>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
