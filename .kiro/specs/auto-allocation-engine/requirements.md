# Requirements Document

## Introduction

The DeFi Auto Allocation Engine is a production-grade web application that enables users to invest capital
across battle-tested DeFi protocols (Aave, Uniswap V3, and yield vaults) using an AI-powered allocation
engine. Users specify an investment amount, risk tolerance, and optional goal. The engine fetches live
on-chain and off-chain yield data, normalizes it into a comparable risk/reward matrix, and produces an
actionable allocation plan with AI-generated explanations, expected return projections, and risk breakdowns.
The system is designed for Base (Coinbase L2) as the primary chain, with Ethereum mainnet as a fallback,
and integrates MetaMask and WalletConnect for wallet connectivity.

The product is investor-facing and production-grade. Security, data accuracy, and UX clarity are
non-negotiable. The system does NOT reinvent protocol logic — it reads from and routes capital through
existing audited protocol contracts (Aave V3, Uniswap V3, ERC-4626 vaults).

---

## Glossary

- **Allocation_Engine**: The backend service responsible for fetching protocol data, scoring opportunities,
  and computing the optimal capital split across protocols.
- **Allocation_Plan**: The structured output produced by the Allocation_Engine, containing protocol
  assignments, percentage splits, and projected returns.
- **APY**: Annual Percentage Yield — the annualized return rate for a given protocol position.
- **Aave_V3**: The Aave V3 lending protocol deployed on Base and Ethereum. Used for USDC supply (lending)
  positions. Integrated via the Aave V3 Pool contract and the Aave Data Provider contract.
- **Uniswap_V3**: The Uniswap V3 concentrated liquidity AMM. Used for LP yield positions. Integrated via
  the Uniswap V3 Subgraph (The Graph) and the NonfungiblePositionManager contract.
- **Vault**: An ERC-4626 compliant yield vault (e.g., Yearn V3, Beefy, or Morpho vaults on Base).
  Integrated via the ERC-4626 standard interface.
- **Risk_Score**: A normalized 0–100 score assigned to each protocol opportunity, derived from smart
  contract risk, liquidity depth, volatility, and impermanent loss exposure.
- **IL_Risk**: Impermanent Loss Risk — the potential loss from providing liquidity to an AMM pool when
  the price ratio of the two assets diverges.
- **AI_Explainer**: The LLM-powered module that generates natural language explanations of the
  Allocation_Plan and risk breakdown.
- **Wallet_Connector**: The frontend module handling MetaMask and WalletConnect wallet connections via
  wagmi + viem.
- **Chain_Detector**: The module that reads the connected wallet's chain ID and maps it to a supported
  network (Base mainnet, Base Sepolia testnet, Ethereum mainnet).
- **Data_Normalizer**: The backend module that transforms raw protocol data (APY, TVL, volume, fees) into
  a unified schema for scoring.
- **Position_Manager**: The backend module that constructs and submits on-chain transactions for opening
  positions in Aave, Uniswap V3, and Vault contracts.
- **USDC**: USD Coin — the primary input asset for all allocations.
- **Base**: Coinbase's Ethereum L2 network (chain ID 8453). The preferred deployment chain.
- **ERC-4626**: The tokenized vault standard. All vault integrations MUST conform to this interface.
- **The_Graph**: A decentralized indexing protocol used to query Uniswap V3 pool data via GraphQL.
- **Slippage**: The difference between expected and actual execution price during a swap or LP deposit.
- **TVL**: Total Value Locked — the total capital deposited in a protocol or pool.

---

## Requirements

### Requirement 1: Investment Input Interface

**User Story:** As an investor, I want to enter my investment amount, risk level, and optional goal on a
clean landing page, so that the engine can compute a personalized allocation plan.

#### Acceptance Criteria

1. THE Investment_Input_Form SHALL accept a numeric USDC amount between 10 and 10,000,000.
2. THE Investment_Input_Form SHALL present exactly three risk level options: Low, Medium, and High.
3. THE Investment_Input_Form SHALL present three optional investment goals: Passive Income, Growth, and
   Balanced.
4. IF the user submits an amount below 10 USDC, THEN THE Investment_Input_Form SHALL display the error
   message "Minimum investment is 10 USDC".
5. IF the user submits an amount above 10,000,000 USDC, THEN THE Investment_Input_Form SHALL display the
   error message "Maximum investment is 10,000,000 USDC".
6. IF the user submits the form without selecting a risk level, THEN THE Investment_Input_Form SHALL
   display the error message "Please select a risk level to continue".
7. WHEN the user submits a valid form, THE Investment_Input_Form SHALL pass the amount, risk level, and
   goal (if selected) to the Wallet_Connector flow.

---

### Requirement 2: Wallet Connection and Chain Detection

**User Story:** As an investor, I want to connect my MetaMask or WalletConnect wallet and have the app
automatically detect my chain, so that transactions are routed to the correct network.

#### Acceptance Criteria

1. THE Wallet_Connector SHALL support MetaMask (injected provider) and WalletConnect V2 as connection
   methods.
2. WHEN the user initiates wallet connection, THE Wallet_Connector SHALL use wagmi v2 with viem as the
   underlying provider library.
3. WHEN a wallet is connected, THE Chain_Detector SHALL read the wallet's chain ID and compare it against
   the supported chain list: Base mainnet (8453), Base Sepolia (84532), and Ethereum mainnet (1).
4. IF the connected wallet is on an unsupported chain, THEN THE Chain_Detector SHALL prompt the user to
   switch to Base mainnet (chain ID 8453) before proceeding.
5. WHEN the user approves a chain switch, THE Chain_Detector SHALL submit a wallet_switchEthereumChain
   request to the wallet provider.
6. WHEN the wallet is connected and on a supported chain, THE Wallet_Connector SHALL expose the connected
   address and chain ID to the Allocation_Engine request.
7. IF the user disconnects the wallet, THEN THE Wallet_Connector SHALL clear all session state and return
   the user to the investment input screen.

---

### Requirement 3: Live Protocol Data Fetching

**User Story:** As the system, I want to fetch live yield and risk data from Aave V3, Uniswap V3, and
ERC-4626 vaults, so that the Allocation_Engine operates on current market conditions.

#### Acceptance Criteria

1. WHEN the Allocation_Engine is invoked, THE Data_Fetcher SHALL fetch Aave V3 supply APY for USDC on
   Base by calling the getReserveData function on the Aave V3 Pool contract
   (0xA238Dd80C259a72e81d7e4664a9801593F98d1c5 on Base mainnet).
2. WHEN the Allocation_Engine is invoked, THE Data_Fetcher SHALL fetch Uniswap V3 pool fee APY for the
   USDC/ETH 0.05% pool on Base by querying The Graph's Uniswap V3 Base subgraph for the pool's
   feesUSD and totalValueLockedUSD fields over the trailing 7-day window.
3. WHEN the Allocation_Engine is invoked, THE Data_Fetcher SHALL fetch ERC-4626 vault APY by calling the
   convertToAssets function with a 1e6 share unit and comparing against the previous 24-hour snapshot
   to derive a daily rate, then annualizing it.
4. THE Data_Fetcher SHALL complete all protocol data fetches within 5 seconds under normal network
   conditions.
5. IF any single protocol data fetch fails or times out after 5 seconds, THEN THE Data_Fetcher SHALL
   mark that protocol as unavailable and exclude it from the Allocation_Plan without failing the entire
   request.
6. THE Data_Fetcher SHALL cache fetched protocol data for a maximum of 60 seconds to prevent redundant
   RPC calls under concurrent user load.
7. THE Data_Fetcher SHALL use a dedicated RPC provider (Alchemy or Infura) with an API key, and SHALL
   NOT rely on public RPC endpoints for production data fetching.

---

### Requirement 4: Data Normalization and Risk Scoring

**User Story:** As the system, I want to normalize raw protocol data into a unified risk/reward matrix,
so that the Allocation_Engine can compare opportunities across different protocol types fairly.

#### Acceptance Criteria

1. THE Data_Normalizer SHALL produce a normalized record for each available protocol opportunity
   containing: protocol name, opportunity type (lending / LP / vault), APY (annualized, as a decimal),
   Risk_Score (0–100), TVL in USD, and liquidity depth.
2. THE Data_Normalizer SHALL compute the Risk_Score for Aave V3 USDC lending as a value between 0 and
   25, reflecting low smart contract risk (audited, battle-tested) and zero IL_Risk.
3. THE Data_Normalizer SHALL compute the Risk_Score for Uniswap V3 LP positions as a value between 30
   and 70, incorporating IL_Risk derived from the 30-day price volatility of the pool's token pair.
4. THE Data_Normalizer SHALL compute the Risk_Score for ERC-4626 vaults as a value between 20 and 80,
   based on the vault's underlying strategy type, TVL, and audit status sourced from a curated vault
   registry.
5. WHEN computing IL_Risk for a Uniswap V3 pool, THE Data_Normalizer SHALL use the formula:
   IL = 2 * sqrt(price_ratio) / (1 + price_ratio) - 1, where price_ratio is the ratio of current price
   to entry price derived from the 30-day TWAP.
6. THE Data_Normalizer SHALL normalize all APY values to a common annualized decimal basis before
   scoring, regardless of the source protocol's native rate format.
7. IF a protocol opportunity has a TVL below 1,000,000 USD, THEN THE Data_Normalizer SHALL apply a
   liquidity penalty of +15 to its Risk_Score to reflect shallow liquidity risk.

---

### Requirement 5: Allocation Engine Logic

**User Story:** As an investor, I want the engine to compute an optimal capital split across protocols
based on my risk level and goal, so that my investment is allocated in a way that matches my preferences.

#### Acceptance Criteria

1. WHEN the user selects Low risk, THE Allocation_Engine SHALL allocate a minimum of 70% of capital to
   Aave V3 USDC lending and a maximum of 30% to ERC-4626 vaults with a Risk_Score below 40.
2. WHEN the user selects Medium risk, THE Allocation_Engine SHALL allocate between 40% and 60% to Aave
   V3 USDC lending, between 20% and 40% to Uniswap V3 LP, and the remainder to ERC-4626 vaults.
3. WHEN the user selects High risk, THE Allocation_Engine SHALL allocate a minimum of 40% to Uniswap V3
   LP positions and may allocate up to 60% to high-yield ERC-4626 vaults with Risk_Score above 50.
4. WHEN the user selects the Passive Income goal, THE Allocation_Engine SHALL increase the Aave V3
   lending allocation weight by 10 percentage points relative to the base risk-level allocation.
5. WHEN the user selects the Growth goal, THE Allocation_Engine SHALL increase the vault and LP
   allocation weight by 10 percentage points relative to the base risk-level allocation.
6. WHEN the user selects the Balanced goal, THE Allocation_Engine SHALL use the base risk-level
   allocation without goal-based adjustment.
7. THE Allocation_Engine SHALL ensure all allocation percentages sum to exactly 100%.
8. THE Allocation_Engine SHALL only include protocol opportunities that are currently available (not
   marked unavailable by the Data_Fetcher).
9. IF fewer than two protocol opportunities are available, THEN THE Allocation_Engine SHALL return an
   error response indicating insufficient protocol data and SHALL NOT produce a partial Allocation_Plan.

---

### Requirement 6: Allocation Plan Output

**User Story:** As an investor, I want to see a clear allocation plan with projected returns and a risk
breakdown, so that I can make an informed decision before committing capital.

#### Acceptance Criteria

1. THE Allocation_Plan SHALL display each protocol allocation as a line item containing: protocol name,
   opportunity type, percentage of total capital, USD amount, and individual APY.
2. THE Allocation_Plan SHALL display a blended weighted APY computed as the sum of
   (allocation_percentage * protocol_APY) across all line items.
3. THE Allocation_Plan SHALL display projected monthly return in USD as:
   (investment_amount * blended_APY) / 12.
4. THE Allocation_Plan SHALL display projected yearly return in USD as:
   investment_amount * blended_APY.
5. THE Allocation_Plan SHALL display a risk breakdown section containing: IL_Risk rating (None / Low /
   Medium / High), Smart Contract Risk rating (Low / Medium / High), and Liquidity Risk rating
   (Low / Medium / High) for each protocol in the plan.
6. WHEN the Allocation_Plan is rendered, THE UI SHALL display the plan within 500ms of receiving the
   API response from the Allocation_Engine.
7. THE Allocation_Plan SHALL be re-computed and re-rendered if the user changes the investment amount,
   risk level, or goal without requiring a full page reload.

---

### Requirement 7: AI-Powered Explanation and Suggestions

**User Story:** As an investor, I want a plain-English explanation of why the engine chose this
allocation and what I could do to adjust it, so that I understand the reasoning and feel confident in
the plan.

#### Acceptance Criteria

1. WHEN an Allocation_Plan is produced, THE AI_Explainer SHALL generate a natural language explanation
   of the allocation rationale referencing the user's selected risk level, goal, and the specific
   protocols chosen.
2. THE AI_Explainer SHALL generate at least one actionable AI Suggestion that proposes an alternative
   allocation shift (e.g., "Move 20% from LP to lending for lower risk") with a projected impact on
   blended APY and risk score.
3. THE AI_Explainer SHALL complete explanation generation within 8 seconds of receiving the
   Allocation_Plan data.
4. THE AI_Explainer SHALL use an OpenAI-compatible LLM API (GPT-4o or equivalent) with a structured
   system prompt that constrains output to DeFi allocation context only.
5. IF the AI_Explainer API call fails or times out after 8 seconds, THEN THE UI SHALL display the
   Allocation_Plan without the AI explanation and SHALL show a non-blocking notice: "AI explanation
   unavailable — please refresh to retry."
6. THE AI_Explainer SHALL NOT hallucinate protocol names, APY values, or risk scores — all numerical
   values in the explanation MUST be sourced from the Allocation_Plan data passed to the prompt.
7. THE AI_Explainer system prompt SHALL instruct the LLM to reference only the provided protocol data
   and SHALL include explicit instructions to avoid fabricating financial figures.

---

### Requirement 8: Transaction Execution

**User Story:** As an investor, I want to execute the allocation plan directly from the UI by approving
and submitting on-chain transactions, so that my capital is deployed without leaving the app.

#### Acceptance Criteria

1. WHEN the user clicks "Execute Allocation", THE Position_Manager SHALL construct a transaction
   sequence for each allocation line item in the Allocation_Plan.
2. WHEN allocating to Aave V3, THE Position_Manager SHALL call the supply function on the Aave V3 Pool
   contract with the USDC amount and the user's wallet address as the onBehalfOf parameter.
3. WHEN allocating to Uniswap V3, THE Position_Manager SHALL call the mint function on the
   NonfungiblePositionManager contract (0x03a520b32C04BF3bEEf7BEb72E919cf822Ed34f1 on Base) with
   computed tickLower, tickUpper, and amount parameters derived from the current pool price and the
   user's selected range strategy.
4. WHEN allocating to an ERC-4626 vault, THE Position_Manager SHALL call the deposit function on the
   vault contract with the USDC amount and the user's wallet address as the receiver parameter.
5. BEFORE submitting any supply, mint, or deposit transaction, THE Position_Manager SHALL submit a
   USDC ERC-20 approve transaction to grant the target contract the exact required allowance.
6. THE Position_Manager SHALL present each transaction to the user's wallet for individual approval
   and SHALL NOT batch-submit transactions without explicit per-transaction user confirmation.
7. IF a transaction is rejected by the user's wallet, THEN THE Position_Manager SHALL halt the
   execution sequence, display the message "Transaction rejected — allocation not executed", and
   allow the user to retry or cancel.
8. IF a transaction reverts on-chain, THEN THE Position_Manager SHALL display the revert reason (if
   available from the RPC) and SHALL NOT automatically retry the transaction.
9. WHEN all transactions in the sequence are confirmed on-chain, THE Position_Manager SHALL display a
   success summary showing each confirmed transaction hash as a link to the Base block explorer
   (basescan.org).
10. THE Position_Manager SHALL apply a maximum slippage tolerance of 0.5% for all swap and LP
    transactions and SHALL revert the transaction construction if the computed slippage exceeds this
    threshold.

---

### Requirement 9: Security and Smart Contract Safety

**User Story:** As an investor, I want the app to follow security best practices so that my funds are
protected from common DeFi attack vectors and implementation errors.

#### Acceptance Criteria

1. THE Position_Manager SHALL only interact with protocol contracts from a hardcoded, audited address
   registry and SHALL NOT accept contract addresses from user input or API responses.
2. THE Allocation_Engine API SHALL validate all input parameters server-side and SHALL reject requests
   with amounts outside the 10–10,000,000 USDC range with HTTP 400.
3. THE Allocation_Engine API SHALL enforce rate limiting of 60 requests per minute per IP address and
   SHALL return HTTP 429 for requests exceeding this limit.
4. THE frontend SHALL NOT store private keys, seed phrases, or raw transaction signatures in
   localStorage, sessionStorage, or cookies.
5. THE frontend SHALL enforce Content Security Policy headers that disallow inline scripts and restrict
   resource loading to trusted domains.
6. WHEN constructing Uniswap V3 LP transactions, THE Position_Manager SHALL compute deadline as
   block.timestamp + 300 seconds and SHALL include it in all swap and mint calls.
7. THE Allocation_Engine API SHALL be deployed behind HTTPS with TLS 1.2 or higher and SHALL reject
   plaintext HTTP connections.
8. THE Data_Fetcher SHALL validate that fetched APY values are within a plausible range (0%–10,000%
   annualized) and SHALL discard and log any values outside this range as potentially corrupted data.
9. WHERE the application handles USDC amounts, THE system SHALL represent all token amounts as
   BigInt (uint256-compatible) values and SHALL NOT use JavaScript floating-point arithmetic for
   on-chain amount calculations.

---

### Requirement 10: Protocol Data Parsing and Serialization

**User Story:** As the system, I want all protocol data to be reliably parsed and serialized across
service boundaries, so that data integrity is maintained from on-chain reads through to the UI.

#### Acceptance Criteria

1. WHEN the Data_Fetcher reads Aave V3 reserve data from the contract ABI, THE Data_Parser SHALL parse
   the raw uint256 ray-unit APY (1e27 base) into a human-readable annualized decimal.
2. WHEN the Data_Fetcher reads Uniswap V3 subgraph GraphQL responses, THE Data_Parser SHALL parse the
   feesUSD and totalValueLockedUSD string fields into BigDecimal-compatible numeric types before
   computing APY.
3. THE Data_Serializer SHALL serialize all Allocation_Plan responses as JSON with token amounts
   represented as strings (not numbers) to preserve uint256 precision across the API boundary.
4. FOR ALL valid Allocation_Plan objects, serializing then deserializing SHALL produce an equivalent
   object with no loss of precision in APY, amount, or percentage fields (round-trip property).
5. WHEN the Position_Manager constructs on-chain transaction calldata, THE Data_Serializer SHALL
   ABI-encode all parameters using viem's encodeFunctionData and SHALL validate the encoded output
   against the target contract's ABI before submission.

---

### Requirement 11: Observability and Error Handling

**User Story:** As an operator, I want the system to emit structured logs and expose health metrics,
so that I can monitor allocation engine performance and diagnose issues in production.

#### Acceptance Criteria

1. THE Allocation_Engine API SHALL emit structured JSON logs for every request containing: timestamp,
   request ID, wallet address (truncated to first 6 and last 4 characters), risk level, goal, and
   response latency in milliseconds.
2. THE Data_Fetcher SHALL emit a structured log entry for each protocol data fetch containing:
   protocol name, fetch duration in milliseconds, success/failure status, and cached/live indicator.
3. THE Allocation_Engine API SHALL expose a /health endpoint that returns HTTP 200 with a JSON body
   containing the status of each protocol data source (Aave, Uniswap, Vault) and the last successful
   fetch timestamp.
4. IF the Allocation_Engine API returns an error response, THEN THE UI SHALL display a user-friendly
   error message and SHALL log the full error details to the browser console for debugging.
5. THE Allocation_Engine API SHALL track and expose a metric for the percentage of requests where one
   or more protocol data sources were unavailable, to enable alerting on data degradation.

