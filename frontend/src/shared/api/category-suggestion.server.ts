import { z } from "zod";
import { categoryFromAnswer, choiceAnswer } from "./category-answer";
import { categoryCriteria } from "./category-criteria.server";
import type { Category } from "./schemas";
import { workersAi } from "./workers-ai.server";

const answers = z.object({ answers: z.object({ category: choiceAnswer }) });

interface Article {
  url: string;
  title: string;
}

export const askCategory = async ({ url, title }: Article) => {
  const ai = await workersAi();
  if (ai === null) {
    return null;
  }
  const res = await ai.run("@cf/cloudflare/clef", {
    model: "clef",
    state: { url, title },
    questions: {
      category: {
        type: "choice",
        ...categoryCriteria,
      },
    },
  });
  return answers.parse(res).answers.category;
};

export const suggestCategoryWithAi = async (article: Article): Promise<Category | null> => {
  const answer = await askCategory(article);
  if (answer === null) {
    return null;
  }
  // 確率は応答に含めないので、未分類になった理由は Workers Logs でしか追えない
  console.log({
    suggestCategory: article.url,
    choice: answer.choice,
    probabilities: answer.probabilities,
  });
  return categoryFromAnswer(answer);
};
