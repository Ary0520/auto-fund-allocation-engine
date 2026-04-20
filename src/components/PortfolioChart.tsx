'use client';

import { useState, useMemo } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import type { PortfolioSnapshot } from '@/lib/portfolioHistory';

interface PortfolioChartProps {
  history: PortfolioSnapshot[];
  totalDepositedUsd: number;
}

type Range = '1W' | '1M' | 'ALL';

function fmtDate(ts: number, range: Range): string {
  const d = new Date(ts);
  if (range === '1W') {
    return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function fmtUsd(n: number): string {
  if (Math.abs(n) < 0.01 && n !== 0) return `$${n.toFixed(4)}`;
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;

  const value = payload.find((p: { dataKey: string }) => p.dataKey === 'totalValueUsd')?.value;
  const deposited = payload.find((p: { dataKey: string }) => p.dataKey === 'totalDepositedUsd')?.value;
  const earned = value != null && deposited != null ? value - deposited : null;

  return (
    <div style={{
      background: '#111',
      border: '1px solid rgba(0,255,135,0.2)',
      borderRadius: '10px',
      padding: '12px 16px',
      fontSize: '13px',
      boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
    }}>
      <p style={{ color: '#666', marginBottom: '8px', fontSize: '12px' }}>{label}</p>
      {value != null && (
        <p style={{ color: '#f0f0f0', fontWeight: 700, marginBottom: '4px' }}>
          Value: <span style={{ color: '#00ff87' }}>{fmtUsd(value)}</span>
        </p>
      )}
      {deposited != null && (
        <p style={{ color: '#666', marginBottom: '4px' }}>
          Deposited: {fmtUsd(deposited)}
        </p>
      )}
      {earned != null && (
        <p style={{ color: earned >= 0 ? '#00ff87' : '#ff4444', fontWeight: 600 }}>
          Earned: {earned >= 0 ? '+' : ''}{fmtUsd(earned)}
        </p>
      )}
    </div>
  );
}

export function PortfolioChart({ history, totalDepositedUsd }: PortfolioChartProps) {
  const [range, setRange] = useState<Range>('ALL');

  const filtered = useMemo(() => {
    if (history.length === 0) return [];
    const now = Date.now();
    const cutoff = range === '1W'
      ? now - 7 * 24 * 60 * 60 * 1000
      : range === '1M'
      ? now - 30 * 24 * 60 * 60 * 1000
      : 0;

    const data = history
      .filter(s => s.timestamp >= cutoff)
      .map(s => ({
        ...s,
        label: fmtDate(s.timestamp, range),
      }));

    // Need at least 2 points for a meaningful chart
    return data;
  }, [history, range]);

  // Calculate performance metrics
  const first = filtered[0];
  const last = filtered[filtered.length - 1];
  const valueChange = first && last ? last.totalValueUsd - first.totalValueUsd : 0;
  const pctChange = first && first.totalValueUsd > 0
    ? (valueChange / first.totalValueUsd) * 100
    : 0;

  const minValue = filtered.length > 0
    ? Math.min(...filtered.map(d => Math.min(d.totalValueUsd, d.totalDepositedUsd))) * 0.998
    : 0;
  const maxValue = filtered.length > 0
    ? Math.max(...filtered.map(d => d.totalValueUsd)) * 1.002
    : 1;

  if (history.length < 2) {
    return (
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border)',
        borderRadius: '16px',
        padding: '32px',
        textAlign: 'center',
      }}>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '6px' }}>
          📈 Portfolio chart
        </p>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
          Chart will appear after your first portfolio refresh. Come back tomorrow to see your yield growing.
        </p>
      </div>
    );
  }

  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border)',
      borderRadius: '20px',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' }}>Portfolio Value</p>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px' }}>
            <p style={{ fontSize: '28px', fontWeight: 900, letterSpacing: '-1px' }}>
              {last ? fmtUsd(last.totalValueUsd) : '—'}
            </p>
            {valueChange !== 0 && (
              <span style={{
                fontSize: '14px', fontWeight: 700,
                color: valueChange >= 0 ? 'var(--green)' : 'var(--red)',
                background: valueChange >= 0 ? 'rgba(0,255,135,0.1)' : 'rgba(255,68,68,0.1)',
                padding: '2px 8px', borderRadius: '100px',
              }}>
                {valueChange >= 0 ? '+' : ''}{fmtUsd(valueChange)} ({pctChange >= 0 ? '+' : ''}{pctChange.toFixed(3)}%)
              </span>
            )}
          </div>
        </div>

        {/* Range selector */}
        <div style={{ display: 'flex', gap: '4px', background: 'rgba(255,255,255,0.04)', borderRadius: '8px', padding: '3px' }}>
          {(['1W', '1M', 'ALL'] as Range[]).map(r => (
            <button
              key={r}
              onClick={() => setRange(r)}
              style={{
                padding: '5px 12px', borderRadius: '6px', border: 'none',
                background: range === r ? 'var(--bg-card)' : 'transparent',
                color: range === r ? 'var(--text)' : 'var(--text-muted)',
                fontSize: '12px', fontWeight: range === r ? 700 : 400,
                cursor: 'pointer', transition: 'all 0.15s',
              }}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      <div style={{ padding: '8px 0 0' }}>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart
            data={filtered}
            margin={{ top: 8, right: 24, left: 0, bottom: 0 }}
          >
            <defs>
              <linearGradient id="greenGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#00ff87" stopOpacity={0.15} />
                <stop offset="95%" stopColor="#00ff87" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="greyGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#444" stopOpacity={0.1} />
                <stop offset="95%" stopColor="#444" stopOpacity={0} />
              </linearGradient>
            </defs>

            <CartesianGrid
              strokeDasharray="3 3"
              stroke="rgba(255,255,255,0.04)"
              vertical={false}
            />

            <XAxis
              dataKey="label"
              tick={{ fill: '#555', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
            />

            <YAxis
              domain={[minValue, maxValue]}
              tick={{ fill: '#555', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `$${v.toFixed(2)}`}
              width={64}
            />

            <Tooltip content={<CustomTooltip />} />

            {/* Deposited baseline — grey dashed */}
            <Area
              type="monotone"
              dataKey="totalDepositedUsd"
              stroke="#333"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              fill="url(#greyGradient)"
              dot={false}
              activeDot={false}
            />

            {/* Portfolio value — green */}
            <Area
              type="monotone"
              dataKey="totalValueUsd"
              stroke="#00ff87"
              strokeWidth={2}
              fill="url(#greenGradient)"
              dot={false}
              activeDot={{
                r: 4,
                fill: '#00ff87',
                stroke: '#0a0a0a',
                strokeWidth: 2,
              }}
            />

            {/* Reference line at deposit amount */}
            {totalDepositedUsd > 0 && (
              <ReferenceLine
                y={totalDepositedUsd}
                stroke="rgba(255,255,255,0.1)"
                strokeDasharray="2 4"
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Legend */}
      <div style={{ padding: '12px 24px 16px', display: 'flex', gap: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '16px', height: '2px', background: '#00ff87', borderRadius: '1px' }} />
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Portfolio value</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '16px', height: '2px', background: '#333', borderRadius: '1px', borderTop: '1px dashed #555' }} />
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Amount deposited</span>
        </div>
      </div>
    </div>
  );
}
