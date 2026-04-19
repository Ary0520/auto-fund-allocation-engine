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
import type { AllocateResponse } from '@/types';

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

export default function AppPage() {
  const { address, chainId } = useAccount();
  const [lastFormValues, setLastFormValues] = useState<InvestmentFormValues | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('allocate');
  const [suggestedPlan, setSuggestedPlan] = useState<import('@/types').AllocationPlan | null>(null);
  const portfolio = usePortfolio();

  const mutation = useMutation({
    mutationFn: fetchAllocation,
    onError: (error) => console.error('[Allocate] API error:', error),
    onSuccess: () => setActiveTab('allocate'),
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
      <nav className="nav" style={{ padding: '0 24px', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '8px', textDecoration: 'none', color: 'inherit' }}>
          <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: '14px', fontWeight: 900, color: '#000' }}>A</span>
          </div>
          <span style={{ fontWeight: 700, fontSize: '16px', letterSpacing: '-0.3px' }}>Allocate</span>
        </Link>
        <WalletButton />
      </nav>

      <div style={{ maxWidth: '860px', margin: '0 auto', padding: '88px 24px 60px' }}>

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

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '4px', background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '4px', marginBottom: '32px' }}>
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                flex: 1, padding: '10px 16px', borderRadius: '9px', border: 'none',
                background: activeTab === tab.id ? 'var(--bg-card-hover)' : 'transparent',
                color: activeTab === tab.id ? 'var(--text)' : 'var(--text-muted)',
                fontSize: '14px', fontWeight: activeTab === tab.id ? 600 : 400,
                cursor: 'pointer', transition: 'all 0.15s',
                boxShadow: activeTab === tab.id ? '0 1px 3px rgba(0,0,0,0.3)' : 'none',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              }}
            >
              {tab.label}
              {tab.count != null && (
                <span style={{
                  background: 'rgba(0,255,135,0.15)', color: 'var(--green)',
                  fontSize: '11px', fontWeight: 700, padding: '1px 6px', borderRadius: '100px',
                }}>
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ALLOCATE TAB */}
        {activeTab === 'allocate' && (
          <div>
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '28px', marginBottom: '24px' }}>
              <h2 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Get your allocation plan</h2>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '24px' }}>
                Enter your parameters and our AI engine will compute the optimal USDC allocation across protocols.
              </p>
              <InvestmentForm onSubmit={handleSubmit} isLoading={mutation.isPending} />
            </div>

            {mutation.isError && (
              <div style={{ background: 'rgba(255,68,68,0.08)', border: '1px solid rgba(255,68,68,0.2)', borderRadius: '12px', padding: '16px', marginBottom: '24px' }}>
                <p style={{ color: 'var(--red)', fontSize: '14px' }}>
                  {mutation.error instanceof Error ? mutation.error.message : 'An error occurred. Please try again.'}
                </p>
              </div>
            )}

            {mutation.data && (
              <>
                <AllocationPlanCard
                  plan={mutation.data.plan}
                  explanation={mutation.data.explanation}
                  onApplySuggestion={(newPlan) => {
                    // Replace the current plan with the suggested one
                    mutation.reset();
                    // Directly set the suggested plan by mutating the cache
                    // We use a workaround: store in state and render it
                    setSuggestedPlan(newPlan);
                  }}
                />
                {supportedChainId && (
                  <TransactionExecutor
                    plan={mutation.data.plan}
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
              <LoadingCard />
            ) : portfolio.positions.length === 0 ? (
              <EmptyState icon="📊" title="No active positions" desc="Execute an allocation plan to start tracking your portfolio here." action={{ label: 'Allocate now', onClick: () => setActiveTab('allocate') }} />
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
              <EmptyState icon="💸" title="Nothing to withdraw" desc="You don't have any active positions yet." action={{ label: 'Allocate now', onClick: () => setActiveTab('allocate') }} />
            ) : supportedChainId ? (
              <WithdrawPanel
                positions={portfolio.positions}
                chainId={supportedChainId}
                onSuccess={() => portfolio.refresh()}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

function EmptyState({ icon, title, desc, action }: { icon: string; title: string; desc: string; action?: { label: string; onClick: () => void } }) {
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '60px 32px', textAlign: 'center' }}>
      <div style={{ fontSize: '40px', marginBottom: '16px' }}>{icon}</div>
      <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '8px' }}>{title}</h3>
      <p style={{ fontSize: '14px', color: 'var(--text-muted)', marginBottom: action ? '24px' : 0 }}>{desc}</p>
      {action && (
        <button onClick={action.onClick} className="btn-green" style={{ padding: '10px 24px', fontSize: '14px', borderRadius: '10px' }}>
          {action.label}
        </button>
      )}
    </div>
  );
}

function LoadingCard() {
  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '40px', textAlign: 'center' }}>
      <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Loading your portfolio...</p>
    </div>
  );
}
