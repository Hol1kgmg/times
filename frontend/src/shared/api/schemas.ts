import { z } from "zod";
import type { components } from "./openapi.gen";

// backend レスポンスの実行時検証。生成型 (openapi.gen.ts) と乖離したら typecheck で落ちる。
// id はブランド化し、parse を通った値しか entity の id として扱えないようにする (adr/frontend/0001)

type Schemas = components["schemas"];

const DigestIdBrand = Symbol("DigestId");
const ArticleIdBrand = Symbol("ArticleId");
export const digestId = z.uuid().brand<typeof DigestIdBrand>();
export const articleId = z.uuid().brand<typeof ArticleIdBrand>();

export const category = z.enum([
  "セキュリティ",
  "開発技術",
  "デザイン",
  "AI",
  "チーム・キャリア",
  "面白そうなツール・サービス",
  "その他",
]) satisfies z.ZodType<Schemas["Category"]>;

// ponytail: 本番の 000020 が済むまで旧名が届く。済んだら storedCategory ごと消す
const storedCategory = z.preprocess((v) => (v === "UIデザイン" ? "デザイン" : v), category);

export const digestStatus = z.enum(["draft", "published", "private"]) satisfies z.ZodType<
  Schemas["DigestStatus"]
>;

// children を持たない型にすることで孫が作れない (親子 2 階層まで)
export const childArticle = z.object({
  id: articleId,
  category: storedCategory,
  hot: z.boolean(),
  repost: z.boolean(),
  hidden: z.boolean(),
  originalStatus: digestStatus,
  title: z.string(),
  url: z.url(),
  description: z.string().optional(),
}) satisfies z.ZodType<Schemas["ChildArticle"]>;

const articleBase = z.object({
  id: articleId,
  category: storedCategory,
  hot: z.boolean(),
  repost: z.boolean(),
  hidden: z.boolean(),
  listed: z.boolean(),
  originalStatus: digestStatus,
  originalCategory: storedCategory.optional(),
  children: childArticle.array(),
});

export const visibleArticle = articleBase.extend({
  concealed: z.undefined().optional(),
  title: z.string(),
  url: z.url(),
  description: z.string().optional(),
  firstPublishedOn: z.iso.date().optional(),
});

// 公開ページで表示しない記事の場所。中身は backend が返さない
const concealedArticle = articleBase.extend({ concealed: z.literal(true) });

export const article = z.union([concealedArticle, visibleArticle]) satisfies z.ZodType<
  Schemas["Article"]
>;

export const digest = z.object({
  id: digestId,
  entryDate: z.iso.date(),
  status: digestStatus,
  articles: article.array(),
}) satisfies z.ZodType<Schemas["Digest"]>;

export const digestSummary = z.object({
  id: digestId,
  entryDate: z.iso.date(),
  status: digestStatus,
}) satisfies z.ZodType<Schemas["DigestSummary"]>;

export const digestPage = z.object({
  digests: digest.array(),
}) satisfies z.ZodType<Schemas["DigestPage"]>;

export const recentDigestPage = z.object({
  digests: digest.array(),
  since: z.iso.date().optional(),
}) satisfies z.ZodType<Schemas["RecentDigestPage"]>;

export const digestIndex = z.object({
  digests: z
    .object({ id: digestId, entryDate: z.iso.date(), articleCount: z.number().int().min(0) })
    .array(),
  since: z.iso.date().optional(),
}) satisfies z.ZodType<Schemas["DigestIndex"]>;

export const digestList = z.object({
  digests: digestSummary.array(),
}) satisfies z.ZodType<Schemas["DigestList"]>;

const domainCount = z.object({
  host: z.string().min(1),
  count: z.number().int().min(1),
}) satisfies z.ZodType<Schemas["DomainCount"]>;

export const domainList = z.object({
  domains: domainCount.array(),
}) satisfies z.ZodType<Schemas["DomainList"]>;

export const articleSearchHit = z.object({
  id: articleId,
  url: z.url(),
  title: z.string(),
  category: storedCategory,
  parent: z.object({ url: z.url(), title: z.string() }).optional(),
  firstPublishedOn: z.iso.date(),
  repostedOn: z.iso.date().array(),
  hotOn: z.iso.date().array(),
}) satisfies z.ZodType<Schemas["ArticleSearchHit"]>;

// articles.sql の SearchArticles の LIMIT と同じ
export const ARTICLE_SEARCH_LIMIT = 50;

export const articleSearchResult = z.object({
  articles: articleSearchHit.array(),
}) satisfies z.ZodType<Schemas["ArticleSearchResult"]>;

export const repostCandidate = articleSearchHit.pick({
  id: true,
  url: true,
  title: true,
  category: true,
  parent: true,
  firstPublishedOn: true,
}) satisfies z.ZodType<Schemas["RepostCandidate"]>;

export const repostCandidateList = z.object({
  articles: repostCandidate.array(),
}) satisfies z.ZodType<Schemas["RepostCandidateList"]>;

// 登録フォームの入力。境界値は openapi.yaml の NewDigest / NewArticle と同じにする
// href にそのまま出るので javascript: 等を弾く (openapi.yaml の pattern と同じ)
const articleUrl = z.url({ protocol: /^https?$/u }).max(2000);

export const newChildArticle = z.object({
  // macOS 由来の NFD の濁点は Klee One Fixed に無く、その字だけ端末のフォントになる (issue #83)
  title: z.string().trim().normalize("NFC").min(1).max(300),
  url: articleUrl,
  // openapi.yaml の default: false で生成型は必須になるので、省略を false に埋めて型を合わせる
  hot: z.boolean().default(false),
}) satisfies z.ZodType<Schemas["NewChildArticle"]>;

const repostChildArticle = z.object({
  repostOf: articleUrl,
  hot: z.boolean().default(false),
}) satisfies z.ZodType<Schemas["RepostChildArticle"]>;

const childEntry = z.union([newChildArticle, repostChildArticle]) satisfies z.ZodType<
  Schemas["ChildEntry"]
>;

export const newArticle = newChildArticle.extend({
  category,
  hidden: z.boolean().default(false),
  children: childEntry.array().max(20),
}) satisfies z.ZodType<Schemas["NewArticle"]>;

const repostArticle = z.object({
  repostOf: articleUrl,
  category,
  listed: z.boolean().default(false),
  children: childEntry.array().max(20),
}) satisfies z.ZodType<Schemas["RepostArticle"]>;

const digestEntry = z.union([newArticle, repostArticle]) satisfies z.ZodType<
  Schemas["DigestEntry"]
>;

export const newDigest = z.object({
  entryDate: z.iso.date(),
  articles: digestEntry.array().min(1).max(100),
  // hot と同じく openapi.yaml の default で生成型が必須になるので、省略を埋める
  status: digestStatus.extract(["draft", "published"]).default("draft"),
}) satisfies z.ZodType<Schemas["NewDigest"]>;

// 更新では draft を受けない。下書きへ戻せないことは backend もスキーマで守る (specs/006 research R2)
export const digestUpdate = newDigest.omit({ status: true }).extend({
  status: digestStatus.extract(["published", "private"]).optional(),
}) satisfies z.ZodType<Schemas["DigestUpdate"]>;

const AiAgentIdBrand = Symbol("AiAgentId");
export const aiAgentId = z.uuid().brand<typeof AiAgentIdBrand>();

export const aiRole = z.enum(["operator", "collector", "analyst", "editor"]) satisfies z.ZodType<
  Schemas["AiRole"]
>;

export const aiSessionHours = z.literal([1, 8, 24]) satisfies z.ZodType<Schemas["AiSessionHours"]>;

export const newAiAgent = z.object({
  name: z.string().trim().normalize("NFC").min(1).max(50),
  role: aiRole,
  sessionHours: aiSessionHours,
}) satisfies z.ZodType<Schemas["NewAiAgent"]>;

export const aiAgent = z.object({
  id: aiAgentId,
  name: z.string(),
  role: aiRole,
  revoked: z.boolean(),
  loggedOut: z.boolean(),
  sessionHours: aiSessionHours,
  issuedAt: z.iso.datetime({ offset: true }),
  loggedInAt: z.iso.datetime({ offset: true }).optional(),
  createdBy: z.string(),
}) satisfies z.ZodType<Schemas["AiAgent"]>;

export const aiAgentList = z.object({
  items: aiAgent.array(),
}) satisfies z.ZodType<Schemas["AiAgentList"]>;

export const issuedAiAgent = z.object({
  agent: aiAgent,
  token: z.string().min(1),
}) satisfies z.ZodType<Schemas["IssuedAiAgent"]>;

export const newAiSession = z.object({
  token: z.string().trim().min(1).max(200),
}) satisfies z.ZodType<Schemas["NewAiSession"]>;

export const aiSession = z.object({
  name: z.string(),
  role: aiRole,
  expiresAt: z.iso.datetime({ offset: true }),
}) satisfies z.ZodType<Schemas["AiSession"]>;

export const problem = z.object({
  type: z.enum([
    "about:blank",
    "/problems/validation-failed",
    "/problems/not-found",
    "/problems/unauthorized",
    "/problems/invalid-backend-token",
    "/problems/forbidden",
    "/problems/upstream-failed",
    "/problems/url-already-registered",
    "/problems/digest-already-exists",
    "/problems/future-publish",
    "/problems/repost-unavailable",
    "/problems/parent-has-children",
    "/problems/ai-agent-name-taken",
  ]),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  duplicateUrls: z.string().array().optional(),
  repostable: z
    .object({
      url: z.string(),
      title: z.string(),
      category: storedCategory,
      firstPublishedOn: z.iso.date(),
    })
    .array()
    .optional(),
  hideable: z
    .object({ url: z.string(), title: z.string(), category: storedCategory })
    .array()
    .optional(),
}) satisfies z.ZodType<Schemas["Problem"]>;

export const categoryReviewPage = z.object({
  items: z.object({ id: articleId, title: z.string(), url: z.url() }).array(),
  next: articleId.optional(),
}) satisfies z.ZodType<Schemas["CategoryReviewPage"]>;

export const categoryProposalState = z.enum([
  "ready",
  "blocked",
  "applied",
  "dismissed",
]) satisfies z.ZodType<Schemas["CategoryProposalState"]>;

const proposalBase = z.object({
  articleId,
  title: z.string(),
  url: z.url(),
  from: storedCategory,
  to: storedCategory,
  currentCategory: storedCategory,
  reason: z.string(),
  agentName: z.string(),
  proposedAt: z.iso.datetime({ offset: true }),
});

export const categoryProposal = z.discriminatedUnion("state", [
  proposalBase.extend({
    state: z.literal("ready"),
    placements: z.object({ entryDate: z.iso.date(), repost: z.boolean() }).array(),
    followers: z.string().array(),
  }),
  proposalBase.extend({
    state: z.literal("blocked"),
    blocked: z.discriminatedUnion("reason", [
      z.object({
        reason: z.literal("follows-parent"),
        parent: z.object({ title: z.string(), entryDate: z.iso.date() }),
      }),
      z.object({ reason: z.literal("category-changed") }),
    ]),
  }),
  proposalBase.extend({
    state: z.enum(["applied", "dismissed"]),
    decidedAt: z.iso.datetime({ offset: true }),
  }),
]) satisfies z.ZodType<Schemas["CategoryProposal"]>;

export const categoryProposalList = z.object({
  items: categoryProposal.array(),
  counts: z.record(categoryProposalState, z.number()),
}) satisfies z.ZodType<Schemas["CategoryProposalList"]>;

export const categoryProposalLookup = z.object({
  items: z
    .object({
      articleId,
      title: z.string(),
      url: z.url(),
      state: categoryProposalState,
      from: storedCategory,
      to: storedCategory,
      currentCategory: storedCategory,
      reason: z.string(),
      blockReason: z.enum(["follows-parent", "category-changed"]).optional(),
    })
    .array(),
  missing: articleId.array(),
}) satisfies z.ZodType<Schemas["CategoryProposalLookup"]>;

export const categoryProposalDecision = z.object({
  articleId,
  from: category,
  category,
}) satisfies z.ZodType<Schemas["CategoryProposalDecision"]>;

export const failedCategoryProposal = z.object({
  articleId,
  reason: z.enum(["proposal-changed", "follows-parent", "category-changed", "unexpected"]),
}) satisfies z.ZodType<Schemas["FailedCategoryProposal"]>;

// openapi.yaml の CategoryProposalDecisions の maxItems
export const categoryProposalDecisionLimit = 100;

export const categoryProposalDecisions = categoryProposalDecision
  .array()
  .min(1)
  .max(categoryProposalDecisionLimit) satisfies z.ZodType<
  Schemas["CategoryProposalDecisions"]["items"]
>;

export const appliedCategoryProposals = z.object({
  entryDates: z.iso.date().array(),
  failed: failedCategoryProposal.array(),
}) satisfies z.ZodType<Schemas["AppliedCategoryProposals"]>;

export const dismissedCategoryProposals = z.object({
  failed: failedCategoryProposal.array(),
}) satisfies z.ZodType<Schemas["DismissedCategoryProposals"]>;

export const categoryCheckPage = z.object({
  items: z
    .object({ id: articleId, title: z.string(), url: z.url(), category: storedCategory })
    .array(),
  next: articleId.optional(),
}) satisfies z.ZodType<Schemas["CategoryCheckPage"]>;

// openapi.yaml の CategoryChanges の maxItems
export const categoryChanges = z
  .object({ articleId, from: category, category })
  .array()
  .min(1)
  .max(100) satisfies z.ZodType<Schemas["CategoryChanges"]["items"]>;

export const recategorizedArticles = z.object({
  entryDates: z.iso.date().array(),
  failed: z
    .object({
      articleId,
      reason: z.enum(["not-reviewable", "category-changed", "same-category", "unexpected"]),
    })
    .array(),
}) satisfies z.ZodType<Schemas["RecategorizedArticles"]>;

export type DigestId = z.infer<typeof digestId>;
export type ArticleId = z.infer<typeof articleId>;
export type Category = z.infer<typeof category>;
export type ChildArticle = z.infer<typeof childArticle>;
export type Article = z.infer<typeof article>;
export type VisibleArticle = z.infer<typeof visibleArticle>;
export type Digest = z.infer<typeof digest>;
export type DigestSummary = z.infer<typeof digestSummary>;
export type DigestIndex = z.infer<typeof digestIndex>;
export type DigestStatus = z.infer<typeof digestStatus>;
export type NewChildArticle = z.infer<typeof newChildArticle>;
export type ChildEntry = z.infer<typeof childEntry>;
export type NewArticle = z.infer<typeof newArticle>;
export type RepostArticle = z.infer<typeof repostArticle>;
export type DigestEntry = z.infer<typeof digestEntry>;
export type NewDigest = z.infer<typeof newDigest>;
export type DigestUpdate = z.infer<typeof digestUpdate>;
// プレビューと公開表示はステータスを見ない
export type DigestContent = Omit<NewDigest, "status">;
export type AiRole = z.infer<typeof aiRole>;
export type AiSessionHours = z.infer<typeof aiSessionHours>;
export type AiAgent = z.infer<typeof aiAgent>;
export type AiSession = z.infer<typeof aiSession>;
export type CategoryProposalState = z.infer<typeof categoryProposalState>;
export type CategoryProposal = z.infer<typeof categoryProposal>;
export type CategoryProposalList = z.infer<typeof categoryProposalList>;
export type CategoryProposalDecision = z.infer<typeof categoryProposalDecision>;
export type FailedCategoryProposal = z.infer<typeof failedCategoryProposal>;
export type Problem = z.infer<typeof problem>;
