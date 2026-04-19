const SUPPORTED_CHAIN_IDS = new Set([8453, 84532, 1]);

/**
 * Returns true if the given chain ID is supported by the app.
 * Supported chains: Base mainnet (8453), Base Sepolia (84532), Ethereum mainnet (1).
 */
export function isSupportedChain(chainId: number): boolean {
  return SUPPORTED_CHAIN_IDS.has(chainId);
}
