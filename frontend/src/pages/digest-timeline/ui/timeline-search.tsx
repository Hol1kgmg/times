import { useState } from "react";
import { ListBox, ListBoxItem } from "react-aria-components";
import type { Digest } from "#/shared/api";
import { formatEntryDate } from "#/shared/lib/entry-date";
import { resultText } from "#/shared/lib/result-text";
import { Favicon } from "#/shared/ui/favicon";
import { SearchModal } from "#/shared/ui/search-modal";
import styles from "#/shared/ui/search-modal.module.css";
import { findByTitle } from "../model/timeline";
import type { TitleHit } from "../model/timeline";

export const TimelineSearch = ({
  digests,
  onPick,
  onClose,
}: {
  digests: Digest[];
  onPick: (hit: TitleHit) => void;
  onClose: () => void;
}) => {
  const [hits, setHits] = useState<TitleHit[]>();
  return (
    <SearchModal
      heading="読み込んだ記事を探す"
      label="タイトル"
      message={resultText(hits)}
      onClose={onClose}
      onInput={(q) => {
        setHits(q.trim() === "" ? undefined : findByTitle(digests, q));
      }}
    >
      {(close) =>
        hits !== undefined &&
        hits.length > 0 && (
          <ListBox aria-label="候補" className={styles.list}>
            {hits.map((h) => (
              <ListBoxItem
                key={`${h.entryDate} ${h.url}`}
                className={styles.item}
                id={`${h.entryDate} ${h.url}`}
                textValue={h.title}
                onAction={() => {
                  onPick(h);
                  close();
                }}
              >
                <span className={styles.titleLine}>
                  <Favicon url={h.url} />
                  <span className={styles.title}>{h.title}</span>
                </span>
                <span className={styles.meta}>
                  <span className={styles.ellipsis}>{h.url}</span>
                  <span className={styles.metaRest}>
                    {` · ${h.category} · ${formatEntryDate(h.entryDate)}`}
                  </span>
                </span>
              </ListBoxItem>
            ))}
          </ListBox>
        )
      }
    </SearchModal>
  );
};
