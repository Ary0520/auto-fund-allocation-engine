import { z } from 'zod';

export const InvestmentFormSchema = z.object({
  amount: z
    .number({ invalid_type_error: 'Please enter a valid amount' })
    .min(2, 'Minimum investment is 2 USDC')
    .max(10_000_000, 'Maximum investment is 10,000,000 USDC'),
  riskLevel: z.enum(['low', 'medium', 'high'], {
    errorMap: () => ({ message: 'Please select a risk level to continue' }),
  }),
  goal: z.enum(['passive_income', 'growth', 'balanced']).optional().or(z.literal('').transform(() => undefined)),
});

export type InvestmentFormValues = z.infer<typeof InvestmentFormSchema>;
