'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { YieldSimulator } from '@/components/YieldSimulator';

// Fetch live APYs to show on landing page — real numbers, not fake
function useLiveApys() {
  const [data, setData] = useState<{ aave: number | null; uniswap: number | null; vault: number | null; blended: number | null }>({
    aave: null, uniswap: null, vault: null, blended: null,
  });

  useEffect(() => {
    // Hit allocate with a dummy request to get live APYs for display
    fetch('/api/allocate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 1000, riskLevel: 'medium', walletAddress: '0x0000000000000000000000000000000000000001', chainId: 8453 }),
    })
      .then(r => r.json())
      .then(d => {
        if (d.plan?.lineItems) {
          const aave = d.plan.lineItems.find((i: { protocol: string; apy: number }) => i.protocol === 'aave')?.apy ?? null;
          const uniswap = d.plan.lineItems.find((i: { protocol: string; apy: number }) => i.protocol === 'uniswap')?.apy ?? null;
          const vault = d.plan.lineItems.find((i: { protocol: string; apy: number }) => i.protocol === 'vault')?.apy ?? null;
          setData({ aave, uniswap, vault, blended: d.plan.blendedApy ?? null });
        }
      })
      .catch(() => {});
  }, []);

  return data;
}

const OBJECTIONS = [
  { q: 'Is my money safe?', a: 'Your funds go directly to audited protocols — Aave ($10B+ TVL), Uniswap V3, and Moonwell. We never hold or touch your assets. You can withdraw anytime.' },
  { q: 'Do I need to know DeFi?', a: 'No. You pick an amount and a risk level. We handle the rest — finding the best yield, splitting your capital, and executing the transactions.' },
  { q: 'What are the fees?', a: 'Zero platform fees. You only pay standard on-chain gas fees (cents on Base) and the protocols\' own rates, which are already factored into the APY shown.' },
  { q: 'Can I withdraw anytime?', a: 'Yes. Your positions are in standard DeFi protocols. Withdraw from the Portfolio tab at any time — no lock-ups, no penalties.' },
];

const TRUST_SIGNALS = [
  { label: 'Aave V3 TVL', value: '$10B+', sub: 'Battle-tested since 2020' },
  { label: 'Uniswap V3 Volume', value: '$1T+', sub: 'Largest DEX on Base' },
  { label: 'Moonwell TVL', value: '$166M+', sub: 'Morpho-backed, audited' },
  { label: 'Base Network', value: '< $0.01', sub: 'Gas cost per transaction' },
];

export default function LandingPage() {
  const apys = useLiveApys();
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const blendedDisplay = apys.blended ? `${(apys.blended * 100).toFixed(1)}%` : '6–10%';

  return (
    <div style={{ background: 'var(--bg)', minHeight: '100vh', overflowX: 'hidden' }}>

      {/* NAV */}
      <nav className="nav" style={{ padding: '0 clamp(16px, 4vw, 40px)', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: '14px', fontWeight: 900, color: '#000' }}>A</span>
          </div>
          <span style={{ fontWeight: 700, fontSize: '16px', letterSpacing: '-0.3px' }}>Allocate</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <a href="#faq" className="btn-ghost" style={{ padding: '8px 16px', fontSize: '14px', textDecoration: 'none' }}>FAQ</a>
          <Link href="/app" className="btn-green" style={{ padding: '10px 20px', fontSize: '14px', display: 'inline-block', textDecoration: 'none' }}>
            Start earning →
          </Link>
        </div>
      </nav>

      {/* HERO */}
      <section style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '120px clamp(16px, 4vw, 40px) 80px', textAlign: 'center', position: 'relative' }}>
        <div style={{ position: 'absolute', top: '30%', left: '50%', transform: 'translate(-50%, -50%)', width: '700px', height: '700px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,255,135,0.05) 0%, transparent 70%)', pointerEvents: 'none' }} />

        {/* Live APY badge */}
        <div className="fade-up" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(0,255,135,0.08)', border: '1px solid rgba(0,255,135,0.2)', borderRadius: '100px', padding: '6px 16px', marginBottom: '32px', fontSize: '13px', color: 'var(--green)' }}>
          <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--green)', display: 'inline-block' }} />
          {apys.blended ? `Live blended APY: ${blendedDisplay}` : 'Live on Base Mainnet'}
        </div>

        {/* Headline — outcome first */}
        <h1 className="fade-up-delay-1" style={{ fontSize: 'clamp(36px, 6.5vw, 76px)', fontWeight: 900, lineHeight: 1.05, letterSpacing: '-2px', maxWidth: '920px', marginBottom: '24px' }}>
          Stop leaving money<br />
          <span className="gradient-text">on the table.</span>
        </h1>

        {/* Subheadline — plain English, outcome-focused */}
        <p className="fade-up-delay-2" style={{ fontSize: 'clamp(16px, 2vw, 20px)', color: 'var(--text-dim)', maxWidth: '580px', lineHeight: 1.65, marginBottom: '16px' }}>
          Your USDC is earning 0% sitting in your wallet. Allocate puts it to work across the best DeFi protocols — automatically, safely, and in under 60 seconds.
        </p>

        <p className="fade-up-delay-2" style={{ fontSize: '15px', color: 'var(--text-muted)', marginBottom: '40px' }}>
          No DeFi knowledge required. Non-custodial. Withdraw anytime.
        </p>

        {/* CTA */}
        <div className="fade-up-delay-3" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '72px' }}>
          <Link href="/app" className="btn-green" style={{ padding: '18px 36px', fontSize: '17px', borderRadius: '12px', textDecoration: 'none', display: 'inline-block', boxShadow: '0 0 50px rgba(0,255,135,0.25)' }}>
            Start earning now →
          </Link>
          <a href="#how-it-works" className="btn-ghost" style={{ padding: '18px 36px', fontSize: '17px', borderRadius: '12px', textDecoration: 'none', display: 'inline-block' }}>
            How it works
          </a>
        </div>

        {/* Live APY preview */}
        <LiveApyPreview apys={apys} />
      </section>

      {/* TRUST SIGNALS */}
      <section style={{ borderTop: '1px solid var(--border)', borderBottom: '1px solid var(--border)', padding: '40px clamp(16px, 4vw, 40px)', background: 'rgba(0,255,135,0.01)' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '32px', textAlign: 'center' }}>
          {TRUST_SIGNALS.map((t, i) => (
            <div key={i}>
              <p style={{ fontSize: '28px', fontWeight: 800, color: 'var(--green)', marginBottom: '4px' }}>{t.value}</p>
              <p style={{ fontSize: '14px', fontWeight: 600, marginBottom: '2px' }}>{t.label}</p>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{t.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <YieldSimulator />

      <section id="how-it-works" style={{ padding: '120px clamp(16px, 4vw, 40px)', maxWidth: '1100px', margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '64px' }}>
          <p style={{ color: 'var(--green)', fontSize: '13px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '12px' }}>Dead simple</p>
          <h2 style={{ fontSize: 'clamp(28px, 4vw, 48px)', fontWeight: 800, letterSpacing: '-1px', marginBottom: '12px' }}>From idle USDC to earning yield in 4 steps</h2>
          <p style={{ color: 'var(--text-dim)', fontSize: '16px' }}>No spreadsheets. No research. No guessing.</p>
        </div>
        <HowItWorks />
      </section>

      {/* WHAT YOU ACTUALLY GET */}
      <WhatYouGet apys={apys} />

      {/* AI SECTION */}
      <AiSection />

      {/* FAQ */}
      <section id="faq" style={{ padding: '120px clamp(16px, 4vw, 40px)', maxWidth: '720px', margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '56px' }}>
          <p style={{ color: 'var(--green)', fontSize: '13px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '12px' }}>Got questions</p>
          <h2 style={{ fontSize: 'clamp(28px, 4vw, 48px)', fontWeight: 800, letterSpacing: '-1px' }}>We've got answers</h2>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {OBJECTIONS.map((item, i) => (
            <div key={i} className="card" style={{ padding: '0', overflow: 'hidden' }}>
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                style={{ width: '100%', padding: '20px 24px', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', textAlign: 'left', gap: '16px' }}
              >
                <span style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text)' }}>{item.q}</span>
                <span style={{ color: 'var(--green)', fontSize: '20px', flexShrink: 0, transition: 'transform 0.2s', transform: openFaq === i ? 'rotate(45deg)' : 'none' }}>+</span>
              </button>
              {openFaq === i && (
                <div style={{ padding: '0 24px 20px', borderTop: '1px solid var(--border)' }}>
                  <p style={{ fontSize: '15px', color: 'var(--text-dim)', lineHeight: 1.65, paddingTop: '16px' }}>{item.a}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* FINAL CTA */}
      <section style={{ padding: '80px clamp(16px, 4vw, 40px) 120px', textAlign: 'center' }}>
        <div style={{ maxWidth: '680px', margin: '0 auto', background: 'linear-gradient(135deg, rgba(0,255,135,0.06) 0%, rgba(0,255,135,0.02) 100%)', border: '1px solid rgba(0,255,135,0.15)', borderRadius: '24px', padding: 'clamp(40px, 6vw, 72px) clamp(24px, 5vw, 56px)' }}>
          <p style={{ fontSize: '13px', color: 'var(--green)', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '16px' }}>Ready?</p>
          <h2 style={{ fontSize: 'clamp(28px, 4vw, 48px)', fontWeight: 800, letterSpacing: '-1px', marginBottom: '16px' }}>
            Your USDC could be earning<br /><span className="gradient-text">{blendedDisplay} right now.</span>
          </h2>
          <p style={{ color: 'var(--text-dim)', fontSize: '16px', marginBottom: '32px', lineHeight: 1.6 }}>
            Connect your wallet. Get your personalized plan in seconds. Execute with one click.
          </p>
          <Link href="/app" className="btn-green" style={{ padding: '18px 44px', fontSize: '17px', borderRadius: '12px', textDecoration: 'none', display: 'inline-block', boxShadow: '0 0 60px rgba(0,255,135,0.2)' }}>
            Start earning →
          </Link>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '16px' }}>Non-custodial · No lock-ups · Withdraw anytime</p>
        </div>
      </section>

      {/* FOOTER */}
      <footer style={{ borderTop: '1px solid var(--border)', padding: '32px clamp(16px, 4vw, 40px)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ width: '20px', height: '20px', borderRadius: '6px', background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: '10px', fontWeight: 900, color: '#000' }}>A</span>
          </div>
          <span style={{ fontWeight: 700, fontSize: '14px' }}>Allocate</span>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '13px' }}>
          Non-custodial · Built on Base · Not financial advice
        </p>
      </footer>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function LiveApyPreview({ apys }: { apys: { aave: number | null; uniswap: number | null; vault: number | null } }) {
  const protocols = [
    { name: 'Aave V3', type: 'Lending · Zero IL risk', apy: apys.aave, color: '#b6509e' },
    { name: 'Uniswap V3', type: 'Liquidity · Fee yield', apy: apys.uniswap, color: '#ff007a' },
    { name: 'Moonwell', type: 'Vault · Optimized yield', apy: apys.vault, color: '#00d4aa' },
  ];

  return (
    <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
      {protocols.map((p, i) => (
        <div key={i} style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px 20px', minWidth: '160px', textAlign: 'center', borderTop: `2px solid ${p.color}` }}>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '6px' }}>{p.name}</p>
          <p style={{ fontSize: '24px', fontWeight: 800, color: 'var(--green)', marginBottom: '4px' }}>
            {p.apy != null ? `${(p.apy * 100).toFixed(2)}%` : '—'}
          </p>
          <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{p.type}</p>
        </div>
      ))}
    </div>
  );
}

function HowItWorks() {
  const steps = [
    { step: '01', title: 'Connect your wallet', desc: 'MetaMask or WalletConnect. Takes 5 seconds. No sign-up, no email, no KYC.' },
    { step: '02', title: 'Tell us your risk appetite', desc: 'Low, medium, or high. That\'s it. You don\'t need to know what Aave or Uniswap are.' },
    { step: '03', title: 'Get your personalized plan', desc: 'We fetch live yields from every protocol, score the risk, and show you exactly where your money should go — with a plain-English explanation.' },
    { step: '04', title: 'One-click execution', desc: 'Approve and deposit in a guided flow. Your funds go directly to the protocols. We never hold anything.' },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px' }}>
      {steps.map((item, i) => (
        <div key={i} className="card" style={{ padding: '28px', position: 'relative', overflow: 'hidden' }}>
          <div style={{ fontSize: '52px', fontWeight: 900, color: 'rgba(0,255,135,0.06)', position: 'absolute', top: '12px', right: '16px', lineHeight: 1 }}>{item.step}</div>
          <div style={{ width: '28px', height: '2px', background: 'var(--green)', marginBottom: '18px', borderRadius: '1px' }} />
          <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '10px' }}>{item.title}</h3>
          <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.65 }}>{item.desc}</p>
        </div>
      ))}
    </div>
  );
}

function WhatYouGet({ apys }: { apys: { blended: number | null } }) {
  const blended = apys.blended ? (apys.blended * 100).toFixed(1) : '~7';
  const monthly1k = apys.blended ? ((1000 * apys.blended) / 12).toFixed(2) : '~5.83';
  const yearly10k = apys.blended ? (10000 * apys.blended).toFixed(0) : '~700';

  return (
    <section style={{ padding: '80px clamp(16px, 4vw, 40px)', background: 'linear-gradient(180deg, transparent 0%, rgba(0,255,135,0.02) 50%, transparent 100%)' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: '56px' }}>
          <p style={{ color: 'var(--green)', fontSize: '13px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '12px' }}>Real numbers</p>
          <h2 style={{ fontSize: 'clamp(28px, 4vw, 48px)', fontWeight: 800, letterSpacing: '-1px', marginBottom: '12px' }}>
            What {blended}% APY actually means
          </h2>
          <p style={{ color: 'var(--text-dim)', fontSize: '16px' }}>
            {apys.blended ? 'Based on live on-chain data right now.' : 'Based on current market conditions.'}
          </p>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {[
            { amount: '$1,000', monthly: `$${monthly1k}`, yearly: `$${(parseFloat(monthly1k) * 12).toFixed(2)}`, label: 'per month' },
            { amount: '$10,000', monthly: `$${(parseFloat(monthly1k) * 10).toFixed(2)}`, yearly: `$${yearly10k}`, label: 'per month' },
            { amount: '$50,000', monthly: `$${(parseFloat(monthly1k) * 50).toFixed(2)}`, yearly: `$${(parseFloat(yearly10k) * 5).toFixed(0)}`, label: 'per month' },
          ].map((row, i) => (
            <div key={i} className="card" style={{ padding: '28px', textAlign: 'center' }}>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '1px' }}>If you invest</p>
              <p style={{ fontSize: '32px', fontWeight: 900, marginBottom: '16px' }}>{row.amount}</p>
              <div style={{ width: '40px', height: '1px', background: 'var(--border)', margin: '0 auto 16px' }} />
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '4px' }}>You earn</p>
              <p style={{ fontSize: '28px', fontWeight: 800, color: 'var(--green)', marginBottom: '4px' }}>{row.monthly}</p>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{row.label} · {row.yearly}/year</p>
            </div>
          ))}
        </div>
        <p style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-muted)', marginTop: '20px' }}>
          Estimates based on current live APYs. Yields vary with market conditions. Not financial advice.
        </p>
      </div>
    </section>
  );
}

function AiSection() {
  return (
    <section style={{ padding: '80px clamp(16px, 4vw, 40px)' }}>
      <div style={{ maxWidth: '1100px', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '48px', alignItems: 'center' }}>
        <div>
          <p style={{ color: 'var(--green)', fontSize: '13px', fontWeight: 600, letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '16px' }}>Not a black box</p>
          <h2 style={{ fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: 800, letterSpacing: '-1px', marginBottom: '16px', lineHeight: 1.1 }}>
            The AI explains every decision it makes.
          </h2>
          <p style={{ fontSize: '16px', color: 'var(--text-dim)', lineHeight: 1.65, marginBottom: '16px' }}>
            Most DeFi tools give you numbers. We give you reasoning. Every allocation comes with a plain-English explanation of why — and a specific suggestion for how to improve it.
          </p>
          <p style={{ fontSize: '16px', color: 'var(--text-dim)', lineHeight: 1.65 }}>
            And if you like the suggestion, one click applies it. No re-entering forms. No guesswork.
          </p>
        </div>
        <div className="glow-border">
          <div style={{ background: 'var(--bg-card)', borderRadius: '16px', overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '10px', background: 'rgba(0,255,135,0.03)' }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: 'rgba(0,255,135,0.1)', border: '1px solid rgba(0,255,135,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px' }}>🤖</div>
            <div>
              <p style={{ fontSize: '13px', fontWeight: 600 }}>AI Allocation Advisor</p>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)' }}>AI-powered · Live on-chain data</p>
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: 'var(--green)' }}>
              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: 'var(--green)', display: 'inline-block' }} />
              Live
            </div>
          </div>
          <div style={{ padding: '20px' }}>
            <p style={{ fontSize: '14px', color: 'var(--text-dim)', lineHeight: 1.7, marginBottom: '16px' }}>
              "This allocation prioritizes stability with 65% in Aave V3 at <strong style={{ color: 'var(--text)' }}>6.84% APY</strong>, reflecting your low risk profile. The remaining 35% is in Moonwell vault for enhanced yield without IL exposure."
            </p>
            <div style={{ background: 'rgba(0,255,135,0.04)', border: '1px solid rgba(0,255,135,0.15)', borderRadius: '10px', padding: '14px 16px' }}>
              <p style={{ fontSize: '12px', fontWeight: 600, color: 'var(--green)', marginBottom: '8px' }}>💡 AI Suggestion</p>
              <p style={{ fontSize: '13px', color: 'var(--text-dim)', marginBottom: '10px' }}>"Shift 8% from Aave to Moonwell to capture the current yield differential."</p>
              <div style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>APY: <strong style={{ color: 'var(--green)' }}>+0.38%</strong></span>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Risk: <strong style={{ color: 'var(--yellow)' }}>+2 pts</strong></span>
                </div>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--green)', background: 'rgba(0,255,135,0.1)', padding: '4px 10px', borderRadius: '6px' }}>Apply →</span>
              </div>
            </div>
          </div>
          </div>{/* end inner overflow div */}
        </div>{/* end glow-border */}
      </div>
    </section>
  );
}
