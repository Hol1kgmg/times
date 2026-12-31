import { z } from "zod";
import { category } from "../src/shared/api/schemas";

const categoryQuestion = z.object({
  state: z.object({ title: z.string() }),
  questions: z.object({ category: z.object({ type: z.literal("choice") }) }),
});

// 登録の e2e が未分類から始められるよう、タイトルに印のある記事だけを判定する
const answerFor = (title: string) => {
  const choice = category.options.find((c) => title.startsWith(`[AI の判定: ${c}]`));
  return {
    type: "choice",
    choice: choice ?? "",
    probabilities: Object.fromEntries(
      category.options.map((c) => [c, choice === undefined ? 0 : Number(c === choice)]),
    ),
    confidence: 1,
  };
};

export const env = {
  AI: {
    // oxlint-disable-next-line require-await -- 本物の AI と同じく Promise で返し、読めない入力も reject にする
    run: async (_model: string, input: unknown) => {
      const { state } = categoryQuestion.parse(input);
      return { answers: { category: answerFor(state.title) } };
    },
  },
};

export const waitUntil = (promise: Promise<unknown>) => {
  void promise;
};
