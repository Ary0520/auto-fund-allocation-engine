import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { decodePlan } from '@/lib/shareUtils';

export const runtime = 'edge';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');

  if (!id) {
    return new Response('Missing id', { status: 400 });
  }

  const data = decodePlan(id);

  if (!data) {
    return new ImageResponse(
      (
        <div style={{ width: '100%', height: '100%', background: '#0a0a0a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <p style={{ color: '#666', fontSize: '24px' }}>Invalid plan</p>
        </div>
      ),
      { width: 1200, height: 630 }
    );
  }

  const { plan } = data;
  const apyPct = (plan.blendedApy * 100).toFixed(2);
  const monthlyReturn = plan.projectedMonthlyReturnUsd < 0.01 && plan.projectedMonthlyReturnUsd > 0
    ? plan.projectedMonthlyReturnUsd.toFixed(4)
    : plan.projectedMonthlyReturnUsd.toFixed(2);

  const PROTOCOL_COLORS: Record<string, string> = {
    aave: '#b6509e',
    uniswap: '#ff007a',
    vault: '#00d4aa',
  };

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          background: '#0a0a0a',
          display: 'flex',
          flexDirection: 'column',
          padding: '60px',
          fontFamily: 'system-ui, sans-serif',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Background glow */}
        <div style={{
          position: 'absolute', top: '-100px', left: '50%', transform: 'translateX(-50%)',
          width: '800px', height: '400px', borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(0,255,135,0.08) 0%, transparent 70%)',
        }} />

        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '40px' }}>
          <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#00ff87', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: '16px', fontWeight: 900, color: '#000' }}>A</span>
          </div>
          <span style={{ fontWeight: 700, fontSize: '18px', color: '#f0f0f0' }}>Allocate</span>
        </div>

        {/* Main content */}
        <div style={{ display: 'flex', flex: 1, gap: '60px', alignItems: 'center' }}>

          {/* Left: APY hero */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <p style={{ fontSize: '16px', color: '#555', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '2px' }}>
              {plan.riskLevel} risk · {plan.totalAmountUsd.toLocaleString()} USDC
            </p>
            <p style={{ fontSize: '96px', fontWeight: 900, color: '#00ff87', lineHeight: 1, marginBottom: '8px', letterSpacing: '-4px' }}>
              {apyPct}%
            </p>
            <p style={{ fontSize: '24px', color: '#888', marginBottom: '32px' }}>Annual Percentage Yield</p>

            <div style={{ display: 'flex', gap: '24px' }}>
              <div>
                <p style={{ fontSize: '13px', color: '#555', marginBottom: '4px' }}>MONTHLY</p>
                <p style={{ fontSize: '28px', fontWeight: 800, color: '#f0f0f0' }}>${monthlyReturn}</p>
              </div>
              <div style={{ width: '1px', background: '#1a1a1a' }} />
              <div>
                <p style={{ fontSize: '13px', color: '#555', marginBottom: '4px' }}>YEARLY</p>
                <p style={{ fontSize: '28px', fontWeight: 800, color: '#f0f0f0' }}>${plan.projectedYearlyReturnUsd.toFixed(2)}</p>
              </div>
            </div>
          </div>

          {/* Right: Protocol breakdown */}
          <div style={{ width: '380px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {plan.lineItems.map(item => {
              const color = PROTOCOL_COLORS[item.protocol] ?? '#888';
              return (
                <div key={item.protocol} style={{ background: '#111', border: '1px solid #1a1a1a', borderRadius: '14px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: '14px', fontWeight: 700, color: '#f0f0f0', marginBottom: '6px' }}>{item.protocolName}</p>
                    <div style={{ height: '4px', background: 'rgba(255,255,255,0.06)', borderRadius: '2px', width: '100%' }}>
                      <div style={{ height: '100%', width: `${item.percentage}%`, background: color, borderRadius: '2px' }} />
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontSize: '18px', fontWeight: 900, color: '#00ff87' }}>{(item.apy * 100).toFixed(2)}%</p>
                    <p style={{ fontSize: '13px', color: '#555' }}>{item.percentage}%</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '32px', paddingTop: '20px', borderTop: '1px solid #1a1a1a' }}>
          <p style={{ fontSize: '14px', color: '#444' }}>allocate.finance · Non-custodial DeFi yield optimization</p>
          <p style={{ fontSize: '14px', color: '#444' }}>Base Mainnet · Live on-chain data</p>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
