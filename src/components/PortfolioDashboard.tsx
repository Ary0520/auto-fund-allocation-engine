'use client';

import { usePortfolio } from '@/lib/usePortfolio';
import { PortfolioChart } from '@/components/PortfolioChart';

function fmt(n: number, dec = 2): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

const PROTOCOL_COLORS: Record<string, string> = {
  aave: '#b6509e',
  uniswap: '#ff007a',
  vault: '#00d4aa',
};

interface PortfolioDashboardProps {
  onRebalance: () => void;
}

export function PortfolioDashboard({ onRebalance }: PortfolioDashboardProps) {
  const { positions, totalCurrentUsd, totalDepositedUsd, totalEarnedUsd, history, loading, error, refresh } = usePortfolio();

  if (loading) return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '20px', padding: '40px', textAlign: 'center' }}>
      <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Loading positions...</p>
    </div>
  );

  if (error) return (
    <div style={{ background: 'rgba(255,68,68,0.06)', border: '1px solid rgba(255,68,68,0.2)', borderRadius: '16px', padding: '20px 24px' }}>
      <p style={{ color: 'var(--red)', fontSize: '14px' }}>Could not load portfolio: {error}</p>
    </div>
  );

  if (positions.length === 0) return null;

  const earnedPositive = totalEarnedUsd >= 0;
  const returnPct = totalDepositedUsd > 0 ? ((totalEarnedUsd / totalDepositedUsd) * 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>

      {/* Chart */}
      <PortfolioChart history={history} totalDepositedUsd={totalDepositedUsd} />

      {/* Summary header card */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '20px', overflow: 'hidden' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' }}>Total Portfolio Value</p>
            <p style={{ fontSize: '32px', fontWeight: 900, letterSpacing: '-1px' }}>${fmt(totalCurrentUsd)}</p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button onClick={refresh} className="btn-ghost" style={{ padding: '8px 14px', fontSize: '13px', borderRadius: '8px' }}>↻ Refresh</button>
            <button onClick={onRebalance} className="btn-green" style={{ padding: '8px 16px', fontSize: '13px', borderRadius: '8px' }}>Rebalance →</button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', borderBottom: '1px solid var(--border)' }}>
          {[
            { label: 'Deposited', value: `$${fmt(totalDepositedUsd)}`, sub: 'Total invested', color: 'var(--text)' },
            { label: 'Earned', value: `${earnedPositive ? '+' : ''}$${fmt(totalEarnedUsd)}`, sub: `${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}% return`, color: earnedPositive ? 'var(--green)' : 'var(--red)' },
            { label: 'Positions', value: positions.length.toString(), sub: 'Active protocols', color: 'var(--text)' },
          ].map((m, i) => (
            <div key={i} style={{ padding: '18px 24px', borderRight: i < 2 ? '1px solid var(--border)' : 'none' }}>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>{m.label}</p>
              <p style={{ fontSize: '20px', fontWeight: 800, color: m.color, marginBottom: '2px' }}>{m.value}</p>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{m.sub}</p>
            </div>
          ))}
        </div>

        {/* Position rows */}
        {positions.map((pos, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 24px', borderBottom: i < positions.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none' }}>
            {/* Protocol indicator */}
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: (PROTOCOL_COLORS[pos.protocol] ?? '#666') + '20', border: `1px solid ${(PROTOCOL_COLORS[pos.protocol] ?? '#666')}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <span style={{ fontSize: '14px' }}>{pos.protocol === 'aave' ? '🏦' : pos.protocol === 'uniswap' ? '🦄' : '🌙'}</span>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontWeight: 600, fontSize: '14px', marginBottom: '2px' }}>{pos.protocolName}</p>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{pos.protocol === 'aave' ? 'Lending' : pos.protocol === 'uniswap' ? 'Liquidity' : 'Vault'}</p>
            </div>

            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '2px' }}>Value</p>
              <p style={{ fontSize: '15px', fontWeight: 700 }}>${fmt(pos.currentValueUsd)}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '2px' }}>Deposited</p>
              <p style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-dim)' }}>${fmt(pos.depositedUsd)}</p>
            </div>
            <div style={{ textAlign: 'right', minWidth: '80px' }}>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '2px' }}>Earned</p>
              <p style={{ fontSize: '15px', fontWeight: 700, color: pos.earnedUsd >= 0 ? 'var(--green)' : 'var(--red)' }}>
                {pos.earnedUsd >= 0 ? '+' : ''}${fmt(pos.earnedUsd)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
