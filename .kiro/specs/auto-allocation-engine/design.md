# Design Document: DeFi Auto Allocation Engine

## Overview

The DeFi Auto Allocation Engine is a production-grade Next.js 14 application deployed on Vercel that
enables investors to allocate USDC capital across three battle-tested DeFi protocols on Base mainnet:
Aave V3 (lending), Uniswap V3 (concentrated liquidity LP), and Moonwell mwUSDC (ERC-4626 vault).

The system is read-and-route: it does not deploy its own smart contracts. It reads live yield data from
existing audited protocols, computes a deterministic risk-adjusted allocation plan, generates an
AI-powered plain-English explanation via Groq, and presents the user with a transaction sequence they
can execute directly from the browser via wagmi + RainbowKit.

### Core Flow

```
User Input (amount, risk, goal)
  → Wallet Connection (wagmi + RainbowKit)
    → POST /api/allocate
      → DataFetcher (parallel, Promise.allSettled)
        → AaveFetcher  → getReserveData() via Alchemy RPC
        → UniswapFetcher → The Graph GraphQL query
        → VaultFetcher → convertToAssets() via Alchemy RPC
      → DataNormalizer (APY normalization + risk scoring)
      → AllocationEngine (deterministic rule-based split)
      → AIExplainer (Groq llama-3.3-70b-versatile)
    ← AllocationPlan JSON response
  → UI renders plan (< 500ms after response)
  → User clicks "Execute Allocation"
    → Position_Manager: approve + supply/mint/deposit per line item
      → wagmi useWriteContract (per-tx user confirmation)
```

### Key Design Principles

- **No custom contracts**: all on-chain interactions target existing audited protocol contracts
- **Deterministic allocation**: rule-based engine, no ML, fully reproducible given same inputs
- **Graceful degradation**: `Promise.allSettled` means one failing protocol never blocks the plan
- **BigInt-first**: all USDC amounts are `bigint` (uint256-compatible) throughout; no float math
- **Hardcoded addresses**: contract addresses live in `constants/addresses.ts`, never from API or user input
- **60s server-side cache**: shared in-memory Map with TTL prevents redundant RPC calls under load

---

## Architecture

### System Diagram

```
┌─────────────────────────────────────────────────────────┐
│                    Next.js App (Vercel)                  │
│                                                          │
│  ┌──────────────┐    ┌──────────────────────────────┐   │
│  │   Frontend   │    │      API Routes (Backend)     │   │
│  │              │    │                               │   │
│  │ Landing Page │───▶│ POST /api/allocate            │   │
│  │ Wallet UI    │    │   ├─ DataFetcher              │   │
│  │ Plan Display │◀───│   │   ├─ AaveFetcher          │   │
│  │ Tx Executor  │    │   │   ├─ UniswapFetcher       │   │
│  └──────────────┘    │   │   └─ VaultFetcher         │   │
│                      │   ├─ DataNormalizer            │   │
│                      │   ├─ AllocationEngine          │   │
│                      │   └─ AIExplainer (Groq)        │   │
│                      │                               │   │
│                      │ GET /api/health               │   │
│                      └──────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
         │                          │
         ▼                          ▼
  ┌─────────────┐          ┌──────────────────┐
  │  Alchemy    │          │   The Graph      │
  │  Base RPC   │          │  Uniswap V3      │
  │             │          │  Subgraph        │
  └─────────────┘          └──────────────────┘
         │
         ▼
  ┌─────────────────────────────────────────┐
  │           Base Mainnet (chain ID 8453)  │
  │  Aave V3 Pool  │  Uniswap V3 NFT PM    │
  │  mwUSDC Vault  │  USDC ERC-20          │
  └─────────────────────────────────────────┘
```

### Directory Structure

```
src/
  app/
    page.tsx                    # Landing page / investment input form
    layout.tsx                  # RainbowKit + wagmi providers
    api/
      allocate/route.ts         # POST /api/allocate
      health/route.ts           # GET /api/health
  components/
    InvestmentForm.tsx
    AllocationPlanCard.tsx
    TransactionExecutor.tsx
    WalletButton.tsx
  lib/
    fetchers/
      aave.ts                   # AaveFetcher
      uniswap.ts                # UniswapFetcher
      vault.ts                  # VaultFetcher
    normalizer.ts               # DataNormalizer
    engine.ts                   # AllocationEngine
    explainer.ts                # AIExplainer (Groq)
    cache.ts                    # In-memory TTL cache
    logger.ts                   # pino structured logger
  constants/
    addresses.ts                # Hardcoded contract addresses
    abis.ts                     # Contract ABIs
  types/
    index.ts                    # Shared TypeScript interfaces
```

### Sequence Diagram: Allocation Request

```mermaid
sequenceDiagram
  participant U as User Browser
  participant FE as Next.js Frontend
  participant API as /api/allocate
  participant DF as DataFetcher
  participant NM as DataNormalizer
  participant AE as AllocationEngine
  participant AI as AIExplainer (Groq)

  U->>FE: Submit form (amount, risk, goal)
  FE->>FE: Wallet connected? Chain correct?
  FE->>API: POST /api/allocate {amount, riskLevel, goal, walletAddress, chainId}
  API->>DF: fetchAll(chainId)
  par Parallel fetches
    DF->>DF: AaveFetcher.fetch()
    DF->>DF: UniswapFetcher.fetch()
    DF->>DF: VaultFetcher.fetch()
  end
  DF-->>API: ProtocolData[] (partial failures tolerated)
  API->>NM: normalize(protocolData[])
  NM-->>API: NormalizedOpportunity[]
  API->>AE: compute(opportunities, riskLevel, goal, amount)
  AE-->>API: AllocationPlan
  API->>AI: explain(plan, riskLevel, goal)
  AI-->>API: AIExplanation
  API-->>FE: AllocationPlanResponse
  FE->>U: Render plan (< 500ms)
```

### Sequence Diagram: Transaction Execution

```mermaid
sequenceDiagram
  participant U as User
  participant FE as Frontend
  participant W as Wallet (MetaMask/WC)
  participant BC as Base Mainnet

  U->>FE: Click "Execute Allocation"
  loop For each allocation line item
    FE->>W: approve(spender, amount) on USDC
    W->>U: Confirm approve tx
    U->>W: Approve
    W->>BC: Submit approve tx
    BC-->>FE: Tx confirmed
    FE->>W: supply/mint/deposit call
    W->>U: Confirm deposit tx
    U->>W: Approve
    W->>BC: Submit deposit tx
    BC-->>FE: Tx confirmed
  end
  FE->>U: Show success summary with tx hashes
```

---

## Components and Interfaces

### API Layer

#### `POST /api/allocate`

Request body (validated with Zod):
```typescript
{
  amount: number;        // USDC amount, 10–10,000,000
  riskLevel: 'low' | 'medium' | 'high';
  goal?: 'passive_income' | 'growth' | 'balanced';
  walletAddress: string; // checksummed EVM address
  chainId: number;       // 8453 | 84532 | 1
}
```

Response:
```typescript
{
  plan: AllocationPlan;
  explanation: AIExplanation | null;  // null if Groq unavailable
  fetchedAt: string;                  // ISO timestamp
  degraded: boolean;                  // true if any protocol was unavailable
}
```

#### `GET /api/health`

Response:
```typescript
{
  status: 'ok' | 'degraded';
  protocols: {
    aave:    { status: 'ok' | 'error'; lastFetchAt: string | null };
    uniswap: { status: 'ok' | 'error'; lastFetchAt: string | null };
    vault:   { status: 'ok' | 'error'; lastFetchAt: string | null };
  };
  unavailableRequestPct: number;  // rolling metric
}
```

### AaveFetcher

Calls `getReserveData(address asset)` on the Aave V3 Pool Proxy via Alchemy RPC using viem's
`readContract`. The `currentLiquidityRate` field is a ray-unit uint256 (1e27 base).

```typescript
// APY derivation
const currentLiquidityRate: bigint = reserveData.currentLiquidityRate;
const apy: number = Number(currentLiquidityRate) / 1e27;
```

Timeout: 5 seconds. On failure, returns `{ available: false }`.

### UniswapFetcher

Queries The Graph Uniswap V3 Base subgraph via `graphql-request`. The subgraph ID for Uniswap V3 on
Base **must be confirmed at setup time** by searching `https://thegraph.com/explorer` for
"Uniswap V3 Base". It is stored as the environment variable `UNISWAP_V3_BASE_SUBGRAPH_ID` and is
**not hardcoded** in source.

GraphQL query:
```graphql
query GetPoolData($poolAddress: String!) {
  pool(id: $poolAddress) {
    feesUSD
    totalValueLockedUSD
    poolDayData(first: 7, orderBy: date, orderDirection: desc) {
      feesUSD
      tvlUSD
      date
    }
  }
}
```

Endpoint: `https://gateway.thegraph.com/api/${GRAPH_API_KEY}/subgraphs/id/${UNISWAP_V3_BASE_SUBGRAPH_ID}`

APY derivation:
```typescript
const fees7d = poolDayData.reduce((sum, d) => sum + parseFloat(d.feesUSD), 0);
const avgTvl = poolDayData.reduce((sum, d) => sum + parseFloat(d.tvlUSD), 0) / poolDayData.length;
const apy = (fees7d / avgTvl) * 52; // annualize 7-day window
```

Fallback (if subgraph unavailable): direct RPC call to pool contract `slot0()` and `liquidity()` via
Alchemy to derive a rough fee estimate.

### VaultFetcher

Calls `convertToAssets(uint256 shares)` on the mwUSDC vault contract at two points: now and a cached
snapshot from 24 hours ago. The daily rate is annualized.

```typescript
const sharesIn = 1_000_000n; // 1 USDC in 6-decimal units
const assetsNow = await readContract({ address: MWUSDC_ADDRESS, abi: ERC4626_ABI,
                                       functionName: 'convertToAssets', args: [sharesIn] });
const assets24hAgo = cache.get('vault:snapshot:24h') ?? assetsNow; // fallback to flat if no snapshot
const dailyRate = Number(assetsNow - assets24hAgo) / Number(assets24hAgo);
const apy = dailyRate * 365;
```

The 24h snapshot is stored in the server-side cache and refreshed every 60 seconds.

### DataNormalizer

Transforms raw fetcher output into `NormalizedOpportunity[]`. Applies risk scoring per protocol type:

| Protocol | Base Risk Score | Range | IL Risk |
|---|---|---|---|
| Aave V3 USDC | 10 | 0–25 | None |
| Uniswap V3 USDC/ETH LP | 45 | 30–70 | Yes (formula below) |
| mwUSDC Vault | 30 | 20–80 | None |

IL formula (Requirement 4.5):
```typescript
// price_ratio = current_price / entry_price (from 30-day TWAP)
const il = Math.abs(2 * Math.sqrt(priceRatio) / (1 + priceRatio) - 1);
const ilScore = Math.round(il * 100); // scale to 0-100 contribution
```

Liquidity penalty (Requirement 4.7): if `tvlUSD < 1_000_000`, add 15 to Risk_Score, capped at 100.

### AllocationEngine

Deterministic rule-based engine. No ML. Fully reproducible given the same inputs.

Risk band base allocations:

| Risk Level | Aave V3 | Uniswap V3 LP | mwUSDC Vault |
|---|---|---|---|
| Low | 70% | 0% | 30% |
| Medium | 50% | 30% | 20% |
| High | 20% | 50% | 30% |

Goal modifiers (applied as percentage point shifts, then re-normalized to 100%):

| Goal | Effect |
|---|---|
| Passive Income | Aave +10pp, others proportionally reduced |
| Growth | LP + Vault +10pp total, Aave proportionally reduced |
| Balanced | No adjustment |

Only available protocols are included. If a protocol is unavailable, its allocation is redistributed
proportionally to the remaining available protocols. If fewer than 2 protocols are available, the
engine returns an error (Requirement 5.9).

Final allocations are always re-normalized to sum to exactly 100% using integer rounding with
remainder assigned to the highest-APY protocol.

### AIExplainer

Uses Groq's OpenAI-compatible API with `llama-3.3-70b-versatile`. Structured JSON output is enabled.

System prompt template:
```
You are a DeFi allocation advisor. You MUST only reference the protocol data provided to you.
You MUST NOT fabricate APY values, risk scores, protocol names, or financial figures.
All numerical values in your response MUST come from the allocation plan data below.
Respond only in the context of DeFi capital allocation.

Allocation Plan:
{JSON.stringify(plan)}

User profile: Risk level = {riskLevel}, Goal = {goal ?? 'none specified'}
```

User prompt:
```
Explain why this allocation was chosen in 2-3 sentences. Then provide exactly one actionable
suggestion that proposes a specific reallocation shift with its projected impact on blended APY
and risk score. Return JSON matching the schema: { explanation: string, suggestion: { action: string,
projectedApyDelta: number, projectedRiskDelta: number } }
```

Timeout: 8 seconds. On failure, `explanation` field in response is `null` and UI shows non-blocking
notice per Requirement 7.5.

### Cache Module

Simple server-side `Map<string, { value: unknown; expiresAt: number }>` with TTL. Keys follow the
pattern `{protocol}:{chainId}` (e.g., `aave:8453`). TTL: 60 seconds. Shared across requests within
the same Vercel serverless function instance.

```typescript
// cache.ts
const store = new Map<string, { value: unknown; expiresAt: number }>();

export function get<T>(key: string): T | undefined {
  const entry = store.get(key);
  if (!entry || Date.now() > entry.expiresAt) return undefined;
  return entry.value as T;
}

export function set(key: string, value: unknown, ttlMs = 60_000): void {
  store.set(key, { value, expiresAt: Date.now() + ttlMs });
}
```

### Frontend Components

**InvestmentForm**: Controlled form with Zod validation. Emits `onSubmit(FormValues)`. Displays
inline validation errors per Requirements 1.4–1.6.

**WalletButton**: RainbowKit `ConnectButton` wrapper. Reads chain from wagmi `useChainId`. Triggers
chain switch prompt if chain is unsupported (Requirement 2.4).

**AllocationPlanCard**: Renders `AllocationPlan` as a table of line items + blended APY + projected
returns + risk breakdown. Re-renders reactively when plan data changes (Requirement 6.7).

**TransactionExecutor**: Iterates allocation line items. For each: calls `useWriteContract` for
approve, waits for confirmation, then calls `useWriteContract` for the protocol deposit. Displays
per-tx status and final success summary with Basescan links (Requirement 8.9).

---

## Data Models

### TypeScript Interfaces

```typescript
// types/index.ts

export type RiskLevel = 'low' | 'medium' | 'high';
export type Goal = 'passive_income' | 'growth' | 'balanced';
export type ProtocolType = 'lending' | 'lp' | 'vault';
export type AvailabilityStatus = 'ok' | 'error' | 'timeout';

// Raw data from fetchers
export interface RawProtocolData {
  protocol: 'aave' | 'uniswap' | 'vault';
  available: boolean;
  rawApy?: number;           // decimal, e.g. 0.045 = 4.5%
  tvlUsd?: number;
  fetchDurationMs: number;
  cached: boolean;
  error?: string;
}

// After normalization
export interface NormalizedOpportunity {
  protocol: 'aave' | 'uniswap' | 'vault';
  protocolName: string;      // "Aave V3 USDC", "Uniswap V3 USDC/ETH", "Moonwell mwUSDC"
  opportunityType: ProtocolType;
  apy: number;               // annualized decimal, e.g. 0.045
  riskScore: number;         // 0–100
  tvlUsd: number;
  ilRisk: 'none' | 'low' | 'medium' | 'high';
  smartContractRisk: 'low' | 'medium' | 'high';
  liquidityRisk: 'low' | 'medium' | 'high';
}

// Single line item in the allocation plan
export interface AllocationLineItem {
  protocol: 'aave' | 'uniswap' | 'vault';
  protocolName: string;
  opportunityType: ProtocolType;
  percentage: number;        // 0–100, integer
  usdAmount: number;         // derived: (percentage / 100) * totalAmount
  amountBigInt: string;      // uint256 as string, USDC 6-decimal units
  apy: number;               // decimal
  riskScore: number;
  ilRisk: 'none' | 'low' | 'medium' | 'high';
  smartContractRisk: 'low' | 'medium' | 'high';
  liquidityRisk: 'low' | 'medium' | 'high';
}

// The full allocation plan
export interface AllocationPlan {
  lineItems: AllocationLineItem[];
  blendedApy: number;        // weighted average APY
  projectedMonthlyReturnUsd: number;
  projectedYearlyReturnUsd: number;
  totalAmountUsd: number;
  riskLevel: RiskLevel;
  goal: Goal | null;
}

// AI explanation output
export interface AIExplanation {
  explanation: string;
  suggestion: {
    action: string;
    projectedApyDelta: number;   // e.g. -0.005 = -0.5pp
    projectedRiskDelta: number;  // e.g. -10 = risk score drops 10
  };
}

// Full API response
export interface AllocateResponse {
  plan: AllocationPlan;
  explanation: AIExplanation | null;
  fetchedAt: string;
  degraded: boolean;
}

// API request body
export interface AllocateRequest {
  amount: number;
  riskLevel: RiskLevel;
  goal?: Goal;
  walletAddress: string;
  chainId: number;
}
```

### Verified Contract Addresses

All addresses are hardcoded in `constants/addresses.ts`. They are **never** sourced from API
responses or user input.

| Contract | Address | Chain | Verification Source |
|---|---|---|---|
| Aave V3 Pool Proxy | `0xA238Dd80C259a72e81d7e4664a9801593F98d1c5` | Base (8453) | Basescan — labeled "Aave: Pool Proxy Base", deployed by Aave: Deployer |
| Uniswap V3 NonfungiblePositionManager | `0x03a520b32C04BF3bEEf7BEb72E919cf822Ed34f1` | Base (8453) | Basescan — 868k+ transactions, labeled "Uniswap V3: Nonfungible Position Manager" |
| Uniswap V3 SwapRouter02 | `0x2626664c2603336E57B271c5C0b26F421741e481` | Base (8453) | Basescan — standard SwapRouter02 |
| Uniswap V3 Factory | `0x33128a8fC17869897dcE68Ed026d694621f6FDfD` | Base (8453) | Basescan |
| Moonwell mwUSDC (ERC-4626) | `0xc1256Ae5FF1cf2719D4937adb3bbCCab2E00A2Ca` | Base (8453) | docs.moonwell.fi — Morpho-backed, $166M+ TVL, audited |
| USDC (native) | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` | Base (8453) | circle.com/multi-chain-usdc/base — issued by Circle |
| Aave V3 Pool Proxy | `0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2` | Ethereum (1) | Aave docs — fallback chain |
| Uniswap V3 NonfungiblePositionManager | `0xC36442b4a4522E871399CD717aBDD847Ab11FE88` | Ethereum (1) | Uniswap docs — NOTE: different from Base address |

```typescript
// constants/addresses.ts
export const ADDRESSES = {
  8453: {  // Base mainnet
    aavePool:        '0xA238Dd80C259a72e81d7e4664a9801593F98d1c5',
    uniswapNFTPM:    '0x03a520b32C04BF3bEEf7BEb72E919cf822Ed34f1',
    uniswapRouter:   '0x2626664c2603336E57B271c5C0b26F421741e481',
    uniswapFactory:  '0x33128a8fC17869897dcE68Ed026d694621f6FDfD',
    mwUSDC:          '0xc1256Ae5FF1cf2719D4937adb3bbCCab2E00A2Ca',
    usdc:            '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
  },
  1: {     // Ethereum mainnet (fallback)
    aavePool:        '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2',
    uniswapNFTPM:    '0xC36442b4a4522E871399CD717aBDD847Ab11FE88',
    uniswapRouter:   '0xE592427A0AEce92De3Edee1F18E0157C05861564',
    uniswapFactory:  '0x1F98431c8aD98523631AE4a59f267346ea31F984',
    mwUSDC:          null,  // not available on Ethereum mainnet
    usdc:            '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  },
} as const;
```

### Environment Variables

| Variable | Description | Required |
|---|---|---|
| `ALCHEMY_API_KEY` | Alchemy API key for Base mainnet RPC | Yes |
| `GRAPH_API_KEY` | The Graph gateway API key (`c9148ce18e6a1eb8db91ac11db8a6301`) | Yes |
| `GROQ_API_KEY` | Groq API key for llama-3.3-70b-versatile | Yes |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect V2 project ID from cloud.walletconnect.com | Yes |
| `UNISWAP_V3_BASE_SUBGRAPH_ID` | The Graph subgraph ID for Uniswap V3 on Base — **must be confirmed at setup** by searching thegraph.com/explorer for "Uniswap V3 Base" | Yes |

> **Setup note for `UNISWAP_V3_BASE_SUBGRAPH_ID`**: Navigate to `https://thegraph.com/explorer`,
> search for "Uniswap V3 Base", select the official Uniswap Labs subgraph, and copy the subgraph ID
> from the URL or the subgraph detail page. Do not hardcode an assumed ID — subgraph IDs can change
> when a subgraph is upgraded.

### APY Derivation Reference

| Protocol | Source | Formula |
|---|---|---|
| Aave V3 | `getReserveData().currentLiquidityRate` (uint256, ray = 1e27) | `apy = Number(currentLiquidityRate) / 1e27` |
| Uniswap V3 | The Graph `poolDayData[7].feesUSD` + `tvlUSD` | `apy = (sum_fees_7d / avg_tvl_7d) * 52` |
| mwUSDC Vault | `convertToAssets(1e6)` at t and t-24h | `apy = ((assets_now - assets_24h) / assets_24h) * 365` |

### BigInt Handling

All USDC amounts flow as `bigint` (uint256-compatible) on the backend and as `string` in JSON
responses to preserve precision across the API boundary. The frontend uses viem's `parseUnits` and
`formatUnits` for conversion.

```typescript
import { parseUnits, formatUnits } from 'viem';

// Convert user-entered USD float to on-chain bigint
const amountBigInt: bigint = parseUnits(amount.toString(), 6); // USDC = 6 decimals

// Convert on-chain bigint back to display string
const displayAmount: string = formatUnits(amountBigInt, 6);

// JSON serialization: bigint → string
const serialized = JSON.stringify({ amount: amountBigInt.toString() });

// JSON deserialization: string → bigint
const deserialized = BigInt(parsed.amount);
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a
system — essentially, a formal statement about what the system should do. Properties serve as the
bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The following properties are derived from the acceptance criteria. Each is universally quantified and
intended for implementation as property-based tests using a PBT library (fast-check for TypeScript).

---

### Property 1: Input Validation Range

*For any* numeric USDC amount, the investment input validator SHALL accept it if and only if the
amount is in the range [10, 10_000_000] (inclusive). Any amount outside this range must be rejected
with an appropriate error message.

**Validates: Requirements 1.1, 1.4, 1.5, 9.2**

---

### Property 2: Chain ID Classification

*For any* chain ID integer, the Chain_Detector SHALL classify it as supported if and only if it is
one of {8453, 84532, 1}. All other chain IDs must be classified as unsupported and trigger a switch
prompt.

**Validates: Requirements 2.3, 2.4**

---

### Property 3: Graceful Degradation on Partial Fetch Failure

*For any* combination of protocol fetch results where at least two protocols succeed, the
Data_Fetcher SHALL return a non-error response containing only the available protocols, and the
Allocation_Engine SHALL produce a valid plan using only those protocols. A single protocol failure
must never cause the entire request to fail.

**Validates: Requirements 3.5, 5.8**

---

### Property 4: Cache Idempotence

*For any* protocol data fetch, a second fetch within 60 seconds of the first SHALL return the same
cached value without issuing a new RPC or GraphQL call. The cached value must be identical to the
originally fetched value.

**Validates: Requirements 3.6**

---

### Property 5: Risk Score Range Invariant

*For any* valid protocol data input, the Data_Normalizer SHALL produce a risk score within the
protocol-specific valid range: Aave V3 in [0, 25], Uniswap V3 LP in [30, 70] (before liquidity
penalty), ERC-4626 vault in [20, 80]. After applying the liquidity penalty (+15 for TVL < $1M),
the final score must be capped at 100.

**Validates: Requirements 4.2, 4.3, 4.4, 4.7**

---

### Property 6: IL Formula Correctness

*For any* price ratio `r > 0`, the IL computation SHALL equal `|2 * sqrt(r) / (1 + r) - 1|`. The
result must always be in [0, 1). At `r = 1` (no price change), IL must equal exactly 0.

**Validates: Requirements 4.5**

---

### Property 7: Allocation Percentages Sum to 100

*For any* valid combination of risk level, goal, and set of available protocols (at least 2), the
Allocation_Engine SHALL produce an allocation plan where the sum of all line item percentages equals
exactly 100. This invariant must hold regardless of which protocols are available, which goal is
selected, and which risk level is chosen.

**Validates: Requirements 5.7**

---

### Property 8: Allocation Respects Risk Band Constraints

*For any* valid input, the Allocation_Engine SHALL produce allocations within the defined bands for
the selected risk level:
- Low risk: Aave >= 70%, Uniswap = 0%, Vault <= 30%
- Medium risk: Aave in [40%, 60%], Uniswap in [20%, 40%]
- High risk: Uniswap >= 40%

Goal modifiers shift these bands by up to 10 percentage points. The Balanced goal produces the same
result as no goal modifier.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6**

---

### Property 9: Allocation Plan Structural Completeness

*For any* allocation plan produced by the engine, every line item SHALL contain all required fields:
protocol name, opportunity type, percentage (integer 0–100), USD amount, bigint amount as string,
APY (decimal), risk score, IL risk rating, smart contract risk rating, and liquidity risk rating.
The plan SHALL also contain blended APY, projected monthly return, and projected yearly return.

The projected returns must satisfy:
- `projectedMonthlyReturnUsd = (totalAmountUsd * blendedApy) / 12`
- `projectedYearlyReturnUsd = totalAmountUsd * blendedApy`
- `blendedApy = sum(lineItem.percentage / 100 * lineItem.apy)` for all line items

**Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**

---

### Property 10: Serialization Round-Trip

*For any* valid `AllocationPlan` object, serializing it to JSON and then deserializing it SHALL
produce an object that is deeply equal to the original, with no loss of precision in APY, percentage,
or USD amount fields. Token amounts serialized as strings must deserialize back to the same `bigint`
value.

**Validates: Requirements 10.3, 10.4**

---

### Property 11: BigInt Amount Round-Trip

*For any* valid USDC amount expressed as a non-negative integer number of micro-units (up to
10,000,000 * 10^6 = 10^13), the conversion `parseUnits(formatUnits(x, 6), 6) === x` must hold
exactly. No floating-point precision loss is acceptable.

**Validates: Requirements 9.9**

---

### Property 12: APY Plausibility Validation

*For any* raw APY value fetched from a protocol, the Data_Fetcher SHALL accept it if and only if it
is in the range [0, 100] (decimal, i.e., 0%–10,000% annualized). Any value outside this range must
be discarded and logged as potentially corrupted data, and the protocol must be marked unavailable.

**Validates: Requirements 9.8**

---

### Property 13: Approve-Before-Deposit Ordering

*For any* allocation line item that requires an on-chain deposit (Aave supply, Uniswap mint, vault
deposit), the Position_Manager SHALL always construct and submit the USDC `approve` transaction
before the deposit transaction. The approve amount must equal exactly the deposit amount for that
line item.

**Validates: Requirements 8.5**

---

### Property 14: Structured Log Completeness

*For any* API request processed by the Allocation_Engine, the emitted structured log entry SHALL
contain all required fields: timestamp (ISO 8601), request ID, truncated wallet address (first 6 +
last 4 chars), risk level, goal, and response latency in milliseconds. For each protocol fetch, the
log SHALL contain: protocol name, fetch duration ms, success/failure status, and cached/live
indicator.

**Validates: Requirements 11.1, 11.2**

---

## Error Handling

### Protocol Fetch Failures

All three protocol fetchers run concurrently via `Promise.allSettled`. A rejected promise marks that
protocol as `available: false`. The engine proceeds with remaining protocols. If fewer than 2
protocols are available, the API returns HTTP 503 with body:

```json
{
  "error": "INSUFFICIENT_PROTOCOL_DATA",
  "message": "Fewer than 2 protocol data sources are available. Please retry.",
  "availableProtocols": ["aave"]
}
```

### AI Explainer Failure

If the Groq API call fails or exceeds the 8-second timeout, `explanation` is set to `null` in the
response. The frontend renders the plan normally and shows a non-blocking banner:

> "AI explanation unavailable — please refresh to retry."

This is a non-fatal degradation. The plan is still fully actionable.

### Transaction Rejection

If the user rejects a wallet transaction (approve or deposit), the Position_Manager halts the
sequence immediately. No subsequent transactions are submitted. The UI displays:

> "Transaction rejected — allocation not executed"

The user can retry from the beginning of the sequence.

### Transaction Revert

If a submitted transaction reverts on-chain, the Position_Manager reads the revert reason from the
RPC error response (if available) and displays it. No automatic retry. The user must diagnose and
retry manually.

### Input Validation Errors

The `/api/allocate` route validates the request body with Zod before any processing. Invalid inputs
return HTTP 400 with a structured error body:

```json
{
  "error": "VALIDATION_ERROR",
  "issues": [
    { "field": "amount", "message": "Amount must be between 10 and 10,000,000" }
  ]
}
```

### APY Sanity Check

If a fetched APY value is outside [0, 100] (decimal), it is discarded and logged at `warn` level:

```json
{
  "level": "warn",
  "msg": "APY value out of plausible range — discarding",
  "protocol": "aave",
  "rawValue": 1234567.89,
  "chainId": 8453
}
```

The protocol is then marked unavailable for this request cycle.

### Chain Mismatch

If the connected wallet's chain ID is not in {8453, 84532, 1}, the frontend blocks form submission
and displays a chain switch prompt via wagmi's `useSwitchChain`. The target chain is always Base
mainnet (8453).

---

## Testing Strategy

### Dual Testing Approach

Both unit tests and property-based tests are required. They are complementary:

- **Unit tests** verify specific examples, integration points, edge cases, and error conditions
- **Property tests** verify universal invariants across thousands of generated inputs

### Property-Based Testing

**Library**: `fast-check` (TypeScript, actively maintained, excellent arbitrary generators)

**Install**: `npm install --save-dev fast-check`

**Configuration**: Each property test runs a minimum of 100 iterations (fast-check default is 100;
increase to 1000 for critical properties like Property 7 and Property 10).

**Tag format** (comment above each test):
```
// Feature: auto-allocation-engine, Property {N}: {property_text}
```

**Property test mapping**:

| Property | Test File | fast-check Arbitraries |
|---|---|---|
| P1: Input validation range | `__tests__/validation.property.test.ts` | `fc.integer()`, `fc.float()` |
| P2: Chain ID classification | `__tests__/chain.property.test.ts` | `fc.integer({ min: 0, max: 100000 })` |
| P3: Graceful degradation | `__tests__/fetcher.property.test.ts` | `fc.record({ aave: fc.boolean(), uniswap: fc.boolean(), vault: fc.boolean() })` |
| P4: Cache idempotence | `__tests__/cache.property.test.ts` | `fc.string()`, `fc.anything()` |
| P5: Risk score range | `__tests__/normalizer.property.test.ts` | `fc.record({ tvlUsd: fc.float(), apy: fc.float() })` |
| P6: IL formula | `__tests__/normalizer.property.test.ts` | `fc.float({ min: 0.001, max: 100 })` |
| P7: Allocations sum to 100 | `__tests__/engine.property.test.ts` | `fc.constantFrom('low','medium','high')`, `fc.subarray(['aave','uniswap','vault'], {minLength: 2})` |
| P8: Risk band constraints | `__tests__/engine.property.test.ts` | Same as P7 |
| P9: Plan structural completeness | `__tests__/engine.property.test.ts` | Full opportunity arbitraries |
| P10: Serialization round-trip | `__tests__/serialization.property.test.ts` | `fc.record(...)` matching AllocationPlan shape |
| P11: BigInt round-trip | `__tests__/bigint.property.test.ts` | `fc.bigInt({ min: 0n, max: 10_000_000_000_000n })` |
| P12: APY plausibility | `__tests__/fetcher.property.test.ts` | `fc.float()` including out-of-range values |
| P13: Approve-before-deposit | `__tests__/position.property.test.ts` | `fc.array(fc.record(...))` of line items |
| P14: Log completeness | `__tests__/logger.property.test.ts` | `fc.record(...)` matching request shape |

**Example property test (P7)**:
```typescript
// Feature: auto-allocation-engine, Property 7: Allocation percentages sum to exactly 100
import fc from 'fast-check';
import { computeAllocation } from '../lib/engine';

test('allocation percentages always sum to 100', () => {
  fc.assert(
    fc.property(
      fc.constantFrom('low' as const, 'medium' as const, 'high' as const),
      fc.constantFrom('passive_income' as const, 'growth' as const, 'balanced' as const, null),
      fc.subarray(['aave', 'uniswap', 'vault'] as const, { minLength: 2 }),
      (riskLevel, goal, availableProtocols) => {
        const plan = computeAllocation(availableProtocols, riskLevel, goal, 10_000);
        const total = plan.lineItems.reduce((sum, item) => sum + item.percentage, 0);
        return total === 100;
      }
    ),
    { numRuns: 1000 }
  );
});
```

**Example property test (P11)**:
```typescript
// Feature: auto-allocation-engine, Property 11: BigInt amount round-trip
import fc from 'fast-check';
import { parseUnits, formatUnits } from 'viem';

test('parseUnits(formatUnits(x, 6), 6) === x for all valid USDC amounts', () => {
  fc.assert(
    fc.property(
      fc.bigInt({ min: 0n, max: 10_000_000_000_000n }),
      (amount) => {
        return parseUnits(formatUnits(amount, 6), 6) === amount;
      }
    ),
    { numRuns: 1000 }
  );
});
```

### Unit Testing

**Framework**: Jest + ts-jest (or Vitest for faster iteration)

**Focus areas**:
- Specific examples for each protocol fetcher (mocked RPC/GraphQL responses)
- Edge cases: exactly 2 protocols available, TVL exactly at $1M boundary, amount exactly at 10 and 10,000,000
- Error conditions: fetch timeout, Groq timeout, transaction rejection, revert
- Integration: `/api/allocate` end-to-end with mocked fetchers
- UI components: form validation error messages, plan rendering, chain switch prompt

**Key unit test examples**:

```typescript
// Aave APY parsing: ray unit → decimal
test('parses Aave ray APY correctly', () => {
  const rayValue = 45_000_000_000_000_000_000_000_000n; // 4.5% in ray
  expect(parseAaveApy(rayValue)).toBeCloseTo(0.045, 10);
});

// Minimum investment boundary
test('rejects amount of 9.99 USDC', () => {
  expect(validateAmount(9.99)).toEqual({ valid: false, error: 'Minimum investment is 10 USDC' });
});

// Fewer than 2 protocols available
test('returns error when only 1 protocol available', () => {
  const result = computeAllocation(['aave'], 'low', null, 1000);
  expect(result.error).toBe('INSUFFICIENT_PROTOCOL_DATA');
});

// AI explainer failure degrades gracefully
test('returns plan with null explanation on Groq timeout', async () => {
  mockGroq.mockRejectedValue(new Error('timeout'));
  const response = await POST(mockRequest);
  expect(response.plan).toBeDefined();
  expect(response.explanation).toBeNull();
  expect(response.degraded).toBe(true);
});
```

### Test File Structure

```
__tests__/
  unit/
    validation.test.ts
    aave-fetcher.test.ts
    uniswap-fetcher.test.ts
    vault-fetcher.test.ts
    normalizer.test.ts
    engine.test.ts
    explainer.test.ts
    position-manager.test.ts
    api-allocate.test.ts
    api-health.test.ts
  property/
    validation.property.test.ts
    chain.property.test.ts
    fetcher.property.test.ts
    cache.property.test.ts
    normalizer.property.test.ts
    engine.property.test.ts
    serialization.property.test.ts
    bigint.property.test.ts
    position.property.test.ts
    logger.property.test.ts
```
