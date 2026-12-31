import { getRouteApi } from "@tanstack/react-router";
import type { ArticleId } from "#/shared/api";
import { judgeArticles, loadCheckPage, recategorizeArticles } from "../api/category-check";
import type { CheckArticle, CheckRow } from "../model/check";
import { toCsv } from "../model/csv";
import { CategoryCheckView } from "./category-check-view";
import type { Period } from "./category-check-view";

const route = getRouteApi("/_shell/_admin/admin/articles/category-check");

// clef は 1 分に 500 回までで、10 件ずつなら 400 回に収まる (specs/037 research R2)
const JUDGE_INTERVAL_MS = 1500;

const loadAll = async (period: Period) => {
  const articles: CheckArticle[] = [];
  let cursor: ArticleId | undefined;
  do {
    // oxlint-disable-next-line no-await-in-loop -- 続きの位置は前の応答で決まる
    const page = await loadCheckPage({ data: { ...period, cursor } });
    articles.push(...page.items);
    cursor = page.next;
  } while (cursor !== undefined);
  return articles;
};

const judge = async (articles: CheckArticle[]) => {
  // 送る前に待つと、待つ間に画面を離れても 1 回分を送ってしまう
  const [answers] = await Promise.all([
    judgeArticles({ data: { articles: articles.map(({ url, title }) => ({ url, title })) } }),
    // oxlint-disable-next-line promise/avoid-new -- setTimeout を待つ標準の API がブラウザにない
    new Promise((resolve) => {
      setTimeout(resolve, JUDGE_INTERVAL_MS);
    }),
  ]);
  return answers;
};

const download = (rows: CheckRow[], threshold: number) => {
  const url = URL.createObjectURL(new Blob([toCsv(rows, threshold)], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "category-check.csv";
  link.click();
  URL.revokeObjectURL(url);
};

export const CategoryCheckPage = () => (
  <CategoryCheckView
    initialPeriod={route.useLoaderData()}
    onApply={async (items) => await recategorizeArticles({ data: { items } })}
    onDownload={download}
    onJudge={judge}
    onLoad={loadAll}
  />
);
