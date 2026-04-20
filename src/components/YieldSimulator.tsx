'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';

interface SimResult {
  blendedApy: number;
  monthlyReturn: number;
  yearlyReturn: number;
  protocols: { name: string; percentage: number; apy: number }[];
}

// Debounce hook
function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

function AnimatedNumber({ value, prefix = '', suffix = '', decimals = 2 }: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
}) {
  const [displayed, setDisplayed] = useState<number>(value);
  const rafRef = useRef<number>(0);
  const startRef = useRef<number>(displayed);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    startRef.current = displayed;
    startTimeRef.current = 0;
    const duration = 600;

    const animate = (now: number) => {
      if (!startTimeRef.current) startTimeRef.current = now;
      const elapsed = now - startTimeRef.current;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayed(startRef.current + (value - startRef.current) * eased);
      if (progress < 1) rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const fmt = displayed < 0.01 && displayed > 0
    ? displayed.toFixed(4)
    : displayed.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

  return <span>{prefix}{fmt}{suffix}</span>;
}

export function YieldSimulator() {
  const [amount, setAmount] = useState(1000);
  const [result, setResult] = useState<SimResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const debouncedAmount = useDebounce(amount, 400);

  useEffect(() => {
    if (debouncedAmount < 2 || debouncedAmount > 10_000_000) return;

    setLoading(true);
    setError(false);

    // Call the real /api/allocate with high risk + growth goal
    // This uses the exact same engine, fetchers, and normalizer as the actual product
    fetch('/api/allocate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: debouncedAmount,
        riskLevel: 'high',
        goal: 'growth',
        walletAddress: '0x0000000000000000000000000000000000000001',
        chainId: 8453,
      }),
    })
      .then(r => r.json())
      .then(data => {
        if (data.plan) {
          setResult({
            blendedApy: data.plan.blendedApy,
            monthlyReturn: data.plan.projectedMonthlyReturnUsd,
            yearlyReturn: data.plan.projectedYearlyReturnUsd,
            protocols: data.plan.lineItems.map((item: { protocolName: string; percentage: number; apy: number }) => ({
              name: item.protocolName,
              percentage: item.percentage,
              apy: item.apy,
            })),
          });
        }
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, [debouncedAmount]);

  const QUICK_AMOUNTS = [500, 1000, 5000, 10000];

  return (
    <section style={{ padding: '0 clamp(16px, 4vw, 40px) 120px' }}>
      <div style={{ maxWidth: '860px', margin: '0 auto' }}>

        {/* Section label */}
        <div style={{ textAlign: 'center', marginBottom: '48px' }}>
          <p style={{ fontSize: '13px', color: 'var(--green)', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '12px' }}>
            See your numbers
          </p>
          <h2 style={{ fontSize: 'clamp(28px, 4vw, 48px)', fontWeight: 800, letterSpacing: '-1px', marginBottom: '12px' }}>
            What would your USDC earn?
          </h2>
          <p style={{ color: 'var(--text-dim)', fontSize: '16px', maxWidth: '480px', margin: '0 auto' }}>
            Enter any amount. We run the actual allocation engine — live on-chain data, no estimates.
          </p>
        </div>

        <div className="glow-border">
          <div style={{
            background: 'var(--bg-card)',
            borderRadius: '24px',
            overflow: 'hidden',
          }}>

          {/* Input section */}
          <div style={{ padding: '32px 36px', borderBottom: '1px solid var(--border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '200px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '10px' }}>
                  Amount (USDC)
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', fontSize: '20px', fontWeight: 700, pointerEvents: 'none' }}>$</span>
                  <input
                    type="number"
                    value={amount}
                    onChange={e => setAmount(Math.max(2, parseFloat(e.target.value) || 0))}
                    onWheel={e => (e.target as HTMLInputElement).blur()}
                    min={2}
                    max={10000000}
                    className="input"
                    style={{ paddingLeft: '36px', paddingTop: '14px', paddingBottom: '14px', fontSize: '22px', fontWeight: 800, letterSpacing: '-0.5px' }}
                  />
                </div>
              </div>

              {/* Quick select */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', paddingTop: '22px' }}>
                {QUICK_AMOUNTS.map(a => (
                  <button
                    key={a}
                    onClick={() => setAmount(a)}
                    style={{
                      padding: '8px 14px', borderRadius: '8px', border: `1px solid ${amount === a ? 'var(--green)' : 'var(--border)'}`,
                      background: amount === a ? 'rgba(0,255,135,0.08)' : 'transparent',
                      color: amount === a ? 'var(--green)' : 'var(--text-muted)',
                      fontSize: '13px', fontWeight: 600, cursor: 'pointer', transition: 'all 0.15s',
                    }}
                  >
                    ${a.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Results section */}
          <div style={{ padding: '32px 36px' }}>
            {error ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>
                Could not fetch live rates. Please try again.
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '24px', marginBottom: '28px' }}>

                {/* Monthly */}
                <div>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>
                    Per month*
                  </p>
                  <p style={{ fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: 900, color: 'var(--green)', letterSpacing: '-1.5px', lineHeight: 1 }}>
                    {loading || !result ? (
                      <span style={{ color: 'var(--border)' }}>—</span>
                    ) : (
                      <AnimatedNumber value={result.monthlyReturn} prefix="$" decimals={result.monthlyReturn < 0.01 ? 4 : 2} />
                    )}
                  </p>
                </div>

                {/* Yearly */}
                <div>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>
                    Per year*
                  </p>
                  <p style={{ fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: 900, letterSpacing: '-1.5px', lineHeight: 1 }}>
                    {loading || !result ? (
                      <span style={{ color: 'var(--border)' }}>—</span>
                    ) : (
                      <AnimatedNumber value={result.yearlyReturn} prefix="$" decimals={result.yearlyReturn < 0.01 ? 4 : 2} />
                    )}
                  </p>
                </div>

                {/* APY */}
                <div>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px' }}>
                    Blended APY*
                  </p>
                  <p style={{ fontSize: 'clamp(28px, 4vw, 40px)', fontWeight: 900, letterSpacing: '-1.5px', lineHeight: 1 }}>
                    {loading || !result ? (
                      <span style={{ color: 'var(--border)' }}>—</span>
                    ) : (
                      <AnimatedNumber value={result.blendedApy * 100} suffix="%" decimals={2} />
                    )}
                  </p>
                </div>
              </div>
            )}

            {/* Protocol breakdown */}
            {result && !loading && result.protocols.length > 0 && (
              <div style={{ marginBottom: '24px' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px' }}>
                  Allocation breakdown
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {result.protocols.map((p, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <span style={{ fontSize: '13px', color: 'var(--text-dim)', minWidth: '160px' }}>{p.name}</span>
                      <div style={{ flex: 1, height: '4px', background: 'rgba(255,255,255,0.06)', borderRadius: '2px', overflow: 'hidden' }}>
                        <div style={{
                          height: '100%',
                          width: `${p.percentage}%`,
                          background: 'var(--green)',
                          borderRadius: '2px',
                          transition: 'width 0.5s ease',
                        }} />
                      </div>
                      <span style={{ fontSize: '13px', fontWeight: 700, minWidth: '36px', textAlign: 'right' }}>{p.percentage}%</span>
                      <span style={{ fontSize: '13px', color: 'var(--green)', minWidth: '52px', textAlign: 'right' }}>
                        {(p.apy * 100).toFixed(2)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* CTA + disclaimer */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', maxWidth: '420px', lineHeight: 1.5 }}>
                * Best-case portfolio scenario using live on-chain APYs. Rates are variable and change with market conditions. Not financial advice.
              </p>
              <Link href="/app" style={{
                background: 'var(--green)', color: '#000', padding: '12px 24px',
                borderRadius: '10px', textDecoration: 'none', fontWeight: 700, fontSize: '14px',
                boxShadow: '0 0 32px rgba(0,255,135,0.2)', flexShrink: 0,
                transition: 'opacity 0.15s',
              }}>
                Start earning now
              </Link>
            </div>
          </div>
          </div>{/* end inner overflow div */}
        </div>{/* end glow-border */}
      </div>
    </section>
  );
}
