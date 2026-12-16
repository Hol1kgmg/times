import type { ReactNode } from "react";
import { Button } from "react-aria-components";
import styles from "./ask-home.module.css";

// 状態の文は送る前に読むものなので、入力欄の上に置く。高さは普段から取り、押す先を動かさない
export const AskHome = ({
  status,
  action,
  composer,
  history,
}: {
  status: string;
  action?: { label: string; onPress: () => void };
  composer: ReactNode;
  history: ReactNode;
}) => (
  <div className={styles.page}>
    <section className={styles.start}>
      <h1 className={styles.heading}>探している記事を ask AI と探す</h1>
      <div className={styles.status}>
        <output className={styles.statusText}>{status}</output>
        {action !== undefined && (
          <Button
            className={styles.action}
            onPress={() => {
              action.onPress();
            }}
          >
            {action.label}
          </Button>
        )}
      </div>
      {composer}
    </section>
    <section aria-label="履歴" className={styles.history}>
      {history}
    </section>
  </div>
);
