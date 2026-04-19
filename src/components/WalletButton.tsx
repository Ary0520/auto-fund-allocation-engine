'use client';

import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useChainId, useSwitchChain } from 'wagmi';
import { isSupportedChain } from '@/lib/chain';

export function WalletButton() {
  const chainId = useChainId();
  const { switchChain } = useSwitchChain();
  const isSupported = isSupportedChain(chainId);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      {!isSupported && chainId !== 0 && (
        <button
          onClick={() => switchChain({ chainId: 8453 })}
          style={{
            padding: '8px 14px', borderRadius: '8px', border: '1px solid rgba(255,68,68,0.3)',
            background: 'rgba(255,68,68,0.08)', color: '#ff6b6b',
            fontSize: '13px', fontWeight: 600, cursor: 'pointer',
          }}
        >
          Switch to Base
        </button>
      )}
      <ConnectButton />
    </div>
  );
}
