import { getRouteApi, useBlocker } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  addTransitionType,
  startTransition,
  useEffect,
  useCallback,
  useId,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "react-aria-components";
import { category } from "#/shared/api";
import { toast } from "#/shared/ui/toast";
import type { DigestContent, DigestStatus } from "#/shared/api";
import { createDigest } from "../api/create-digest";
import type { Rejection } from "../api/rejection-of";
import { updateDigest } from "../api/update-digest";
import {
  addRepost,
  applyAction,
  blockers,
  canLink,
  canMakeChild,
  canUnlist,
  changedUrl,
  boxOf,
  draftCount,
  editLink,
  emptyBoard,
  fromDigest,
  hasDrafts,
  hasFetchingTitle,
  hasUnsettledSlash,
  linkBlock,
  linkToParent,
  makeChild,
  MAX_DRAFTS,
  moveChild,
  parentAfterListing,
  remove,
  revert,
  swapTitle,
  setListed,
  successorOf,
  toggleHot,
  toNewDigest,
  toPreview,
  unhide,
  unlinkParent,
  unmakeChild,
  UNSORTED,
} from "../model/board";
import type { Blocker, Board, BoardAction, BoardState, BoxId, Rejected } from "../model/board";
import { useAddUrl } from "../model/add-url";
import { useArticleTools } from "../model/article-tools";
import { saveRejectionOf } from "../model/row-rejection";
import type { DateRejection } from "../model/row-rejection";
import { AiSortingStatus } from "./ai-sorting-status";
import { BoardDragDrop } from "./board-drag-drop";
import { Box } from "./box";
import { DateField } from "./date-field";
import { DraftCard } from "./draft-card";
import { failureMessage } from "#/shared/lib/failure-message";
import type { CardActions } from "./draft-card";
import { PreviewDialog } from "./preview-dialog";
import { RepostAdd, RepostPicker } from "./repost-picker";
import { SaveSplitButton } from "./save-split-button";
import { TodayTakenDialog } from "./today-taken-dialog";
import type { SaveAction } from "./save-split-button";
import { UrlAddForm } from "./url-add-form";
import styles from "./digest-editor-page.module.css";

// toISOString は UTC 日付になり JST の 0〜9 時に前日を返す。sv-SE ロケールはローカル日付を YYYY-MM-DD で出す
const today = () => new Date().toLocaleDateString("sv-SE");
// 購読元はないので解除も何もしない
const noop = () => {
  /* 何もしない */
};
const subscribeNever = () => noop;

// メニューを開いたボタンが組み替えで消えると、RAC の Menu はフォーカスを戻す先がなく body に落ちる
const focusOn = (to: { draft: string } | { box: BoxId } | null, scroll = false) => {
  // メニューが閉じてフォーカスを戻し終えてから移す
  requestAnimationFrame(() => {
    const el =
      to === null
        ? null
        : document.querySelector<HTMLElement>(
            "draft" in to
              ? `[data-draft-id="${CSS.escape(to.draft)}"] > div [data-card-menu]`
              : `[data-box="${CSS.escape(to.box)}"] button`,
          );
    el?.focus();
    // 移った先が画面の外の枠だと、カードが消えたように見える
    if (scroll) {
      el?.scrollIntoView({ block: "center" });
    }
  });
};

const rejectedOf = (next: Board | Rejected) => (typeof next === "string" ? next : null);

const blockerText = (b: Blocker) => {
  switch (b.kind) {
    case "empty": {
      return "カテゴリに記事を入れると登録できます";
    }
    case "unsorted": {
      return `未分類が ${b.count} 件残ってます`;
    }
    case "untitled": {
      return `タイトルが空の記事が ${b.ids.length} 件あります`;
    }
    case "limit": {
      return `記事が ${b.count} 件あります。${MAX_DRAFTS} 件までに減らしてください`;
    }
    default: {
      return b satisfies never;
    }
  }
};

interface FormProps<S extends DigestStatus> {
  heading: string;
  initialDate?: string;
  initialBoard: Board;
  // 先頭が既定。▼ で選んでも保存はせず、主ボタンの中身を替えるだけにして押し間違いで公開しないようにする
  saveActions: readonly [SaveAction<S>, ...SaveAction<S>[]];
  submitLabel: string;
  leaveMessage: string;
  save: (entry: DigestContent, status: S) => Promise<Rejection | undefined>;
  isDirty: (entry: DigestContent, board: Board) => boolean;
  taken: ReadonlySet<string>;
}

const DigestForm = <S extends DigestStatus>({
  heading,
  initialDate,
  initialBoard,
  saveActions,
  submitLabel,
  leaveMessage,
  save,
  isDirty,
  taken,
}: FormProps<S>) => {
  // SSR のサーバー TZ とブラウザの日付がずれると hydration 不一致になるので、既定値はクライアントでだけ決める
  const defaultDate = useSyncExternalStore(subscribeNever, today, () => "");
  const [editedDate, setEditedDate] = useState<string>();
  const entryDate = editedDate ?? initialDate ?? defaultDate;
  // ドラッグ・削除・エージェントのどれで動いても、子のない再掲載を元のカテゴリに留める。
  // ドラッグの途中で戻すと dnd-kit の並びとずれるので、途中の並びだけはそのまま置き、終わりで戻す
  const [board, show] = useReducer((_: Board, next: Board) => next, initialBoard);
  // updater を描画まで遅らせると、当てた結果 (断られたか) を呼んだ側が知れないので、その場で当てる
  const latest = useRef<BoardState>({ board: initialBoard, dragging: false });
  const setBoard = useCallback((action: BoardAction) => {
    latest.current = applyAction(latest.current, action);
    show(latest.current.board);
  }, []);
  // URL を続けて足すと推定が重なるので、件数で持つ
  const [suggesting, setSuggesting] = useState(0);
  // エージェントは取得の途中でも続けて足せるので、件数で持つ
  const [addingCount, setAddingCount] = useState(0);
  const adding = addingCount > 0;
  const [submitting, setSubmitting] = useState(false);
  // 直前に断られた理由ごとの URL。外すか直せば印も消え、断られるたびに入れ替える
  const [rowRejection, setRowRejection] = useState<
    Pick<CardActions, "registered" | "converted" | "unavailable">
  >({ registered: new Set(), converted: new Set(), unavailable: new Set() });
  const { registered, converted, unavailable } = rowRejection;
  // 日付で断られた理由。日付を変えれば印も消える
  const [dateRejection, setDateRejection] = useState<{
    entryDate: string;
    reason: DateRejection;
  }>();
  const [previewing, setPreviewing] = useState(false);
  const [linking, setLinking] = useState<string>();
  const blockersId = useId();
  const header = useRef<HTMLElement>(null);
  useArticleTools({ board, setBoard, setSuggesting, setAdding: setAddingCount });
  const { recheck } = useAddUrl(setBoard, setSuggesting);

  // 登録できない理由とエラーで高さが変わるので、下の面を留める位置を CSS だけでは決められない
  useEffect(() => {
    const el = header.current;
    const observer = new ResizeObserver(() => {
      el?.parentElement?.style.setProperty("--page-header-height", `${el.offsetHeight}px`);
    });
    if (el !== null) {
      observer.observe(el);
    }
    return () => {
      observer.disconnect();
    };
  }, []);

  const entry = toNewDigest(board, entryDate);
  const dirty = isDirty(entry, board) && !submitting;
  const dateError =
    entryDate !== "" && entryDate === dateRejection?.entryDate ? dateRejection.reason : undefined;
  useBlocker({
    // oxlint-disable-next-line eslint/no-alert -- 確認はこの画面の 2 か所だけで、管理者 1 名の画面なので専用のダイアログは作らない
    shouldBlockFn: () => !window.confirm(leaveMessage),
    enableBeforeUnload: dirty,
    disabled: !dirty,
  });

  const follow = (next: Board, id: string) => {
    focusOn({ draft: id }, boxOf(next, id) !== boxOf(board, id));
  };
  // 選んだ後もピッカーはフェードアウトの間開いていて、閉じきる前に移しても中へ引き戻される
  const afterPick = useRef<() => void>(undefined);

  const update = (f: (b: Board) => Board | Rejected): Board | Rejected => {
    const next = f(latest.current.board);
    if (typeof next === "string") {
      return next;
    }
    setBoard(() => next);
    return latest.current.board;
  };

  const updateLink = (id: string, f: (b: Board) => Board | Rejected) => {
    const before = latest.current.board;
    const next = update(f);
    const url = typeof next === "string" ? undefined : changedUrl(before, next, id);
    if (url !== undefined) {
      void recheck(id, url);
    }
    return next;
  };

  const actions: CardActions = {
    atLimit: draftCount(board) >= MAX_DRAFTS,
    submitting,
    registered,
    converted,
    unavailable,
    edit: (id, next) => rejectedOf(updateLink(id, (b) => editLink(b, id, next))),
    revert: (id) => {
      updateLink(id, (b) => revert(b, id));
    },
    swapTitle: (id, back) => {
      startTransition(() => {
        const type = back ? "title-switch-back" : "title-switch";
        addTransitionType(type);
        // type は遷移全体に付くので、押した行だけ滑らせるには行の id を足す
        addTransitionType(`${type}:${id}`);
        update((b) => swapTitle(b, id));
      });
    },
    toggleHot: (id) => {
      update((b) => toggleHot(b, id));
    },
    remove: (id, childCount) => {
      const message = `関連記事 ${childCount} 件も消えます。削除しますか？`;
      // oxlint-disable-next-line eslint/no-alert -- 上の useBlocker と同じ理由
      if (childCount === 0 || window.confirm(message)) {
        const next = update((b) => remove(b, id));
        if (typeof next !== "string") {
          focusOn(successorOf(board, next, id));
        }
      }
    },
    canMakeChild: (id) => canMakeChild(board, id),
    makeChild: (id) => {
      update((b) => makeChild(b, id));
      focusOn({ draft: id });
    },
    unmakeChild: (parentId, childId) => {
      if (rejectedOf(update((b) => unmakeChild(b, parentId, childId))) === null) {
        focusOn({ draft: childId });
      }
    },
    moveChild: (parentId, childId, step) => {
      update((b) => moveChild(b, parentId, childId, step));
    },
    unhide: (id) => {
      update((b) => unhide(b, id));
    },
    canLink: (id) => entryDate !== "" && canLink(board, id),
    startLink: setLinking,
    unlink: (id) => {
      const next = update((b) => unlinkParent(b, id));
      if (typeof next !== "string") {
        focusOn(successorOf(board, next, id));
      }
    },
    canUnlist: (id) => canUnlist(board, id),
    setListed: (id, listed) => {
      const next = update((b) => setListed(b, id, listed));
      if (typeof next !== "string") {
        const to = parentAfterListing(next, board, id, listed);
        focusOn({ draft: to }, boxOf(next, to) !== boxOf(board, id));
      }
    },
  };

  const onSubmit = async (status: S) => {
    setSubmitting(true);
    try {
      // navigate は呼ばない。成功時はサーバー関数が redirect を投げ、Router が遷移する
      const rejected = await save(entry, status);
      // useServerFn は redirect を遷移に替え、遷移し終えると undefined を返す
      if (rejected === undefined) {
        toast.success(`${submitLabel}しました`);
        return;
      }
      const { message, rows, board: fix, date } = saveRejectionOf(rejected, initialBoard);
      if (rows !== undefined) {
        setRowRejection(rows);
      }
      if (fix !== undefined) {
        setBoard(fix);
      }
      if (date !== undefined) {
        setDateRejection({ entryDate: entry.entryDate, reason: date });
      }
      toast.error(message);
      setSubmitting(false);
    } catch (error) {
      toast.error(failureMessage(error, submitLabel));
      setSubmitting(false);
    }
  };

  const reasons = blockers(board);
  const cannotSave =
    reasons.length > 0 || adding || hasUnsettledSlash(board) || submitting || entryDate === "";
  const renderBox = (box: BoxId) => (
    <Box key={box} count={board[box].length} id={box}>
      {board[box].map((draft, i) => (
        <DraftCard key={draft.id} actions={actions} box={box} draft={draft} index={i} />
      ))}
    </Box>
  );

  return (
    <div className={styles.page}>
      <header ref={header} className={styles.header}>
        <div className={styles.title}>
          <h1 className={styles.heading}>{heading}</h1>
          <DateField
            invalid={dateError !== undefined}
            taken={taken}
            value={entryDate}
            onChange={setEditedDate}
          />
          <AiSortingStatus active={suggesting > 0} />
          {/* カードごと出し入れすると読み上げが届かないので、場所を常に置く */}
          <output className="sr-only">{hasFetchingTitle(board) && "タイトルを取得中"}</output>
        </div>
        <div className={styles.submit}>
          <div className={styles.messages}>
            {reasons.length > 0 && (
              <p className={styles.message} id={blockersId}>
                {reasons.map(blockerText).join("。")}
              </p>
            )}
          </div>
          <Button
            className={styles.button}
            isDisabled={entry.articles.length === 0 || entryDate === ""}
            onPress={() => {
              setPreviewing(true);
            }}
          >
            プレビュー
          </Button>
          <SaveSplitButton
            describedBy={reasons.length > 0 ? blockersId : undefined}
            disabled={cannotSave}
            saveActions={saveActions}
            submitLabel={submitLabel}
            onSave={(status) => {
              void onSubmit(status);
            }}
          />
        </div>
      </header>
      {editedDate === undefined && initialDate === undefined && taken.has(defaultDate) && (
        <TodayTakenDialog
          date={defaultDate}
          onClose={() => {
            setEditedDate("");
          }}
        />
      )}
      {linking !== undefined && (
        <RepostPicker
          block={linkBlock}
          board={board}
          entryDate={entryDate}
          heading="掲載済みの記事に紐付ける"
          onClose={() => {
            setLinking(undefined);
            afterPick.current?.();
            afterPick.current = undefined;
          }}
          onPick={(c) => {
            const parentId = crypto.randomUUID();
            const next = update((b) => linkToParent(b, linking, c, parentId));
            afterPick.current = () => {
              if (typeof next !== "string") {
                follow(next, linking);
              }
            };
          }}
        />
      )}
      {previewing && (
        <PreviewDialog
          digest={toPreview(board, entryDate)}
          onClose={() => {
            setPreviewing(false);
          }}
        />
      )}
      <BoardDragDrop
        board={board}
        onChange={setBoard}
        onDrag={(dragging) => {
          setBoard({ dragging });
        }}
      >
        <div className={styles.collect}>
          <UrlAddForm
            setAdding={setAddingCount}
            setBoard={setBoard}
            setSuggesting={setSuggesting}
            update={update}
          />
          <RepostAdd
            atLimit={actions.atLimit}
            board={board}
            entryDate={entryDate}
            onPick={(c) => {
              const id = crypto.randomUUID();
              update((b) => addRepost(b, c, id));
            }}
          />
          {renderBox(UNSORTED)}
        </div>
        <div className={styles.shelf}>{category.options.map(renderBox)}</div>
      </BoardDragDrop>
    </div>
  );
};

// 下書きへは戻せないので、公開した後のメニューに下書きを出さない (specs/006 FR-008)
const editActions = {
  draft: [
    { label: "下書きのまま保存", status: "draft" },
    { label: "公開して保存", status: "published" },
    { label: "非公開にして保存", status: "private" },
  ],
  published: [
    { label: "公開のまま保存", status: "published" },
    { label: "非公開にして保存", status: "private" },
  ],
  private: [
    { label: "非公開のまま保存", status: "private" },
    { label: "公開して保存", status: "published" },
  ],
} as const satisfies Record<
  DigestStatus,
  readonly [SaveAction<DigestStatus>, ...SaveAction<DigestStatus>[]]
>;

const newRoute = getRouteApi("/_shell/_admin/admin/digests/new");

export const DigestNewPage = () => {
  const { digests } = newRoute.useLoaderData();
  const create = useServerFn(createDigest);
  return (
    <DigestForm
      heading="記事を登録"
      initialBoard={emptyBoard()}
      isDirty={(_, board) => hasDrafts(board)}
      leaveMessage="登録してない記事があります。このページを離れますか？"
      save={async (entry, status) => await create({ data: { ...entry, status } })}
      saveActions={[
        { label: "下書きで登録", status: "draft" },
        { label: "公開して登録", status: "published" },
      ]}
      submitLabel="登録"
      taken={new Set(digests.map((d) => d.entryDate))}
    />
  );
};

const editRoute = getRouteApi("/_shell/_admin/admin/digests/$date/edit");

export const DigestEditPage = () => {
  const { digest, list } = editRoute.useLoaderData();
  const update = useServerFn(updateDigest);
  // 編集中の Digest 自身の日付は、そのまま保存できるので選べるようにする
  const taken = new Set(list.digests.map((d) => d.entryDate).filter((d) => d !== digest.entryDate));
  const saved = JSON.stringify(toNewDigest(fromDigest(digest), digest.entryDate));
  return (
    // 別の日付の編集画面へ移っても同じ component が使い回されるので、state を Digest ごとに作り直す
    <DigestForm
      key={digest.id}
      heading="記事を編集"
      initialBoard={fromDigest(digest)}
      initialDate={digest.entryDate}
      isDirty={(entry) => JSON.stringify(entry) !== saved}
      leaveMessage="保存してない変更があります。このページを離れますか？"
      save={async (entry, status) =>
        await update({
          data: {
            date: digest.entryDate,
            // 変えないときは送らず、backend に今のステータスを保たせる (draft は送れない)
            digest: status === digest.status || status === "draft" ? entry : { ...entry, status },
          },
        })
      }
      saveActions={editActions[digest.status]}
      submitLabel="保存"
      taken={taken}
    />
  );
};
