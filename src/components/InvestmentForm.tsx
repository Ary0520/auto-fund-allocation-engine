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
  { value: 'low', label: 'Conservative', emoji: '🛡', desc: 'Stable yield, minimal risk', color: '#4ade80' },
  { value: 'medium', label: 'Balanced', emoji: '⚖️', desc: 'Optimized risk/reward', color: '#fbbf24' },
  { value: 'high', label: 'Aggressive', emoji: '🚀', desc: 'Max yield, higher risk', color: '#f87171' },
] as const;

const GOALS = [
  { value: '', label: 'No preference', desc: 'Let the engine decide' },
  { value: 'passive_income', label: 'Passive Income', desc: 'Prioritize stable lending yield' },
  { value: 'growth', label: 'Growth', desc: 'Maximize total return' },
  { value: 'balanced', label: 'Balanced', desc: 'Equal weight across strategies' },
];

export function InvestmentForm({ onSubmit, isLoading = false }: InvestmentFormProps) {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const isSupported = isSupportedChain(chainId);

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<InvestmentFormValues>({
    resolver: zodResolver(InvestmentFormSchema),
    defaultValues: { goal: undefined },
  });

  const selectedRisk = watch('riskLevel');
  const selectedGoal = watch('goal');
  const canSubmit = isConnected && isSupported && !isLoading;

  return (
    <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Amount */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '10px' }}>
          <label style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Amount</label>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>USDC · Min $2</span>
        </div>
        <div style={{ position: 'relative' }}>
          <span style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '16px', fontWeight: 700, pointerEvents: 'none' }}>$</span>
          <input
            type="number" step="any" placeholder="0.00"
            {...register('amount', { valueAsNumber: true })}
            onWheel={e => (e.target as HTMLInputElement).blur()}
            className="input"
            style={{ paddingLeft: '32px', paddingRight: '16px', paddingTop: '14px', paddingBottom: '14px', fontSize: '18px', fontWeight: 600, borderColor: errors.amount ? 'var(--red)' : undefined }}
          />
        </div>
        {errors.amount && <p role="alert" style={{ color: 'var(--red)', fontSize: '12px', marginTop: '6px' }}>⚠ {errors.amount.message}</p>}
      </div>

      {/* Risk Level */}
      <div>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Risk Level</label>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
          {RISK_LEVELS.map(level => {
            const sel = selectedRisk === level.value;
            return (
              <label key={level.value} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', padding: '16px 12px', borderRadius: '12px', cursor: 'pointer', border: `1px solid ${sel ? level.color + '60' : 'var(--border)'}`, background: sel ? level.color + '0d' : 'rgba(255,255,255,0.02)', transition: 'all 0.15s', position: 'relative' }}>
                <input type="radio" value={level.value} {...register('riskLevel')} style={{ display: 'none' }} />
                {sel && <span style={{ position: 'absolute', top: '8px', right: '8px', width: '6px', height: '6px', borderRadius: '50%', background: level.color }} />}
                <span style={{ fontSize: '20px' }}>{level.emoji}</span>
                <span style={{ fontSize: '13px', fontWeight: 700, color: sel ? level.color : 'var(--text)' }}>{level.label}</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.4 }}>{level.desc}</span>
              </label>
            );
          })}
        </div>
        {errors.riskLevel && <p role="alert" style={{ color: 'var(--red)', fontSize: '12px', marginTop: '6px' }}>⚠ {errors.riskLevel.message}</p>}
      </div>

      {/* Goal */}
      <div>
        <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-dim)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
          Goal <span style={{ color: 'var(--text-muted)', fontWeight: 400, textTransform: 'none', letterSpacing: 0, fontSize: '12px' }}>— optional</span>
        </label>
        <input type="hidden" {...register('goal')} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
          {GOALS.map(g => {
            const sel = (selectedGoal ?? '') === g.value;
            return (
              <button
                key={g.value}
                type="button"
                onClick={() => setValue('goal', g.value as never, { shouldValidate: true })}
                style={{ display: 'flex', flexDirection: 'column', gap: '2px', padding: '12px 14px', borderRadius: '10px', cursor: 'pointer', border: `1px solid ${sel ? 'var(--green)' : 'var(--border)'}`, background: sel ? 'rgba(0,255,135,0.06)' : 'rgba(255,255,255,0.02)', transition: 'all 0.15s', textAlign: 'left' }}
              >
                <span style={{ fontSize: '13px', fontWeight: 600, color: sel ? 'var(--green)' : 'var(--text)' }}>{g.label}</span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{g.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Submit */}
      <button
        type="submit" disabled={!canSubmit}
        style={{ padding: '16px', borderRadius: '12px', fontSize: '15px', fontWeight: 700, border: 'none', background: canSubmit ? 'var(--green)' : 'rgba(255,255,255,0.06)', color: canSubmit ? '#000' : 'var(--text-muted)', cursor: canSubmit ? 'pointer' : 'not-allowed', transition: 'all 0.15s', boxShadow: canSubmit ? '0 0 32px rgba(0,255,135,0.2)' : 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
      >
        {isLoading ? 'Computing allocation...' : !isConnected ? 'Connect wallet to continue' : !isSupported ? 'Switch to Base mainnet' : 'Get Allocation Plan →'}
      </button>
    </form>
  );
}
