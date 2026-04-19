'use client';

import type { AllocationPlan, AIExplanation } from '@/types';

interface AllocationPlanCardProps {
  plan: AllocationPlan;
  explanation: AIExplanation | null;
}

function fmt(n: number | null | undefined, decimals = 2): string {
  if (n == null || isNaN(n)) return '—';
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function fmtPct(n: number | null | undefined): string {
  if (n == null || isNaN(n)) return '—';
  return `${fmt(n * 100, 2)}%`;
}

export function AllocationPlanCard({ plan, explanation }: AllocationPlanCardProps) {
  return (
    <div style={{ background: '#1a1a1a', borderRadius: '12px', padding: '24px', marginTop: '24px' }}>
      <h2 style={{ fontSize: '20px', marginBottom: '16px' }}>Allocation Plan</h2>

      {/* Line items table */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid #333', textAlign: 'left' }}>
              <th style={{ padding: '8px 12px' }}>Protocol</th>
              <th style={{ padding: '8px 12px' }}>Type</th>
              <th style={{ padding: '8px 12px' }}>%</th>
              <th style={{ padding: '8px 12px' }}>USD Amount</th>
              <th style={{ padding: '8px 12px' }}>APY</th>
              <th style={{ padding: '8px 12px' }}>IL Risk</th>
              <th style={{ padding: '8px 12px' }}>Smart Contract</th>
              <th style={{ padding: '8px 12px' }}>Liquidity</th>
            </tr>
          </thead>
          <tbody>
            {plan.lineItems.map(item => (
              <tr key={item.protocol} style={{ borderBottom: '1px solid #222' }}>
                <td style={{ padding: '10px 12px', fontWeight: 600 }}>{item.protocolName}</td>
                <td style={{ padding: '10px 12px', textTransform: 'capitalize' }}>{item.opportunityType}</td>
                <td style={{ padding: '10px 12px' }}>{item.percentage}%</td>
                <td style={{ padding: '10px 12px' }}>${fmt(item.usdAmount)}</td>
                <td style={{ padding: '10px 12px', color: '#4ade80' }}>{fmtPct(item.apy)}</td>
                <td style={{ padding: '10px 12px', textTransform: 'capitalize' }}>{item.ilRisk}</td>
                <td style={{ padding: '10px 12px', textTransform: 'capitalize' }}>{item.smartContractRisk}</td>
                <td style={{ padding: '10px 12px', textTransform: 'capitalize' }}>{item.liquidityRisk}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Summary */}
      <div style={{ marginTop: '20px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
        <div style={{ background: '#222', borderRadius: '8px', padding: '16px' }}>
          <p style={{ fontSize: '12px', color: '#888', marginBottom: '4px' }}>Blended APY</p>
          <p style={{ fontSize: '24px', fontWeight: 700, color: '#4ade80' }}>{fmtPct(plan.blendedApy)}</p>
        </div>
        <div style={{ background: '#222', borderRadius: '8px', padding: '16px' }}>
          <p style={{ fontSize: '12px', color: '#888', marginBottom: '4px' }}>Monthly Return</p>
          <p style={{ fontSize: '24px', fontWeight: 700 }}>${fmt(plan.projectedMonthlyReturnUsd)}</p>
        </div>
        <div style={{ background: '#222', borderRadius: '8px', padding: '16px' }}>
          <p style={{ fontSize: '12px', color: '#888', marginBottom: '4px' }}>Yearly Return</p>
          <p style={{ fontSize: '24px', fontWeight: 700 }}>${fmt(plan.projectedYearlyReturnUsd)}</p>
        </div>
      </div>

      {/* AI Explanation */}
      {explanation ? (
        <div style={{ marginTop: '20px', background: '#222', borderRadius: '8px', padding: '16px' }}>
          <h3 style={{ fontSize: '16px', marginBottom: '8px' }}>AI Explanation</h3>
          <p style={{ fontSize: '14px', lineHeight: '1.6', color: '#ccc' }}>{explanation.explanation}</p>
          <div style={{ marginTop: '12px', borderTop: '1px solid #333', paddingTop: '12px' }}>
            <p style={{ fontSize: '13px', color: '#888', marginBottom: '4px' }}>Suggestion</p>
            <p style={{ fontSize: '14px', color: '#60a5fa' }}>{explanation.suggestion.action}</p>
            <p style={{ fontSize: '13px', color: '#888', marginTop: '4px' }}>
              APY impact: {explanation.suggestion.projectedApyDelta >= 0 ? '+' : ''}{fmtPct(explanation.suggestion.projectedApyDelta)} &nbsp;|&nbsp;
              Risk impact: {explanation.suggestion.projectedRiskDelta >= 0 ? '+' : ''}{explanation.suggestion.projectedRiskDelta} pts
            </p>
          </div>
        </div>
      ) : (
        <div style={{ marginTop: '16px', background: '#2a1a00', border: '1px solid #664400', borderRadius: '8px', padding: '12px' }}>
          <p style={{ fontSize: '13px', color: '#ffaa44' }}>
            AI explanation unavailable — please refresh to retry.
          </p>
        </div>
      )}
    </div>
  );
}
