import { describe, expect, it } from "vitest";
import { categoryFromAnswer, fullAnswer } from "./category-answer";
import { category } from "./schemas";

const answer = (choice: string, p: number) => ({
  type: "choice" as const,
  choice,
  probabilities: { [choice]: p },
  confidence: p,
});

describe(categoryFromAnswer, () => {
  it("returns the category when its probability is at least 0.5", () => {
    expect(categoryFromAnswer(answer("AI", 0.5))).toBe("AI");
  });

  it("leaves the article unsorted below 0.5", () => {
    expect(categoryFromAnswer(answer("AI", 0.49))).toBeNull();
  });

  it("leaves the article unsorted when the answer is outside the fixed categories", () => {
    expect(categoryFromAnswer(answer("料理", 0.9))).toBeNull();
  });
});

describe("the answer before the threshold", () => {
  const probabilities = Object.fromEntries(category.options.map((c) => [c, 0.1]));

  it("accepts an answer with a probability for every category", () => {
    expect(fullAnswer.safeParse({ choice: "AI", probabilities }).success).toBeTruthy();
  });

  it("rejects an answer that lacks the probability of one category", () => {
    const { その他: _, ...partial } = probabilities;

    expect(fullAnswer.safeParse({ choice: "AI", probabilities: partial }).success).toBeFalsy();
  });

  it("rejects a choice outside the fixed categories", () => {
    expect(fullAnswer.safeParse({ choice: "料理", probabilities }).success).toBeFalsy();
  });
});
