'use client';

import { useState } from 'react';
import { encodePlan } from '@/lib/shareUtils';
import type { AllocationPlan } from '@/types';

interface ShareButtonProps {
  plan: AllocationPlan;
}

export function ShareButton({ plan }: ShareButtonProps) {
  const [copied, setCopied] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  function generateAndCopy() {
    const encoded = encodePlan(plan);
    const url = `${window.location.origin}/share/${encoded}`;
    setShareUrl(url);

    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }).catch(() => {
      // Fallback: show the URL in a prompt
      window.prompt('Copy this link:', url);
    });
  }

  function shareToTwitter() {
    const encoded = encodePlan(plan);
    const url = `${window.location.origin}/share/${encoded}`;
    const apyPct = (plan.blendedApy * 100).toFixed(2);
    const protocols = plan.lineItems.map(i => i.protocolName.split(' ')[0]).join(', ');
    const text = `I just optimized my USDC allocation with AI — earning ${apyPct}% APY across ${protocols} on Base 🟢\n\nGet your own plan:`;
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank');
  }

  return (
    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
      <button
        onClick={generateAndCopy}
        style={{
          display: 'flex', alignItems: 'center', gap: '6px',
          padding: '8px 16px', borderRadius: '8px', border: '1px solid rgba(0,255,135,0.3)',
          background: copied ? 'rgba(0,255,135,0.1)' : 'transparent',
          color: copied ? 'var(--green)' : 'var(--text-dim)',
          fontSize: '13px', fontWeight: 600, cursor: 'pointer',
          transition: 'all 0.15s',
        }}
      >
        {copied ? (
          <>
            <span>✓</span>
            Link copied!
          </>
        ) : (
          <>
            <span>🔗</span>
            Share plan
          </>
        )}
      </button>

      <button
        onClick={shareToTwitter}
        style={{
          display: 'flex', alignItems: 'center', gap: '6px',
          padding: '8px 14px', borderRadius: '8px', border: '1px solid #1a1a1a',
          background: 'transparent', color: 'var(--text-muted)',
          fontSize: '13px', fontWeight: 600, cursor: 'pointer',
          transition: 'all 0.15s',
        }}
      >
        <span style={{ fontSize: '14px' }}>𝕏</span>
        Tweet
      </button>
    </div>
  );
}
