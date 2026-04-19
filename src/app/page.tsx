'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useAccount } from 'wagmi';
import { WalletButton } from '@/components/WalletButton';
import { InvestmentForm } from '@/components/InvestmentForm';
import { AllocationPlanCard } from '@/components/AllocationPlanCard';
import { TransactionExecutor } from '@/components/TransactionExecutor';
import { PortfolioDashboard } from '@/components/PortfolioDashboard';
import { SocialProof } from '@/components/SocialProof';
import { RebalanceAlert } from '@/components/RebalanceAlert';
import { WithdrawPanel } from '@/components/WithdrawPanel';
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

export default function HomePage() {
  const { address, chainId } = useAccount();
  const [lastFormValues, setLastFormValues] = useState<InvestmentFormValues | null>(null);
  const portfolio = usePortfolio();

  const mutation = useMutation({
    mutationFn: fetchAllocation,
    onError: (error) => {
      console.error('[AllocationEngine] API error:', error);
    },
  });

  function handleSubmit(values: InvestmentFormValues) {
    if (!address || !chainId) return;
    setLastFormValues(values);
    mutation.mutate({ ...values, walletAddress: address, chainId });
  }

  const supportedChainId =
    chainId === 8453 || chainId === 84532 || chainId === 1
      ? (chainId as 8453 | 84532 | 1)
      : undefined;

  return (
    <main style={{ maxWidth: '900px', margin: '0 auto', padding: '40px 20px' }}>
      <div
        style={{
          marginBottom: '32px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 700, marginBottom: '8px' }}>
            DeFi Auto Allocation Engine
          </h1>
          <p style={{ color: '#888', fontSize: '15px' }}>
            AI-powered capital allocation across Aave, Uniswap V3, and yield vaults
          </p>
        </div>
        <WalletButton />
      </div>

      <SocialProof />

      {address && lastFormValues && chainId && (
        <RebalanceAlert
          walletAddress={address}
          chainId={chainId}
          riskLevel={lastFormValues.riskLevel}
          goal={lastFormValues.goal}
          amount={lastFormValues.amount}
          onRebalanceReady={(newPlan) => {
            // Show the new plan directly without re-fetching
            mutation.reset();
            // Scroll to plan area
            setTimeout(() => window.scrollTo({ top: 400, behavior: 'smooth' }), 100);
          }}
        />
      )}

      {address && (
        <PortfolioDashboard
          onRebalance={() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })}
        />
      )}

      {address && portfolio.positions.length > 0 && chainId && (
        <WithdrawPanel
          positions={portfolio.positions}
          chainId={chainId as 8453 | 84532 | 1}
          onSuccess={() => portfolio.refresh()}
        />
      )}

      <div style={{ background: '#1a1a1a', borderRadius: '12px', padding: '24px' }}>
        <InvestmentForm onSubmit={handleSubmit} isLoading={mutation.isPending} />
      </div>

      {mutation.isError && (
        <div
          style={{
            marginTop: '16px',
            background: '#2a0000',
            border: '1px solid #660000',
            borderRadius: '8px',
            padding: '16px',
          }}
        >
          <p style={{ color: '#ff6b6b', fontSize: '14px' }}>
            {mutation.error instanceof Error
              ? mutation.error.message
              : 'An error occurred. Please try again.'}
          </p>
        </div>
      )}

      {mutation.data && (
        <>
          <AllocationPlanCard
            plan={mutation.data.plan}
            explanation={mutation.data.explanation}
          />
      {supportedChainId && (
            <TransactionExecutor
              plan={mutation.data.plan}
              chainId={supportedChainId}
            />
          )}
        </>
      )}
    </main>
  );
}
