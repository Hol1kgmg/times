import { useAiNavigateTool } from "#/shared/lib/ai-navigate-tool";
import { useProposalTools } from "../model/proposal-tools";
import styles from "./ai-category-proposals-page.module.css";

export const AiCategoryProposalsPage = ({ editor }: { editor: boolean }) => {
  useProposalTools(editor);
  useAiNavigateTool();
  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>カテゴリの変更候補</h1>
      <p className={styles.text}>
        {editor
          ? "編集のロールの AI が、カテゴリの変更候補を保存するためのページです。操作は WebMCP のツールで行うので、人が押すものはありません。"
          : "/ai/login で編集のロールでログインしてください。ログイン済みなら、このページを開き直してください。"}
      </p>
    </div>
  );
};
