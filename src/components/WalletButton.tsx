'use client';

import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useChainId, useSwitchChain } from 'wagmi';
import { isSupportedChain } from '@/lib/chain';

export function WalletButton() {
  const chainId = useChainId();
  const { switchChain } = useSwitchChain();

  const isSupported = isSupportedChain(chainId);

  return (
    <div>
      <ConnectButton />
      {!isSupported && chainId !== 0 && (
        <div style={{ marginTop: '8px' }}>
          <p style={{ color: '#ff6b6b', fontSize: '14px', marginBottom: '8px' }}>
            Unsupported network. Please switch to Base mainnet.
          </p>
          <button
            onClick={() => switchChain({ chainId: 8453 })}
            style={{
              background: '#0052ff',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 16px',
              cursor: 'pointer',
              fontSize: '14px',
            }}
          >
            Switch to Base
          </button>
        </div>
      )}
    </div>
  );
}
