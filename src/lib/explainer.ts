import Groq from 'groq-sdk';
import type { AllocationPlan, AIExplanation, RiskLevel, Goal } from '@/types';

const MODEL = 'llama-3.3-70b-versatile';
const TIMEOUT_MS = 8_000;

let groqClient: Groq | null = null;

function getGroqClient(): Groq {
  if (!groqClient) {
    groqClient = new Groq({ apiKey: process.env.GROQ_API_KEY });
  }
  return groqClient;
}

export async function explain(
  plan: AllocationPlan,
  riskLevel: RiskLevel,
  goal: Goal | null | undefined
): Promise<AIExplanation | null> {
  try {
    const client = getGroqClient();

    const systemPrompt = `You are a DeFi allocation advisor. You MUST only reference the protocol data provided to you.
You MUST NOT fabricate APY values, risk scores, protocol names, or financial figures.
All numerical values in your response MUST come from the allocation plan data below.
Respond only in the context of DeFi capital allocation.

Allocation Plan:
${JSON.stringify(plan)}

User profile: Risk level = ${riskLevel}, Goal = ${goal ?? 'none specified'}`;

    const userPrompt = `Explain why this allocation was chosen in 2-3 sentences. Then provide exactly one actionable suggestion that proposes a specific reallocation shift with its projected impact on blended APY and risk score. Return JSON matching the schema: { "explanation": string, "suggestion": { "action": string, "projectedApyDelta": number, "projectedRiskDelta": number } }`;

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
      temperature: 0.3,
    });

    const completion = await Promise.race([completionPromise, timeoutPromise]);

    const content = completion.choices[0]?.message?.content;
    if (!content) return null;

    const parsed = JSON.parse(content) as AIExplanation;

    // Validate schema
    if (
      typeof parsed.explanation !== 'string' ||
      typeof parsed.suggestion?.action !== 'string' ||
      typeof parsed.suggestion?.projectedApyDelta !== 'number' ||
      typeof parsed.suggestion?.projectedRiskDelta !== 'number'
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}
