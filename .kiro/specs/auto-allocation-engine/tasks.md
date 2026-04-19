# Implementation Plan: DeFi Auto Allocation Engine

## Overview

Incremental build: foundation types and config first, then backend data layer, then allocation logic, then AI and API wiring, then frontend components, then transaction execution, and finally the full test suite. Each task produces runnable, integrated code before the next begins.

## Tasks

- [x] 1. Project foundation — types, constants, and shared utilities
  - [x] 1.1 Create `src/types/index.ts` with all shared TypeScript interfaces
    - Define `RiskLevel`, `Goal`, `ProtocolType`, `AvailabilityStatus` union types
    - Define `RawProtocolData`, `NormalizedOpportunity`, `AllocationLineItem`, `AllocationPlan`, `AIExplanation`, `AllocateResponse`, `AllocateRequest` interfaces
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 10.3_
  - [x] 1.2 Create `src/constants/addresses.ts` with hardcoded contract addresses
    - Add `ADDRESSES` map for chain IDs 8453 and 1 with all protocol contract addresses
    - _Requirements: 9.1_
  - [x] 1.3 Create `src/constants/abis.ts` with required contract ABIs
    - Add minimal ABI fragments for Aave V3 Pool `getReserveData`, ERC-4626 `convertToAssets` and `deposit`, ERC-20 `approve`, Uniswap V3 NonfungiblePositionManager `mint`
    - _Requirements: 3.1, 3.3, 8.2, 8.3, 8.4, 8.5_
  - [x] 1.4 Create `src/lib/logger.ts` using pino
    - Export a default pino logger instance with structured JSON output
    - Export a `truncateAddress` helper: first 6 + last 4 chars
    - _Requirements: 11.1, 11.2_
  - [x] 1.5 Create `src/lib/cache.ts` — in-memory TTL cache
    - Implement `get<T>` and `set` functions using a module-level `Map`
    - Default TTL: 60 000 ms
    - _Requirements: 3.6_

- [x] 2. Next.js app shell — layout, providers, and health endpoint
  - [x] 2.1 Scaffold `src/app/layout.tsx` with RainbowKit + wagmi providers
    - Configure wagmi with Base mainnet (8453), Base Sepolia (84532), and Ethereum mainnet (1)
    - Wrap with `RainbowKitProvider` and `QueryClientProvider` (TanStack Query)
    - _Requirements: 2.1, 2.2_
  - [x] 2.2 Create `src/app/api/health/route.ts` — GET /api/health
    - Return `{ status, protocols: { aave, uniswap, vault }, unavailableRequestPct }` from cache state
    - _Requirements: 11.3, 11.5_

- [x] 3. Protocol data fetchers
  - [x] 3.1 Create `src/lib/fetchers/aave.ts` — AaveFetcher
    - Call `getReserveData(USDC_ADDRESS)` on Aave V3 Pool via viem `readContract` with Alchemy RPC
    - Parse `currentLiquidityRate` (ray, 1e27) → annualized decimal APY
    - Apply 5-second timeout; on failure return `{ available: false }`
    - Check and populate cache key `aave:{chainId}` with 60 s TTL
    - _Requirements: 3.1, 3.4, 3.5, 3.6, 3.7, 10.1_
  - [ ]* 3.2 Write unit tests for AaveFetcher
    - Test ray-unit APY parsing with known values (e.g. `45e24n` → `0.045`)
    - Test timeout path returns `{ available: false }`
    - Test cache hit skips RPC call
    - _Requirements: 3.1, 3.4, 3.5_
  - [x] 3.3 Create `src/lib/fetchers/uniswap.ts` — UniswapFetcher
    - Query The Graph Uniswap V3 Base subgraph via `graphql-request` using `GRAPH_API_KEY` and `UNISWAP_V3_BASE_SUBGRAPH_ID` env vars
    - Compute APY from 7-day `feesUSD` / `tvlUSD` window, annualized × 52
    - Implement RPC fallback (`slot0` + `liquidity`) if subgraph is unavailable
    - Apply 5-second timeout; cache key `uniswap:{chainId}`
    - _Requirements: 3.2, 3.4, 3.5, 3.6, 3.7, 10.2_
  - [ ]* 3.4 Write unit tests for UniswapFetcher
    - Test APY derivation with mocked GraphQL response
    - Test fallback path when subgraph returns error
    - _Requirements: 3.2, 3.5_
  - [x] 3.5 Create `src/lib/fetchers/vault.ts` — VaultFetcher
    - Call `convertToAssets(1_000_000n)` on mwUSDC vault via viem `readContract`
    - Retrieve 24 h snapshot from cache (`vault:snapshot:24h`); store current value after fetch
    - Compute `dailyRate = (assetsNow - assets24h) / assets24h`; annualize × 365
    - Apply 5-second timeout; cache key `vault:{chainId}`
    - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7_
  - [ ]* 3.6 Write unit tests for VaultFetcher
    - Test APY derivation with known snapshot delta
    - Test fallback when no 24 h snapshot exists (flat rate)
    - _Requirements: 3.3, 3.5_

- [x] 4. Checkpoint — fetchers integrated
  - Ensure all fetcher unit tests pass, ask the user if questions arise.

- [x] 5. Data normalization and risk scoring
  - [x] 5.1 Create `src/lib/normalizer.ts` — DataNormalizer
    - Transform `RawProtocolData[]` → `NormalizedOpportunity[]`
    - Apply protocol-specific risk score ranges: Aave [0,25], Uniswap [30,70], Vault [20,80]
    - Implement IL formula: `|2 * sqrt(priceRatio) / (1 + priceRatio) - 1|` scaled to 0–100
    - Apply liquidity penalty: +15 if `tvlUsd < 1_000_000`, capped at 100
    - Validate APY in [0, 100]; discard and log at `warn` if outside range
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 9.8_
  - [ ]* 5.2 Write property test for risk score range invariant
    - **Property 5: Risk Score Range Invariant**
    - **Validates: Requirements 4.2, 4.3, 4.4, 4.7**
  - [ ]* 5.3 Write property test for IL formula correctness
    - **Property 6: IL Formula Correctness**
    - **Validates: Requirements 4.5**
  - [ ]* 5.4 Write unit tests for DataNormalizer
    - Test TVL boundary at exactly $1 000 000 (no penalty) and $999 999 (penalty applied)
    - Test APY out-of-range values are discarded
    - _Requirements: 4.7, 9.8_

- [x] 6. Allocation engine
  - [x] 6.1 Create `src/lib/engine.ts` — AllocationEngine
    - Implement base risk-band allocations: Low (70/0/30), Medium (50/30/20), High (20/50/30)
    - Apply goal modifiers: Passive Income (+10pp Aave), Growth (+10pp LP+Vault), Balanced (no-op)
    - Redistribute unavailable protocol allocations proportionally to remaining protocols
    - Return `INSUFFICIENT_PROTOCOL_DATA` error if fewer than 2 protocols available
    - Re-normalize percentages to sum to exactly 100 using integer rounding; assign remainder to highest-APY protocol
    - Compute `blendedApy`, `projectedMonthlyReturnUsd`, `projectedYearlyReturnUsd`
    - Serialize `amountBigInt` as string (uint256, USDC 6-decimal units) using `parseUnits`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 6.2, 6.3, 6.4, 9.9_
  - [ ]* 6.2 Write property test for allocation percentages summing to 100
    - **Property 7: Allocation Percentages Sum to 100**
    - **Validates: Requirements 5.7**
  - [ ]* 6.3 Write property test for risk band constraints
    - **Property 8: Allocation Respects Risk Band Constraints**
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6**
  - [ ]* 6.4 Write property test for allocation plan structural completeness
    - **Property 9: Allocation Plan Structural Completeness**
    - **Validates: Requirements 6.1, 6.2, 6.3, 6.4, 6.5**
  - [ ]* 6.5 Write unit tests for AllocationEngine
    - Test exactly 2 protocols available (one unavailable redistributed)
    - Test fewer than 2 protocols returns `INSUFFICIENT_PROTOCOL_DATA`
    - Test each risk level + goal combination produces correct base percentages
    - _Requirements: 5.1–5.9_

- [x] 7. Checkpoint — backend logic complete
  - Ensure all normalizer and engine tests pass, ask the user if questions arise.

- [x] 8. AI explainer
  - [x] 8.1 Create `src/lib/explainer.ts` — AIExplainer using Groq SDK
    - Initialize Groq client with `GROQ_API_KEY`; model `llama-3.3-70b-versatile`
    - Build system prompt with allocation plan JSON and user profile; enable structured JSON output
    - Apply 8-second timeout; on failure return `null`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_
  - [ ]* 8.2 Write unit tests for AIExplainer
    - Test Groq timeout returns `null` (graceful degradation)
    - Test structured output schema is validated before returning
    - _Requirements: 7.5, 7.6_

- [x] 9. API route — POST /api/allocate
  - [x] 9.1 Create `src/app/api/allocate/route.ts`
    - Validate request body with Zod schema (amount 10–10 000 000, riskLevel, goal, walletAddress, chainId ∈ {8453, 84532, 1})
    - Return HTTP 400 with `VALIDATION_ERROR` body on invalid input
    - Run `AaveFetcher`, `UniswapFetcher`, `VaultFetcher` concurrently via `Promise.allSettled`
    - Pipe results through `DataNormalizer` → `AllocationEngine` → `AIExplainer`
    - Return HTTP 503 `INSUFFICIENT_PROTOCOL_DATA` if engine returns that error
    - Emit structured pino log per request (timestamp, requestId, truncated wallet, riskLevel, goal, latencyMs)
    - Set `degraded: true` in response if any protocol was unavailable
    - _Requirements: 3.4, 3.5, 5.9, 9.2, 9.3, 11.1, 11.2_
  - [ ]* 9.2 Write unit tests for POST /api/allocate
    - Test Zod validation rejects out-of-range amount (HTTP 400)
    - Test single protocol failure still returns a valid plan (`degraded: true`)
    - Test Groq failure returns plan with `explanation: null`
    - Test fewer than 2 protocols returns HTTP 503
    - _Requirements: 3.5, 5.9, 7.5, 9.2_

- [x] 10. Input validation and chain detection utilities
  - [x] 10.1 Create `src/lib/validation.ts` — client-side Zod schema for `InvestmentForm`
    - Amount: number, min 10, max 10 000 000 with exact error messages from Requirements 1.4 and 1.5
    - RiskLevel: required enum with error from Requirement 1.6
    - Goal: optional enum
    - _Requirements: 1.1, 1.4, 1.5, 1.6_
  - [ ]* 10.2 Write property test for input validation range
    - **Property 1: Input Validation Range**
    - **Validates: Requirements 1.1, 1.4, 1.5, 9.2**
  - [x] 10.3 Create `src/lib/chain.ts` — chain detection helper
    - Export `isSupportedChain(chainId: number): boolean` — true iff chainId ∈ {8453, 84532, 1}
    - _Requirements: 2.3, 2.4_
  - [ ]* 10.4 Write property test for chain ID classification
    - **Property 2: Chain ID Classification**
    - **Validates: Requirements 2.3, 2.4**

- [x] 11. Frontend components
  - [x] 11.1 Create `src/components/WalletButton.tsx`
    - Wrap RainbowKit `ConnectButton`
    - Read `chainId` from wagmi `useChainId`; call `useSwitchChain` if unsupported
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.7_
  - [x] 11.2 Create `src/components/InvestmentForm.tsx`
    - Controlled form using `react-hook-form` + Zod resolver from `src/lib/validation.ts`
    - Display inline errors per Requirements 1.4–1.6
    - Disable submit if wallet not connected or chain unsupported
    - On valid submit, call `onSubmit(FormValues)` prop
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_
  - [x] 11.3 Create `src/components/AllocationPlanCard.tsx`
    - Render `AllocationPlan` as a table: protocol name, type, %, USD amount, APY, risk ratings
    - Display blended APY, projected monthly and yearly returns
    - Display AI explanation and suggestion if present; show non-blocking banner if `explanation` is null
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 7.5_
  - [x] 11.4 Create `src/app/page.tsx` — landing page
    - Compose `WalletButton`, `InvestmentForm`, and `AllocationPlanCard`
    - Use TanStack Query `useMutation` to call `POST /api/allocate`; re-fetch on form change (Requirement 6.7)
    - Display user-friendly error message and log full error to console on API error (Requirement 11.4)
    - _Requirements: 1.7, 6.6, 6.7, 11.4_

- [x] 12. Transaction executor
  - [x] 12.1 Create `src/components/TransactionExecutor.tsx`
    - Iterate `AllocationPlan.lineItems`; for each: call `useWriteContract` for USDC `approve`, wait for confirmation, then call `useWriteContract` for protocol deposit (`supply` / `mint` / `deposit`)
    - Use hardcoded addresses from `constants/addresses.ts` only — never from API response
    - For Uniswap V3 `mint`: compute `tickLower`, `tickUpper` from current pool price; set `deadline = block.timestamp + 300`; enforce 0.5% max slippage
    - Display per-tx status (pending / confirmed / rejected)
    - On user rejection: halt sequence, display "Transaction rejected — allocation not executed"
    - On revert: display revert reason from RPC error if available
    - On full success: display tx hashes as Basescan links
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 9.1, 9.6_
  - [ ]* 12.2 Write property test for approve-before-deposit ordering
    - **Property 13: Approve-Before-Deposit Ordering**
    - **Validates: Requirements 8.5**

- [x] 13. Checkpoint — UI and transactions wired
  - Ensure the app renders without errors and all existing tests pass, ask the user if questions arise.

- [ ] 14. Serialization and BigInt correctness
  - [ ]* 14.1 Write property test for serialization round-trip
    - **Property 10: Serialization Round-Trip**
    - **Validates: Requirements 10.3, 10.4**
  - [ ]* 14.2 Write property test for BigInt amount round-trip
    - **Property 11: BigInt Amount Round-Trip**
    - **Validates: Requirements 9.9**

- [ ] 15. Cache and fetcher property tests
  - [ ]* 15.1 Write property test for cache idempotence
    - **Property 4: Cache Idempotence**
    - **Validates: Requirements 3.6**
  - [ ]* 15.2 Write property test for graceful degradation on partial fetch failure
    - **Property 3: Graceful Degradation on Partial Fetch Failure**
    - **Validates: Requirements 3.5, 5.8**
  - [ ]* 15.3 Write property test for APY plausibility validation
    - **Property 12: APY Plausibility Validation**
    - **Validates: Requirements 9.8**

- [ ] 16. Observability property test
  - [ ]* 16.1 Write property test for structured log completeness
    - **Property 14: Structured Log Completeness**
    - **Validates: Requirements 11.1, 11.2**

- [x] 17. Final checkpoint — all tests pass
  - Ensure all unit and property tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- All BigInt/USDC amounts flow as `bigint` on the backend and `string` in JSON across the API boundary
- Contract addresses are sourced exclusively from `constants/addresses.ts` — never from user input or API responses
- Property tests use `fast-check`; run with `vitest --run` or `jest --testPathPattern=property`
