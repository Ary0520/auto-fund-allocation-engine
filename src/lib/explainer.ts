import Groq from 'groq-sdk';
import type { AllocationPlan, AIExplanation, RiskLevel, Goal } from '@/types';

const MODEL = 'llama-3.3-70b-versatile';
const TIMEOUT_MS = 12_000;

let groqClient: Groq | null = null;

function getGroqClient(): Groq {
  if (!groqClient) {
    groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return groqClient;
}

/** Build a human-readable summary of the plan so the LLM never sees raw decimals */
function buildPlanSummary(plan: AllocationPlan): string {
  const lines = plan.lineItems.map(item =>
    `- ${item.protocolName} (${item.opportunityType}): ${item.percentage}% of capital ($${item.usdAmount.toFixed(2)}), APY ${(item.apy * 100).toFixed(2)}%, risk score ${item.riskScore}/100, IL risk: ${item.ilRisk}, smart contract risk: ${item.smartContractRisk}`
  );

  return [
    `Total investment: $${plan.totalAmountUsd.toFixed(2)} USDC`,
    `Risk level: ${plan.riskLevel}`,
    `Goal: ${plan.goal ?? 'none specified'}`,
    `Blended APY: ${(plan.blendedApy * 100).toFixed(2)}%`,
    `Projected monthly return: $${plan.projectedMonthlyReturnUsd.toFixed(2)}`,
    `Projected yearly return: $${plan.projectedYearlyReturnUsd.toFixed(2)}`,
    ``,
    `Allocations:`,
    ...lines,
  ].join('\n');
}

export async function explain(
  plan: AllocationPlan,
  riskLevel: RiskLevel,
  goal: Goal | null | undefined
): Promise<AIExplanation | null> {
  try {
    const client = getGroqClient();
    const planSummary = buildPlanSummary(plan);

    const systemPrompt = `You are a DeFi allocation advisor. You MUST only reference the data provided below.
You MUST NOT fabricate APY values, risk scores, protocol names, or financial figures.
All APY values in your explanation MUST be expressed as percentages (e.g. "6.84%" not "0.0684").
All dollar amounts MUST include a dollar sign.
Respond only in the context of DeFi capital allocation.

Current Allocation:
${planSummary}`;

    const userPrompt = `Explain in 2-3 sentences why this allocation was chosen based on the user's risk level and goal.
Then provide exactly one actionable suggestion: propose a specific percentage shift between two protocols and explain the trade-off.

For projectedApyDelta: calculate the exact APY change as a decimal (e.g. if blended APY would go from 6.84% to 6.42%, return -0.0042). Use the actual APY values from the allocation data above.
For projectedRiskDelta: estimate the change in weighted average risk score (positive = more risk, negative = less risk).
For newAllocations: provide the exact new percentage for each protocol after applying the suggestion. Must sum to exactly 100. Use protocol keys: "aave", "uniswap", "vault".

Return JSON: { "explanation": string, "suggestion": { "action": string, "projectedApyDelta": number, "projectedRiskDelta": number, "newAllocations": { "aave": number, "uniswap": number, "vault": number } } }`;

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Groq timeout')), TIMEOUT_MS)
    );

    const completionPromise = client.chat.completions.create({
      model: MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.2,
    });

    const completion = await Promise.race([completionPromise, timeoutPromise]);

    const content = completion.choices[0]?.message?.content;
    if (!content) return null;

    const parsed = JSON.parse(content) as AIExplanation;

    // Coerce string numbers to actual numbers (LLM sometimes returns "0.042" as string)
    if (parsed.suggestion) {
      if (typeof parsed.suggestion.projectedApyDelta === 'string') {
        parsed.suggestion.projectedApyDelta = parseFloat(parsed.suggestion.projectedApyDelta);
      }
      if (typeof parsed.suggestion.projectedRiskDelta === 'string') {
        parsed.suggestion.projectedRiskDelta = parseFloat(parsed.suggestion.projectedRiskDelta);
      }
    }

    if (
      typeof parsed.explanation !== 'string' ||
      typeof parsed.suggestion?.action !== 'string' ||
      typeof parsed.suggestion?.projectedApyDelta !== 'number' ||
      isNaN(parsed.suggestion.projectedApyDelta) ||
      typeof parsed.suggestion?.projectedRiskDelta !== 'number' ||
      isNaN(parsed.suggestion.projectedRiskDelta)
    ) {
      return null;
    }

    // Validate newAllocations if present — must sum to ~100
    if (parsed.suggestion.newAllocations) {
      const allocs = parsed.suggestion.newAllocations;
      // Coerce any string values
      for (const key of ['aave', 'uniswap', 'vault'] as const) {
        if (typeof allocs[key] === 'string') {
          (allocs as Record<string, number>)[key] = parseFloat(allocs[key] as unknown as string);
        }
      }
      const sum = (allocs.aave ?? 0) + (allocs.uniswap ?? 0) + (allocs.vault ?? 0);
      if (Math.abs(sum - 100) > 5) {
        parsed.suggestion.newAllocations = undefined;
      }
    }

    return parsed;
  } catch (err) {
    // Log the actual error so we can debug
    console.error('[Explainer] Failed:', err instanceof Error ? err.message : String(err));
    return null;
  }
}
