'use client';

import { useState } from 'react';
import { parseUnits } from 'viem';
import type { AllocationPlan, AIExplanation, AllocationLineItem } from '@/types';
import { ShareButton } from '@/components/ShareButton';

interface AllocationPlanCardProps {
  plan: AllocationPlan;
  explanation: AIExplanation | null;
  onApplySuggestion?: (newPlan: AllocationPlan) => void;
}

function fmt(n: number | null | undefined, dec = 2): string {
  if (n == null || isNaN(n)) return '—';
  // Use more decimal places for very small numbers to avoid showing $0.00
  if (Math.abs(n) > 0 && Math.abs(n) < 0.01) {
    return n.toLocaleString('en-US', { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  }
  return n.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

function fmtPct(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '—';
  return `${fmt(n * 100, 2)}%`;
}

const PROTOCOL_META: Record<string, { emoji: string; color: string }> = {
  aave:    { emoji: '🏦', color: '#b6509e' },
  uniswap: { emoji: '🦄', color: '#ff007a' },
  vault:   { emoji: '🌙', color: '#00d4aa' },
};

const RISK_BADGE: Record<string, { bg: string; color: string }> = {
  none:   { bg: 'rgba(74,222,128,0.1)',  color: '#4ade80' },
  low:    { bg: 'rgba(251,191,36,0.1)',  color: '#fbbf24' },
  medium: { bg: 'rgba(251,146,60,0.1)',  color: '#fb923c' },
  high:   { bg: 'rgba(248,113,113,0.1)', color: '#f87171' },
};

export function AllocationPlanCard({ plan, explanation, onApplySuggestion }: AllocationPlanCardProps) {
  const [applying, setApplying] = useState(false);

  function applySuggestion() {
    if (!explanation?.suggestion.newAllocations || !onApplySuggestion) return;
    setApplying(true);
    const { aave, uniswap, vault } = explanation.suggestion.newAllocations;
    const newPercentages: Record<string, number> = { aave, uniswap, vault };

    const newLineItems: AllocationLineItem[] = plan.lineItems
      .map(item => {
        const pct = newPercentages[item.protocol] ?? 0;
        if (pct === 0) return null;
        const usdAmount = (pct / 100) * plan.totalAmountUsd;
        return { ...item, percentage: pct, usdAmount, amountBigInt: parseUnits(usdAmount.toFixed(6), 6).toString() };
      })
      .filter((item): item is AllocationLineItem => item !== null);

    plan.lineItems.forEach(item => {
      const pct = newPercentages[item.protocol] ?? 0;
      if (pct > 0 && !newLineItems.find(i => i.protocol === item.protocol)) {
        const usdAmount = (pct / 100) * plan.totalAmountUsd;
        newLineItems.push({ ...item, percentage: pct, usdAmount, amountBigInt: parseUnits(usdAmount.toFixed(6), 6).toString() });
      }
    });

    const blendedApy = newLineItems.reduce((s, i) => s + (i.percentage / 100) * i.apy, 0);
    const projectedYearlyReturnUsd = plan.totalAmountUsd * blendedApy;
    onApplySuggestion({ ...plan, lineItems: newLineItems, blendedApy, projectedYearlyReturnUsd, projectedMonthlyReturnUsd: projectedYearlyReturnUsd / 12 });
    setApplying(false);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>

      {/* Main plan card */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '20px', overflow: 'hidden' }}>

        {/* Card header */}
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '2px' }}>Your Allocation Plan</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
              {plan.riskLevel.charAt(0).toUpperCase() + plan.riskLevel.slice(1)} risk
              {plan.goal ? ` · ${plan.goal.replace('_', ' ')}` : ''}
              {' · '}${fmt(plan.totalAmountUsd)} USDC
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <ShareButton plan={plan} />
            {/* Blended APY pill */}
            <div style={{ background: 'rgba(0,255,135,0.1)', border: '1px solid rgba(0,255,135,0.2)', borderRadius: '100px', padding: '6px 14px', textAlign: 'center' }}>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '1px' }}>Blended APY</p>
              <p style={{ fontSize: '18px', fontWeight: 900, color: 'var(--green)', letterSpacing: '-0.5px' }}>{fmtPct(plan.blendedApy)}</p>
            </div>
          </div>
        </div>

        {/* Protocol allocations */}
        {plan.lineItems.map((item, i) => {
          const meta = PROTOCOL_META[item.protocol] ?? { emoji: '💰', color: '#888' };
          const ilBadge = RISK_BADGE[item.ilRisk] ?? RISK_BADGE.none;
          const scBadge = RISK_BADGE[item.smartContractRisk] ?? RISK_BADGE.low;

          return (
            <div key={item.protocol} style={{ padding: '18px 24px', borderBottom: i < plan.lineItems.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none', display: 'flex', alignItems: 'center', gap: '16px' }}>
              {/* Protocol icon */}
              <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: meta.color + '20', border: `1px solid ${meta.color}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                {meta.emoji}
              </div>

              {/* Name + type */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontWeight: 700, fontSize: '14px', marginBottom: '2px' }}>{item.protocolName}</p>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{item.opportunityType}</p>
              </div>

              {/* Allocation bar + % */}
              <div style={{ width: '120px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>${fmt(item.usdAmount)}</span>
                  <span style={{ fontSize: '13px', fontWeight: 800 }}>{item.percentage}%</span>
                </div>
                <div style={{ height: '4px', background: 'rgba(255,255,255,0.08)', borderRadius: '2px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${item.percentage}%`, background: meta.color, borderRadius: '2px', transition: 'width 0.5s ease' }} />
                </div>
              </div>

              {/* APY */}
              <div style={{ textAlign: 'right', minWidth: '60px' }}>
                <p style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>APY</p>
                <p style={{ fontSize: '16px', fontWeight: 800, color: 'var(--green)' }}>{fmtPct(item.apy)}</p>
              </div>

              {/* Risk badges */}
              <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                <span style={{ fontSize: '10px', fontWeight: 600, padding: '3px 7px', borderRadius: '100px', background: ilBadge.bg, color: ilBadge.color, textTransform: 'capitalize' }}>
                  IL: {item.ilRisk}
                </span>
                <span style={{ fontSize: '10px', fontWeight: 600, padding: '3px 7px', borderRadius: '100px', background: scBadge.bg, color: scBadge.color, textTransform: 'capitalize' }}>
                  SC: {item.smartContractRisk}
                </span>
              </div>
            </div>
          );
        })}

        {/* Returns footer */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', borderTop: '1px solid var(--border)' }}>
          {[
            { label: 'Monthly Return', value: `$${fmt(plan.projectedMonthlyReturnUsd)}` },
            { label: 'Yearly Return', value: `$${fmt(plan.projectedYearlyReturnUsd)}` },
          ].map((m, i) => (
            <div key={i} style={{ padding: '16px 24px', borderRight: i === 0 ? '1px solid var(--border)' : 'none' }}>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '4px' }}>{m.label}</p>
              <p style={{ fontSize: '20px', fontWeight: 800 }}>{m.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* AI Explanation card */}
      {explanation ? (
        <div style={{ background: 'var(--bg-card)', border: '1px solid rgba(0,255,135,0.2)', borderRadius: '20px', overflow: 'hidden' }}>
          {/* AI header */}
          <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(0,255,135,0.02)' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(0,255,135,0.1)', border: '1px solid rgba(0,255,135,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '15px' }}>🤖</div>
            <div>
              <p style={{ fontSize: '14px', fontWeight: 600 }}>AI Allocation Advisor</p>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>All figures from live on-chain data</p>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--green)' }}>
              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: 'var(--green)', display: 'inline-block' }} />
              Live
            </div>
          </div>

          <div style={{ padding: '20px 24px' }}>
            {/* Explanation text */}
            <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.75, marginBottom: '16px' }}>
              {explanation.explanation}
            </p>

            {/* Suggestion */}
            <div style={{ background: 'rgba(0,255,135,0.04)', border: '1px solid rgba(0,255,135,0.15)', borderRadius: '12px', padding: '16px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
                <span style={{ fontSize: '14px' }}>💡</span>
                <p style={{ fontSize: '13px', fontWeight: 700, color: 'var(--green)' }}>AI Suggestion</p>
              </div>
              <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.6, marginBottom: '14px' }}>
                {explanation.suggestion.action}
              </p>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                <div style={{ display: 'flex', gap: '16px' }}>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>APY impact</span>
                    <span style={{ fontSize: '14px', fontWeight: 700, color: explanation.suggestion.projectedApyDelta >= 0 ? 'var(--green)' : 'var(--red)', marginLeft: '4px' }}>
                      {explanation.suggestion.projectedApyDelta >= 0 ? '+' : ''}{fmtPct(explanation.suggestion.projectedApyDelta)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Risk delta</span>
                    <span style={{ fontSize: '14px', fontWeight: 700, color: explanation.suggestion.projectedRiskDelta > 0 ? 'var(--yellow)' : 'var(--green)', marginLeft: '4px' }}>
                      {explanation.suggestion.projectedRiskDelta >= 0 ? '+' : ''}{explanation.suggestion.projectedRiskDelta} pts
                    </span>
                  </div>
                </div>
                {explanation.suggestion.newAllocations && onApplySuggestion && (
                  <button
                    onClick={applySuggestion}
                    disabled={applying}
                    className="btn-green"
                    style={{ padding: '8px 18px', fontSize: '13px', borderRadius: '8px', flexShrink: 0 }}
                  >
                    {applying ? 'Applying...' : 'Apply suggestion →'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : onApplySuggestion === undefined ? null : (
        <div style={{ background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: '12px', padding: '12px 16px', display: 'flex', gap: '8px', alignItems: 'center' }}>
          <span>⚠️</span>
          <p style={{ fontSize: '13px', color: 'var(--yellow)' }}>AI explanation unavailable — please refresh to retry.</p>
        </div>
      )}
    </div>
  );
}
