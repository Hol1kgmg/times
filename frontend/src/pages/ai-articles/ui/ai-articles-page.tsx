import type { AiRole } from "#/shared/api";
import { useAiNavigateTool } from "#/shared/lib/ai-navigate-tool";
import { useArticleTools } from "../model/article-tools";
import { useReviewTools } from "../model/review-tools";
import styles from "./ai-articles-page.module.css";

const textOf = (role?: AiRole) => {
  if (role === "analyst") {
    return "解析のロールの AI が、登録した記事を読むためのページです。操作は WebMCP のツールで行うので、人が押すものはありません。";
  }
  if (role === "editor") {
    return "編集のロールの AI が、カテゴリを見直す記事と、変更候補を読むためのページです。操作は WebMCP のツールで行うので、人が押すものはありません。";
  }
  return "/ai/login で解析か編集のロールでログインしてください。ログイン済みなら、このページを開き直してください。";
};

export const AiArticlesPage = ({ role }: { role?: AiRole }) => {
  useArticleTools(role === "analyst");
  useReviewTools(role === "editor");
  useAiNavigateTool();
  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>登録した記事</h1>
      <p className={styles.text}>{textOf(role)}</p>
    </div>
  );
};
