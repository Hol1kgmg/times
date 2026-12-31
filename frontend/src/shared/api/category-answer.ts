import { z } from "zod";
import { category } from "./schemas";
import type { Category } from "./schemas";

export const choiceAnswer = z.object({
  type: z.literal("choice"),
  choice: z.string(),
  probabilities: z.record(z.string(), z.number()),
  confidence: z.number(),
});

// 確率が 1 つでも欠けると、カテゴリごとの集計が静かにずれる
export const fullAnswer = z.object({
  choice: category,
  probabilities: z.record(category, z.number().min(0).max(1)),
});

export const categoryFromAnswer = (answer: z.infer<typeof choiceAnswer>): Category | null => {
  const parsed = category.safeParse(answer.choice);
  return parsed.success && (answer.probabilities[answer.choice] ?? 0) >= 0.5 ? parsed.data : null;
};
