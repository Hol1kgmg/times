import { z } from "zod";
import { categoryFromAnswer, choiceAnswer } from "./category-answer";
import { categoryCriteria } from "./category-criteria.server";
import type { Category } from "./schemas";
import { workersAi } from "./workers-ai.server";

const answers = z.object({ answers: z.object({ category: choiceAnswer }) });

export const suggestCategoryWithAi = async (article: {
  url: string;
  title: string;
}): Promise<Category | null> => {
  const ai = await workersAi();
  if (ai === null) {
    return null;
  }
  const res = await ai.run("@cf/cloudflare/clef", {
    model: "clef",
    state: article,
    questions: {
      category: {
        type: "choice",
        ...categoryCriteria,
      },
    },
  });
  const answer = answers.parse(res).answers.category;
  // 確率は応答に含めないので、未分類になった理由は Workers Logs でしか追えない
  console.log({
    suggestCategory: article.url,
    choice: answer.choice,
    probabilities: answer.probabilities,
  });
  return categoryFromAnswer(answer);
};
