'use client';

import { usePortfolio } from '@/lib/usePortfolio';

function fmt(n: number, dec = 2): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function earnedColor(n: number): string {
  if (n > 0) return '#4ade80';
  if (n < 0) return '#ff6b6b';
  return '#888';
}

interface PortfolioDashboardProps {
  onRebalance: () => void;
}

export function PortfolioDashboard({ onRebalance }: PortfolioDashboardProps) {
  const { positions, totalCurrentUsd, totalDepositedUsd, totalEarnedUsd, loading, error, refresh } =
    usePortfolio();

  if (loading) {
    return (
      <div style={{ background: '#1a1a1a', borderRadius: '12px', padding: '24px', marginBottom: '24px' }}>
        <p style={{ color: '#888', fontSize: '14px' }}>Loading your portfolio...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ background: '#1a1a1a', borderRadius: '12px', padding: '24px', marginBottom: '24px' }}>
        <p style={{ color: '#ff6b6b', fontSize: '14px' }}>Could not load portfolio: {error}</p>
      </div>
    );
  }

  if (positions.length === 0) return null;

  return (
    <div style={{ background: '#1a1a1a', borderRadius: '12px', padding: '24px', marginBottom: '24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Your Portfolio</h2>
          <p style={{ fontSize: '13px', color: '#888' }}>Active positions across protocols</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={refresh}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #333',
              background: 'transparent',
              color: '#888',
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            Refresh
          </button>
          <button
            onClick={onRebalance}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              background: '#0052ff',
              color: 'white',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Rebalance
          </button>
        </div>
      </div>

      {/* Summary row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '20px' }}>
        <div style={{ background: '#222', borderRadius: '8px', padding: '14px' }}>
          <p style={{ fontSize: '11px', color: '#888', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Value</p>
          <p style={{ fontSize: '22px', fontWeight: 700 }}>${fmt(totalCurrentUsd)}</p>
        </div>
        <div style={{ background: '#222', borderRadius: '8px', padding: '14px' }}>
          <p style={{ fontSize: '11px', color: '#888', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Deposited</p>
          <p style={{ fontSize: '22px', fontWeight: 700 }}>${fmt(totalDepositedUsd)}</p>
        </div>
        <div style={{ background: '#222', borderRadius: '8px', padding: '14px' }}>
          <p style={{ fontSize: '11px', color: '#888', marginBottom: '4px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Earned</p>
          <p style={{ fontSize: '22px', fontWeight: 700, color: earnedColor(totalEarnedUsd) }}>
            {totalEarnedUsd >= 0 ? '+' : ''}${fmt(totalEarnedUsd)}
          </p>
        </div>
      </div>

      {/* Position rows */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {positions.map((pos, i) => (
          <div
            key={i}
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto auto auto',
              alignItems: 'center',
              gap: '16px',
              padding: '12px 14px',
              background: '#222',
              borderRadius: '8px',
              fontSize: '14px',
            }}
          >
            <div>
              <p style={{ fontWeight: 600, marginBottom: '2px' }}>{pos.protocolName}</p>
              <p style={{ fontSize: '12px', color: '#888', textTransform: 'capitalize' }}>{pos.protocol}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '12px', color: '#888', marginBottom: '2px' }}>Value</p>
              <p style={{ fontWeight: 600 }}>${fmt(pos.currentValueUsd)}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '12px', color: '#888', marginBottom: '2px' }}>Deposited</p>
              <p>${fmt(pos.depositedUsd)}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '12px', color: '#888', marginBottom: '2px' }}>Earned</p>
              <p style={{ color: earnedColor(pos.earnedUsd), fontWeight: 600 }}>
                {pos.earnedUsd >= 0 ? '+' : ''}${fmt(pos.earnedUsd)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
