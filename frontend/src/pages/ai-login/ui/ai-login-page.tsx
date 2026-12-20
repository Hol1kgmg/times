import { useSessionTools } from "../model/session-tools";
import styles from "./ai-login-page.module.css";

export const AiLoginPage = () => {
  useSessionTools();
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
