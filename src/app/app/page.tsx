'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useAccount } from 'wagmi';
import Link from 'next/link';
import { WalletButton } from '@/components/WalletButton';
import { InvestmentForm } from '@/components/InvestmentForm';
import { AllocationPlanCard } from '@/components/AllocationPlanCard';
import { TransactionExecutor } from '@/components/TransactionExecutor';
import { PortfolioDashboard } from '@/components/PortfolioDashboard';
import { WithdrawPanel } from '@/components/WithdrawPanel';
import { RebalanceAlert } from '@/components/RebalanceAlert';
import { usePortfolio } from '@/lib/usePortfolio';
import type { InvestmentFormValues } from '@/lib/validation';
import type { AllocateResponse, AllocationPlan } from '@/types';

async function fetchAllocation(
  values: InvestmentFormValues & { walletAddress: string; chainId: number },
): Promise<AllocateResponse> {
  const res = await fetch('/api/allocate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(values),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: 'Unknown error' }));
    throw new Error(error.message ?? `HTTP ${res.status}`);
  }
  return res.json();
}

type Tab = 'allocate' | 'portfolio' | 'withdraw';

const TAB_ICONS: Record<Tab, string> = {
  allocate: '⚡',
  portfolio: '📊',
  withdraw: '↩',
};

export default function AppPage() {
  const { address, chainId } = useAccount();
  const [lastFormValues, setLastFormValues] = useState<InvestmentFormValues | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('allocate');
  const [suggestedPlan, setSuggestedPlan] = useState<AllocationPlan | null>(null);
  const portfolio = usePortfolio();

  const mutation = useMutation({
    mutationFn: fetchAllocation,
    onError: (error) => console.error('[Allocate] API error:', error),
    onSuccess: () => {
      setSuggestedPlan(null);
      setActiveTab('allocate');
    },
  });

  function handleSubmit(values: InvestmentFormValues) {
    if (!address || !chainId) return;
    setLastFormValues(values);
    mutation.mutate({ ...values, walletAddress: address, chainId });
  }

  const supportedChainId = chainId === 8453 || chainId === 84532 || chainId === 1
    ? (chainId as 8453 | 84532 | 1)
    : undefined;

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'allocate', label: 'Allocate' },
    { id: 'portfolio', label: 'Portfolio', count: portfolio.positions.length || undefined },
    { id: 'withdraw', label: 'Withdraw', count: portfolio.positions.length || undefined },
  ];

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh' }}>

      {/* NAV */}
      <nav className="nav" style={{ padding: '0 clamp(16px, 4vw, 40px)', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none', color: 'inherit' }}>
          <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: '14px', fontWeight: 900, color: '#000' }}>A</span>
          </div>
          <span style={{ fontWeight: 700, fontSize: '16px', letterSpacing: '-0.3px' }}>Allocate</span>
        </Link>
        <WalletButton />
      </nav>

      <div style={{ maxWidth: '900px', margin: '0 auto', padding: '80px clamp(16px, 4vw, 40px) 80px' }}>

        {/* Rebalance alert */}
        {address && lastFormValues && chainId && (
          <RebalanceAlert
            walletAddress={address}
            chainId={chainId}
            riskLevel={lastFormValues.riskLevel}
            goal={lastFormValues.goal}
            amount={lastFormValues.amount}
            onRebalanceReady={() => setActiveTab('allocate')}
          />
        )}

        {/* Page header */}
        <div style={{ marginBottom: '32px' }}>
          <h1 style={{ fontSize: 'clamp(22px, 3vw, 28px)', fontWeight: 800, letterSpacing: '-0.5px', marginBottom: '4px' }}>
            {activeTab === 'allocate' && 'Allocation Engine'}
            {activeTab === 'portfolio' && 'Your Portfolio'}
            {activeTab === 'withdraw' && 'Withdraw Funds'}
          </h1>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
            {activeTab === 'allocate' && 'AI-optimized USDC allocation across DeFi protocols'}
            {activeTab === 'portfolio' && 'Track your active positions and earned yield'}
            {activeTab === 'withdraw' && 'Withdraw from your active protocol positions'}
          </p>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '2px', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border)', borderRadius: '12px', padding: '3px', marginBottom: '28px' }}>
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                flex: 1, padding: '9px 16px', borderRadius: '9px', border: 'none',
                background: activeTab === tab.id ? 'var(--bg-card)' : 'transparent',
                color: activeTab === tab.id ? 'var(--text)' : 'var(--text-muted)',
                fontSize: '14px', fontWeight: activeTab === tab.id ? 600 : 400,
                cursor: 'pointer', transition: 'all 0.15s',
                boxShadow: activeTab === tab.id ? '0 1px 4px rgba(0,0,0,0.4)' : 'none',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              }}
            >
              <span style={{ fontSize: '13px' }}>{TAB_ICONS[tab.id]}</span>
              {tab.label}
              {tab.count != null && (
                <span style={{ background: 'rgba(0,255,135,0.15)', color: 'var(--green)', fontSize: '11px', fontWeight: 700, padding: '1px 7px', borderRadius: '100px' }}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ALLOCATE TAB */}
        {activeTab === 'allocate' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Form card */}
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '20px', overflow: 'hidden' }}>
              <div style={{ padding: '24px 28px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(0,255,135,0.1)', border: '1px solid rgba(0,255,135,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>⚡</div>
                <div>
                  <h2 style={{ fontSize: '16px', fontWeight: 700 }}>Configure your allocation</h2>
                  <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Set your amount, risk level, and goal</p>
                </div>
              </div>
              <div style={{ padding: '28px' }}>
                <InvestmentForm onSubmit={handleSubmit} isLoading={mutation.isPending} />
              </div>
            </div>

            {/* Error */}
            {mutation.isError && (
              <div style={{ background: 'rgba(255,68,68,0.06)', border: '1px solid rgba(255,68,68,0.2)', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <span style={{ fontSize: '18px' }}>⚠️</span>
                <p style={{ color: 'var(--red)', fontSize: '14px' }}>
                  {mutation.error instanceof Error ? mutation.error.message : 'An error occurred. Please try again.'}
                </p>
              </div>
            )}

            {/* Results */}
            {mutation.data && (
              <>
                {suggestedPlan && (
                  <div style={{ background: 'rgba(0,255,135,0.06)', border: '1px solid rgba(0,255,135,0.2)', borderRadius: '12px', padding: '12px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ color: 'var(--green)', fontSize: '14px' }}>✓</span>
                      <p style={{ fontSize: '13px', color: 'var(--green)', fontWeight: 600 }}>Showing AI-suggested allocation</p>
                    </div>
                    <button onClick={() => setSuggestedPlan(null)} style={{ fontSize: '12px', color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 8px', borderRadius: '6px' }}>
                      ← Original plan
                    </button>
                  </div>
                )}
                <AllocationPlanCard
                  plan={suggestedPlan ?? mutation.data.plan}
                  explanation={suggestedPlan ? null : mutation.data.explanation}
                  onApplySuggestion={(newPlan) => setSuggestedPlan(newPlan)}
                />
                {supportedChainId && (
                  <TransactionExecutor
                    plan={suggestedPlan ?? mutation.data.plan}
                    chainId={supportedChainId}
                  />
                )}
              </>
            )}
          </div>
        )}

        {/* PORTFOLIO TAB */}
        {activeTab === 'portfolio' && (
          <div>
            {!address ? (
              <EmptyState icon="🔌" title="Connect your wallet" desc="Connect to see your active positions across Aave, Uniswap V3, and Moonwell." />
            ) : portfolio.loading ? (
              <SkeletonCard />
            ) : portfolio.positions.length === 0 ? (
              <EmptyState icon="📊" title="No active positions yet" desc="Execute an allocation plan to start tracking your portfolio here." action={{ label: 'Go to Allocate', onClick: () => setActiveTab('allocate') }} />
            ) : (
              <PortfolioDashboard onRebalance={() => setActiveTab('allocate')} />
            )}
          </div>
        )}

        {/* WITHDRAW TAB */}
        {activeTab === 'withdraw' && (
          <div>
            {!address ? (
              <EmptyState icon="🔌" title="Connect your wallet" desc="Connect to withdraw from your active positions." />
            ) : portfolio.positions.length === 0 ? (
              <EmptyState icon="💸" title="Nothing to withdraw" desc="You don't have any active positions yet." action={{ label: 'Go to Allocate', onClick: () => setActiveTab('allocate') }} />
            ) : supportedChainId ? (
              <WithdrawPanel
                positions={portfolio.positions}
                chainId={supportedChainId}
                onSuccess={() => portfolio.refresh()}
              />
            ) : (
              <EmptyState icon="⛓" title="Unsupported network" desc="Switch to Base mainnet to withdraw." />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState({ icon, title, desc, action }: { icon: string; title: string; desc: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '20px', padding: '64px 32px', textAlign: 'center' }}>
      <div style={{ width: '64px', height: '64px', borderRadius: '16px', background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px', margin: '0 auto 20px' }}>{icon}</div>
      <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8px' }}>{title}</h3>
      <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: action ? '24px' : 0, maxWidth: '320px', margin: action ? '0 auto 24px' : '0 auto', lineHeight: 1.6 }}>{desc}</p>
      {action && (
        <button onClick={action.onClick} className="btn-green" style={{ padding: '10px 24px', fontSize: '14px', borderRadius: '10px', marginTop: '24px' }}>
          {action.label}
        </button>
      )}
    </div>
  );
}

function SkeletonCard() {
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '20px', padding: '32px' }}>
      {[1, 2, 3].map(i => (
        <div key={i} style={{ height: '16px', background: 'rgba(255,255,255,0.04)', borderRadius: '8px', marginBottom: '12px', width: i === 1 ? '60%' : i === 2 ? '80%' : '40%', animation: 'pulse-green 2s infinite' }} />
      ))}
    </div>
  );
}
