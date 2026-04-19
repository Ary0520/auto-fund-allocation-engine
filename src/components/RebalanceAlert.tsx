'use client';

import { useEffect, useState, useCallback } from 'react';
import type { RebalanceCheckResult } from '@/app/api/rebalance-check/route';
import type { AllocationPlan, RiskLevel, Goal } from '@/types';

interface RebalanceAlertProps {
  walletAddress: string;
  chainId: number;
  riskLevel: RiskLevel;
  goal?: Goal;
  amount: number;
  onRebalanceReady: (plan: AllocationPlan) => void;
}

const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000; // 24h
const LAST_CHECK_KEY = (wallet: string) => `rebalance:lastCheck:${wallet.toLowerCase()}`;

export function RebalanceAlert({
  walletAddress,
  chainId,
  riskLevel,
  goal,
  amount,
  onRebalanceReady,
}: RebalanceAlertProps) {
  const [result, setResult] = useState<RebalanceCheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const runCheck = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch('/api/rebalance-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress, chainId, riskLevel, goal, amount, threshold: 2 }),
      });
      if (!res.ok) return;
      const data: RebalanceCheckResult = await res.json();
      setResult(data);
      localStorage.setItem(LAST_CHECK_KEY(walletAddress), Date.now().toString());
    } catch {
      // silent fail — non-critical
    } finally {
      setChecking(false);
    }
  }, [walletAddress, chainId, riskLevel, goal, amount]);

  useEffect(() => {
    if (!walletAddress) return;

    // Check if we've already run today
    const lastCheck = parseInt(localStorage.getItem(LAST_CHECK_KEY(walletAddress)) ?? '0');
    const hoursSince = (Date.now() - lastCheck) / (1000 * 60 * 60);

    if (hoursSince >= 24) {
      // Small delay so it doesn't fire immediately on mount
      const t = setTimeout(runCheck, 3000);
      return () => clearTimeout(t);
    }
  }, [walletAddress, runCheck]);

  if (!result?.shouldRebalance || dismissed) return null;

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, #0a1628 0%, #0d2040 100%)',
        border: '1px solid #1e4080',
        borderRadius: '12px',
        padding: '16px 20px',
        marginBottom: '24px',
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
      }}
    >
      {/* Pulse dot */}
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <div
          style={{
            width: '10px',
            height: '10px',
            borderRadius: '50%',
            background: '#3b82f6',
            animation: 'pulse 2s infinite',
          }}
        />
      </div>

      <div style={{ flex: 1 }}>
        <p style={{ fontSize: '14px', fontWeight: 600, color: '#93c5fd', marginBottom: '2px' }}>
          Rebalance opportunity detected
        </p>
        <p style={{ fontSize: '13px', color: '#64748b' }}>
          {result.reason}
          {result.previousBlendedApy != null && result.currentBlendedApy != null && (
            <span style={{ color: '#4ade80', marginLeft: '6px' }}>
              {(result.previousBlendedApy * 100).toFixed(2)}% → {(result.currentBlendedApy * 100).toFixed(2)}%
            </span>
          )}
        </p>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
        <button
          onClick={() => {
            if (result.newPlan) onRebalanceReady(result.newPlan);
            setDismissed(true);
          }}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            border: 'none',
            background: '#3b82f6',
            color: 'white',
            fontSize: '13px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          View new plan
        </button>
        <button
          onClick={() => setDismissed(true)}
          style={{
            padding: '8px 12px',
            borderRadius: '8px',
            border: '1px solid #1e4080',
            background: 'transparent',
            color: '#64748b',
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
