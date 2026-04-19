'use client';

import { useState } from 'react';
import { parseUnits } from 'viem';
import type { AllocationPlan, AIExplanation, AllocationLineItem } from '@/types';

interface AllocationPlanCardProps {
  plan: AllocationPlan;
  explanation: AIExplanation | null;
  onApplySuggestion?: (newPlan: AllocationPlan) => void;
}

function fmt(n: number | null | undefined, decimals = 2): string {
  if (n == null || isNaN(n)) return '—';
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function fmtPct(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '—';
  return `${fmt(n * 100, 2)}%`;
}

export function AllocationPlanCard({ plan, explanation, onApplySuggestion }: AllocationPlanCardProps) {
  const [applying, setApplying] = useState(false);

  function applySuggestion() {
    if (!explanation?.suggestion.newAllocations || !onApplySuggestion) return;
    setApplying(true);

    const { aave, uniswap, vault } = explanation.suggestion.newAllocations;
    const newPercentages: Record<string, number> = { aave, uniswap, vault };

    // Rebuild line items with new percentages, preserving APY/risk data
    const newLineItems: AllocationLineItem[] = plan.lineItems
      .map(item => {
        const pct = newPercentages[item.protocol] ?? 0;
        if (pct === 0) return null;
        const usdAmount = (pct / 100) * plan.totalAmountUsd;
        return {
          ...item,
          percentage: pct,
          usdAmount,
          amountBigInt: parseUnits(usdAmount.toFixed(6), 6).toString(),
        };
      })
      .filter((item): item is AllocationLineItem => item !== null);

    // Add any protocol that wasn't in original plan but is in suggestion
    plan.lineItems.forEach(item => {
      const pct = newPercentages[item.protocol] ?? 0;
      if (pct > 0 && !newLineItems.find(i => i.protocol === item.protocol)) {
        const usdAmount = (pct / 100) * plan.totalAmountUsd;
        newLineItems.push({
          ...item,
          percentage: pct,
          usdAmount,
          amountBigInt: parseUnits(usdAmount.toFixed(6), 6).toString(),
        });
      }
    });

    const blendedApy = newLineItems.reduce((s, i) => s + (i.percentage / 100) * i.apy, 0);
    const projectedYearlyReturnUsd = plan.totalAmountUsd * blendedApy;

    const newPlan: AllocationPlan = {
      ...plan,
      lineItems: newLineItems,
      blendedApy,
      projectedYearlyReturnUsd,
      projectedMonthlyReturnUsd: projectedYearlyReturnUsd / 12,
    };

    onApplySuggestion(newPlan);
    setApplying(false);
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '24px' }}>

      {/* Allocation table */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', overflow: 'hidden' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border)' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Allocation Plan</h3>
          {plan.riskLevel && (
            <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {plan.riskLevel.charAt(0).toUpperCase() + plan.riskLevel.slice(1)} risk
              {plan.goal ? ` · ${plan.goal.replace('_', ' ')}` : ''}
            </p>
          )}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['Protocol', 'Type', '%', 'Amount', 'APY', 'IL Risk', 'Smart Contract', 'Liquidity'].map(h => (
                  <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {plan.lineItems.map(item => (
                <tr key={item.protocol} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  <td style={{ padding: '14px 16px', fontWeight: 600 }}>{item.protocolName}</td>
                  <td style={{ padding: '14px 16px', color: 'var(--text-muted)', textTransform: 'capitalize' }}>{item.opportunityType}</td>
                  <td style={{ padding: '14px 16px', fontWeight: 700 }}>{item.percentage}%</td>
                  <td style={{ padding: '14px 16px' }}>${fmt(item.usdAmount)}</td>
                  <td style={{ padding: '14px 16px', color: 'var(--green)', fontWeight: 700 }}>{fmtPct(item.apy)}</td>
                  <td style={{ padding: '14px 16px', textTransform: 'capitalize', color: 'var(--text-muted)' }}>{item.ilRisk}</td>
                  <td style={{ padding: '14px 16px', textTransform: 'capitalize', color: 'var(--text-muted)' }}>{item.smartContractRisk}</td>
                  <td style={{ padding: '14px 16px', textTransform: 'capitalize', color: 'var(--text-muted)' }}>{item.liquidityRisk}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Summary metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
        {[
          { label: 'Blended APY', value: fmtPct(plan.blendedApy), highlight: true },
          { label: 'Monthly Return', value: `$${fmt(plan.projectedMonthlyReturnUsd)}`, highlight: false },
          { label: 'Yearly Return', value: `$${fmt(plan.projectedYearlyReturnUsd)}`, highlight: false },
        ].map(m => (
          <div key={m.label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '18px' }}>
            <p style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>{m.label}</p>
            <p style={{ fontSize: '26px', fontWeight: 800, color: m.highlight ? 'var(--green)' : 'var(--text)' }}>{m.value}</p>
          </div>
        ))}
      </div>

      {/* AI Explanation */}
      {explanation ? (
        <div style={{ background: 'var(--bg-card)', border: '1px solid rgba(0,255,135,0.2)', borderRadius: '16px', overflow: 'hidden' }}>
          {/* Header */}
          <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(0,255,135,0.03)' }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'rgba(0,255,135,0.1)', border: '1px solid rgba(0,255,135,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>
              🤖
            </div>
            <div>
              <p style={{ fontSize: '14px', fontWeight: 600 }}>AI Allocation Advisor</p>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>AI-powered · All figures from live on-chain data</p>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--green)' }}>
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--green)', display: 'inline-block' }} />
              Live
            </div>
          </div>

          {/* Explanation body */}
          <div style={{ padding: '24px' }}>
            <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.75, marginBottom: '20px' }}>
              {explanation.explanation}
            </p>

            {/* Suggestion */}
            <div style={{ background: 'rgba(0,255,135,0.04)', border: '1px solid rgba(0,255,135,0.15)', borderRadius: '12px', padding: '16px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                <span style={{ fontSize: '14px' }}>💡</span>
                <p style={{ fontSize: '13px', fontWeight: 600, color: 'var(--green)' }}>AI Suggestion</p>
              </div>
              <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.6, marginBottom: '14px' }}>
                {explanation.suggestion.action}
              </p>
              <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>APY impact</span>
                    <span style={{
                      fontSize: '14px', fontWeight: 700,
                      color: explanation.suggestion.projectedApyDelta >= 0 ? 'var(--green)' : 'var(--red)',
                    }}>
                      {explanation.suggestion.projectedApyDelta >= 0 ? '+' : ''}{fmtPct(explanation.suggestion.projectedApyDelta)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Risk delta</span>
                    <span style={{
                      fontSize: '14px', fontWeight: 700,
                      color: explanation.suggestion.projectedRiskDelta > 0 ? 'var(--yellow)' : 'var(--green)',
                    }}>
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
                    {applying ? 'Applying...' : 'Apply this suggestion →'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: '12px', padding: '14px 18px' }}>
          <p style={{ fontSize: '13px', color: 'var(--yellow)' }}>
            AI explanation unavailable — please refresh to retry.
          </p>
        </div>
      )}
    </div>
  );
}
