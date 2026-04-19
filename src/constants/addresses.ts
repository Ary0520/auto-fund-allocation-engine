export const ADDRESSES = {
  8453: {  // Base mainnet
    aavePool:        '0xA238Dd80C259a72e81d7e4664a9801593F98d1c5',
    aaveAUsdc:       '0x4e65fe4dba92790696d040ac24aa414708f5c0ab', // aBasUSDC (aToken)
    uniswapNFTPM:    '0x03a520b32C04BF3bEEf7BEb72E919cf822Ed34f1',
    uniswapRouter:   '0x2626664c2603336E57B271c5C0b26F421741e481',
    uniswapFactory:  '0x33128a8fC17869897dcE68Ed026d694621f6FDfD',
    mwUSDC:          '0xc1256Ae5FF1cf2719D4937adb3bbCCab2E00A2Ca',
    usdc:            '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  },
  1: {     // Ethereum mainnet (fallback)
    aavePool:        '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2',
    aaveAUsdc:       '0x98C23E9d8f34FEFb1B7BD6a91B7FF122F4e16F5c', // aEthUSDC
    uniswapNFTPM:    '0xC36442b4a4522E871399CD717aBDD847Ab11FE88',
    uniswapRouter:   '0xE592427A0AEce92De3Edee1F18E0157C05861564',
    uniswapFactory:  '0x1F98431c8aD98523631AE4a59f267346ea31F984',
    mwUSDC:          null,
    usdc:            '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  },
} as const;
