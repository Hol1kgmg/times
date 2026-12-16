import { z } from "zod";
import type { Digest } from "#/shared/api";
import type { ArticleHit } from "#/shared/lib/find-articles";
import { findArticles, findArticlesInput } from "#/shared/lib/find-articles";
import type { PromptAvailability, PromptSession } from "#/shared/lib/prompt-api";
import {
  candidateKey,
  PICKS_MAX,
  REASON_MAX,
  keywordsAnswer,
  keywordsConstraint,
  keywordsPrompt,
  picksAnswer,
  picksConstraint,
  picksPrompt,
} from "./ask-prompt";

export const QUESTION_MAX = 500;
const CANDIDATE_MAX = 20;

export const question = z.string().trim().min(1).max(QUESTION_MAX);

export interface Recommendation {
  article: ArticleHit;
  reason: string;
}

const pickRecommendations = (
  candidates: ArticleHit[],
  picks: z.infer<typeof picksAnswer>["picks"],
): Recommendation[] => {
  const byKey = new Map(candidates.map((c, i) => [candidateKey(i), c]));
  const picked = new Set<string>();
  return picks
    .flatMap(({ key, reason }) => {
      const article = byKey.get(key);
      if (article === undefined || picked.has(key)) {
        return [];
      }
      picked.add(key);
      return [{ article, reason: reason.slice(0, REASON_MAX) }];
    })
    .slice(0, PICKS_MAX);
};

const answerOf = async <S extends z.ZodType>(
  session: PromptSession,
  input: string,
  constraint: Record<string, unknown>,
  schema: S,
  signal: AbortSignal,
): Promise<z.infer<S>> =>
  schema.parse(JSON.parse(await session.prompt(input, { responseConstraint: constraint, signal })));

export const ask = async (
  base: PromptSession,
  text: string,
  digests: Digest[],
  signal: AbortSignal,
): Promise<Recommendation[]> => {
  const q = question.parse(text);
  const session = await base.clone({ signal });
  try {
    const { keywords } = await answerOf(
      session,
      keywordsPrompt(q),
      keywordsConstraint,
      keywordsAnswer,
      signal,
    );
    // 制約は空白だけの語を止めないので、空白だけなら当たる記事がないのと同じに扱う
    const input = findArticlesInput.safeParse({ keywords, limit: CANDIDATE_MAX });
    const articles = input.success ? findArticles(digests, input.data).articles : [];
    if (articles.length === 0) {
      return [];
    }
    const { picks } = await answerOf(
      session,
      picksPrompt(q, articles),
      picksConstraint(articles),
      picksAnswer,
      signal,
    );
    return pickRecommendations(articles, picks);
  } finally {
    session.destroy();
  }
};

export type AskState =
  | { kind: "checking" }
  | { kind: "unavailable" }
  | { kind: "downloadable" }
  | { kind: "downloading"; progress: number | undefined }
  | { kind: "ready" }
  | { kind: "thinking"; preparing: boolean }
  | { kind: "error"; during: "download" | "ask" };

const states = {
  unavailable: { kind: "unavailable" },
  downloadable: { kind: "downloadable" },
  downloading: { kind: "downloading", progress: undefined },
  available: { kind: "ready" },
} as const satisfies Record<PromptAvailability, AskState>;

export const stateOf = (availability: PromptAvailability): AskState => states[availability];
