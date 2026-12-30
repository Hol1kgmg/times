import { useAiNavigateTool } from "#/shared/lib/ai-navigate-tool";
import { useSessionTools } from "../model/session-tools";
import styles from "./ai-login-page.module.css";

export const AiLoginPage = () => {
  useSessionTools();
  useAiNavigateTool();
  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>AI のログイン</h1>
      <p className={styles.text}>
        AI がログインするためのページです。操作は WebMCP
        のツールで行うので、人が押すものはありません。
      </p>
    </div>
  );
};
