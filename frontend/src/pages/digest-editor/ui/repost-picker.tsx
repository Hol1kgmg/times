import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button, ListBox, ListBoxItem } from "react-aria-components";
import { listRepostCandidates } from "#/shared/api";
import { formatEntryDate } from "#/shared/lib/entry-date";
import { Favicon } from "#/shared/ui/favicon";
import { SearchModal } from "#/shared/ui/search-modal";
import search from "#/shared/ui/search-modal.module.css";
import { repostAddBlock } from "../model/board";
import { failureMessage } from "#/shared/lib/failure-message";
import type { Board, LinkBlock, RepostCandidate } from "../model/board";
import styles from "./repost-picker.module.css";
import { resultText } from "#/shared/lib/result-text";
import { toast } from "#/shared/ui/toast";

const blockText = {
  "not-before": "この日より前に公開されてないので選べません",
  "on-board": "もう載ってるので選べません",
  "has-parent": "関連記事なので親にできません",
  full: "関連記事がいっぱいなので選べません",
  limit: "記事がいっぱいなので選べません",
} as const satisfies Record<NonNullable<LinkBlock> | "limit", string>;

const label = (c: RepostCandidate) => (c.title === "" ? new URL(c.url).hostname : c.title);

const Candidate = ({ c, block }: { c: RepostCandidate; block: keyof typeof blockText | null }) => (
  <>
    {c.parent !== undefined && (
      <span className={styles.parent}>
        <Favicon className={styles.parentFavicon} url={c.parent.url} />
        <span className={search.ellipsis}>{c.parent.title}</span>
      </span>
    )}
    <span className={search.titleLine}>
      <Favicon url={c.url} />
      <span className={search.title}>{label(c)}</span>
      {block !== null && (
        <>
          <span aria-hidden className={styles.dot} />
          <span className={search.srOnly}>{blockText[block]}</span>
        </>
      )}
    </span>
    <span className={search.meta}>
      <span className={search.ellipsis}>{c.url}</span>
      <span className={search.metaRest}>
        {` · ${c.category} · ${formatEntryDate(c.firstPublishedOn)}に初掲載`}
      </span>
    </span>
  </>
);

export const RepostPicker = ({
  heading = "過去の記事から追加",
  block: blockOf = repostAddBlock,
  board,
  entryDate,
  onPick,
  onClose,
}: {
  heading?: string;
  block?: (board: Board, candidate: RepostCandidate, entryDate: string) => LinkBlock | "limit";
  board: Board;
  entryDate: string;
  onPick: (candidate: RepostCandidate) => void;
  onClose: () => void;
}) => {
  const list = useServerFn(listRepostCandidates);
  const [candidates, setCandidates] = useState<RepostCandidate[]>();
  const [searching, setSearching] = useState(false);

  const onSearch = async (q: string) => {
    setSearching(true);
    try {
      const result = await list({ data: { q } });
      setCandidates(result.articles);
    } catch (error_) {
      setCandidates(undefined);
      toast.error(failureMessage(error_, "検索"));
    }
    setSearching(false);
  };

  return (
    <SearchModal
      heading={heading}
      label="タイトルか URL"
      message={resultText(candidates)}
      searching={searching}
      onClose={onClose}
      onSubmit={(q) => {
        void onSearch(q);
      }}
    >
      {(close) =>
        candidates !== undefined &&
        candidates.length > 0 && (
          // disabledKeys は矢印キーでも飛ばされるので使わず、選べない行は押しても何もしない (adr/frontend/0008)
          // 項目は候補ごとに覚えられて作り直されないので、選べるかの判定を今のボードで引き直させる
          <ListBox
            aria-label="候補"
            className={search.list}
            dependencies={[board]}
            items={candidates}
          >
            {(c) => {
              const block = blockOf(board, c, entryDate);
              return (
                <ListBoxItem
                  className={search.item}
                  data-blocked={block === null ? undefined : ""}
                  textValue={label(c)}
                  onAction={
                    block === null
                      ? () => {
                          onPick(c);
                          close();
                        }
                      : undefined
                  }
                >
                  <Candidate block={block} c={c} />
                </ListBoxItem>
              );
            }}
          </ListBox>
        )
      }
    </SearchModal>
  );
};

export const RepostAdd = ({
  board,
  entryDate,
  atLimit,
  onPick,
}: {
  board: Board;
  entryDate: string;
  atLimit: boolean;
  onPick: (candidate: RepostCandidate) => void;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* 選べるかの判定に日付が要る (specs/022 FR-002) */}
      <Button
        className={search.button}
        isDisabled={entryDate === "" || atLimit}
        onPress={() => {
          setOpen(true);
        }}
      >
        過去の記事から追加
      </Button>
      {open && (
        <RepostPicker
          board={board}
          entryDate={entryDate}
          onClose={() => {
            setOpen(false);
          }}
          onPick={onPick}
        />
      )}
    </>
  );
};
