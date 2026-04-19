export type RiskLevel = 'low' | 'medium' | 'high';
export type Goal = 'passive_income' | 'growth' | 'balanced';
export type ProtocolType = 'lending' | 'lp' | 'vault';
export type AvailabilityStatus = 'ok' | 'error' | 'timeout';

export interface RawProtocolData {
  protocol: 'aave' | 'uniswap' | 'vault';
  available: boolean;
  rawApy?: number;
  tvlUsd?: number;
  fetchDurationMs: number;
  cached: boolean;
  error?: string;
}

export interface NormalizedOpportunity {
  protocol: 'aave' | 'uniswap' | 'vault';
  protocolName: string;
  opportunityType: ProtocolType;
  apy: number;
  riskScore: number;
  tvlUsd: number;
  ilRisk: 'none' | 'low' | 'medium' | 'high';
  smartContractRisk: 'low' | 'medium' | 'high';
  liquidityRisk: 'low' | 'medium' | 'high';
}

export interface AllocationLineItem {
  protocol: 'aave' | 'uniswap' | 'vault';
  protocolName: string;
  opportunityType: ProtocolType;
  percentage: number;
  usdAmount: number;
  amountBigInt: string;
  apy: number;
  riskScore: number;
  ilRisk: 'none' | 'low' | 'medium' | 'high';
  smartContractRisk: 'low' | 'medium' | 'high';
  liquidityRisk: 'low' | 'medium' | 'high';
}

export interface AllocationPlan {
  lineItems: AllocationLineItem[];
  blendedApy: number;
  projectedMonthlyReturnUsd: number;
  projectedYearlyReturnUsd: number;
  totalAmountUsd: number;
  riskLevel: RiskLevel;
  goal: Goal | null;
}

export interface AIExplanation {
  explanation: string;
  suggestion: {
    action: string;
    projectedApyDelta: number;
    projectedRiskDelta: number;
    /** Suggested new allocation percentages — must sum to 100 */
    newAllocations?: {
      aave: number;
      uniswap: number;
      vault: number;
    };
  };
}

export interface AllocateResponse {
  plan: AllocationPlan;
  explanation: AIExplanation | null;
  fetchedAt: string;
  degraded: boolean;
}

export interface AllocateRequest {
  amount: number;
  riskLevel: RiskLevel;
  goal?: Goal;
  walletAddress: string;
  chainId: number;
}
