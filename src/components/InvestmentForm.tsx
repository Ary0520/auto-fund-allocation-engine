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

const RISK_LEVELS = [
  { value: 'low', label: 'Low', desc: 'Stable yield, minimal risk' },
  { value: 'medium', label: 'Medium', desc: 'Balanced risk/reward' },
  { value: 'high', label: 'High', desc: 'Max yield, higher risk' },
] as const;

const GOALS = [
  { value: '', label: 'No preference' },
  { value: 'passive_income', label: 'Passive Income' },
  { value: 'growth', label: 'Growth' },
  { value: 'balanced', label: 'Balanced' },
];

export function InvestmentForm({ onSubmit, isLoading = false }: InvestmentFormProps) {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const isSupported = isSupportedChain(chainId);

  const { register, handleSubmit, watch, formState: { errors } } = useForm<InvestmentFormValues>({
    resolver: zodResolver(InvestmentFormSchema),
  });

  const selectedRisk = watch('riskLevel');
  const canSubmit = isConnected && isSupported && !isLoading;

  return (
    <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* Amount */}
      <div>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
          Investment Amount (USDC)
        </label>
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '15px', fontWeight: 600 }}>$</span>
          <input
            type="number"
            step="any"
            placeholder="1,000"
            {...register('amount', { valueAsNumber: true })}
            className="input"
            style={{ paddingLeft: '28px', paddingRight: '16px', paddingTop: '13px', paddingBottom: '13px', borderColor: errors.amount ? 'var(--red)' : undefined }}
          />
        </div>
        {errors.amount && (
          <p role="alert" style={{ color: 'var(--red)', fontSize: '12px', marginTop: '6px' }}>{errors.amount.message}</p>
        )}
      </div>

      {/* Risk Level */}
      <div>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
          Risk Level
        </label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
          {RISK_LEVELS.map(level => (
            <label
              key={level.value}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                padding: '14px 12px', borderRadius: '10px', cursor: 'pointer',
                border: `1px solid ${selectedRisk === level.value ? 'var(--green)' : 'var(--border)'}`,
                background: selectedRisk === level.value ? 'rgba(0,255,135,0.06)' : 'transparent',
                transition: 'all 0.15s',
              }}
            >
              <input type="radio" value={level.value} {...register('riskLevel')} style={{ display: 'none' }} />
              <span style={{ fontSize: '14px', fontWeight: 700, color: selectedRisk === level.value ? 'var(--green)' : 'var(--text)', marginBottom: '3px' }}>{level.label}</span>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center' }}>{level.desc}</span>
            </label>
          ))}
        </div>
        {errors.riskLevel && (
          <p role="alert" style={{ color: 'var(--red)', fontSize: '12px', marginTop: '6px' }}>{errors.riskLevel.message}</p>
        )}
      </div>

      {/* Goal */}
      <div>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
          Investment Goal <span style={{ color: 'var(--text-muted)', fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional)</span>
        </label>
        <select
          {...register('goal')}
          className="input"
          style={{ padding: '13px 16px', appearance: 'none', cursor: 'pointer' }}
        >
          {GOALS.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={!canSubmit}
        className={canSubmit ? 'btn-green' : ''}
        style={{
          padding: '15px',
          borderRadius: '10px',
          fontSize: '15px',
          fontWeight: 700,
          border: 'none',
          background: canSubmit ? 'var(--green)' : '#1a1a1a',
          color: canSubmit ? '#000' : 'var(--text-muted)',
          cursor: canSubmit ? 'pointer' : 'not-allowed',
          transition: 'all 0.15s',
          boxShadow: canSubmit ? '0 0 30px rgba(0,255,135,0.2)' : 'none',
        }}
      >
        {isLoading
          ? '⏳ Computing allocation...'
          : !isConnected
          ? 'Connect wallet to continue'
          : !isSupported
          ? 'Switch to a supported network'
          : 'Get Allocation Plan →'}
      </button>
    </form>
  );
}
