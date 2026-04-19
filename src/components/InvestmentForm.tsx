'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAccount, useChainId } from 'wagmi';
import { InvestmentFormSchema, type InvestmentFormValues } from '@/lib/validation';
import { isSupportedChain } from '@/lib/chain';

interface InvestmentFormProps {
  onSubmit: (values: InvestmentFormValues) => void;
  isLoading?: boolean;
}

export function InvestmentForm({ onSubmit, isLoading = false }: InvestmentFormProps) {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const isSupported = isSupportedChain(chainId);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<InvestmentFormValues>({
    resolver: zodResolver(InvestmentFormSchema),
  });

  const canSubmit = isConnected && isSupported && !isLoading;

  return (
    <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div>
        <label htmlFor="amount" style={{ display: 'block', marginBottom: '4px', fontSize: '14px' }}>
          Investment Amount (USDC)
        </label>
        <input
          id="amount"
          type="number"
          step="any"
          placeholder="e.g. 1000"
          {...register('amount', { valueAsNumber: true })}
          style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: '8px',
            border: errors.amount ? '1px solid #ff6b6b' : '1px solid #333',
            background: '#1a1a1a',
            color: '#f0f0f0',
            fontSize: '16px',
          }}
        />
        {errors.amount && (
          <p role="alert" style={{ color: '#ff6b6b', fontSize: '13px', marginTop: '4px' }}>
            {errors.amount.message}
          </p>
        )}
      </div>

      <div>
        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px' }}>Risk Level</label>
        <div style={{ display: 'flex', gap: '8px' }}>
          {(['low', 'medium', 'high'] as const).map(level => (
            <label
              key={level}
              style={{
                flex: 1,
                textAlign: 'center',
                padding: '10px',
                borderRadius: '8px',
                border: '1px solid #333',
                cursor: 'pointer',
                fontSize: '14px',
                textTransform: 'capitalize',
              }}
            >
              <input type="radio" value={level} {...register('riskLevel')} style={{ display: 'none' }} />
              {level}
            </label>
          ))}
        </div>
        {errors.riskLevel && (
          <p role="alert" style={{ color: '#ff6b6b', fontSize: '13px', marginTop: '4px' }}>
            {errors.riskLevel.message}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="goal" style={{ display: 'block', marginBottom: '4px', fontSize: '14px' }}>
          Investment Goal (optional)
        </label>
        <select
          id="goal"
          {...register('goal')}
          style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: '8px',
            border: '1px solid #333',
            background: '#1a1a1a',
            color: '#f0f0f0',
            fontSize: '16px',
          }}
        >
          <option value="">No preference</option>
          <option value="passive_income">Passive Income</option>
          <option value="growth">Growth</option>
          <option value="balanced">Balanced</option>
        </select>
      </div>

      <button
        type="submit"
        disabled={!canSubmit}
        style={{
          padding: '12px',
          borderRadius: '8px',
          border: 'none',
          background: canSubmit ? '#0052ff' : '#333',
          color: canSubmit ? 'white' : '#666',
          fontSize: '16px',
          cursor: canSubmit ? 'pointer' : 'not-allowed',
          fontWeight: 600,
        }}
      >
        {isLoading
          ? 'Computing...'
          : !isConnected
          ? 'Connect Wallet to Continue'
          : !isSupported
          ? 'Switch to Supported Network'
          : 'Get Allocation Plan'}
      </button>
    </form>
  );
}
