import { useArticleTools } from "../model/article-tools";
import styles from "./ai-articles-page.module.css";

export const AiArticlesPage = ({ analyst }: { analyst: boolean }) => {
  useArticleTools(analyst);
  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>登録した記事</h1>
      <p className={styles.text}>
        {analyst
          ? "解析のロールの AI が、登録した記事を読むためのページです。操作は WebMCP のツールで行うので、人が押すものはありません。"
          : "/ai/login で解析のロールでログインしてください。ログイン済みなら、このページを開き直してください。"}
      </p>
    </div>
  );
};
