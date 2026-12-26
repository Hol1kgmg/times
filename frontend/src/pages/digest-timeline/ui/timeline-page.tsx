import { getRouteApi, useRouteContext } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { Button } from "react-aria-components";
import { flushSync } from "react-dom";
import {
  listPublishedDigests,
  loadAnyLinkPreview,
  loadLinkPreview,
  reportArticleOpen,
  reportAskAi,
  TIMELINE_PAGE_SIZE,
} from "#/shared/api";
import type { AdminViewer } from "#/shared/auth";
import { AiToggle } from "#/shared/ui/ai-toggle";
import { DigestPost } from "#/shared/ui/digest-post";
import { searchIcon } from "#/shared/ui/icons/search";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { toast } from "#/shared/ui/toast";
import {
  appendNewer,
  noticeMessage,
  openAfterSearch,
  placementAfterSearch,
  prependOlder,
  startTimeline,
} from "../model/timeline";
import type { Timeline, TitleHit } from "../model/timeline";
import { useTimelineTools } from "../model/timeline-tools";
import { TimelineSearch } from "./timeline-search";
import styles from "./timeline-page.module.css";

const route = getRouteApi("/_shell/timeline");

// トグルは日付ごとに置くが、状態はページの全日付で共有する
const AiShown = createContext<readonly [boolean, (shown: boolean) => void] | undefined>(undefined);

const SharedAiToggle = () => {
  const state = use(AiShown);
  if (state === undefined) {
    throw new Error("SharedAiToggle は AiShown の中で使う");
  }
  const [shown, setShown] = state;
  return <AiToggle isSelected={shown} onChange={setShown} />;
};

// 出し入れは .page の data-ai-shown で切り替え、押すたびに全記事行を描き直さない
const aiByPage = { shown: false };

// SSR では文字列にして <script> で流すので、外の変数を参照しない
const scrollToDate = (date: string | null) => {
  const target = date === null ? null : document.querySelector(`#date-${date}`);
  if (target === null) {
    window.scrollTo(0, document.documentElement.scrollHeight);
  } else {
    target.scrollIntoView();
  }
};

const moveTo = ({ entryDate, url }: TitleHit) => {
  const link = document.querySelector<HTMLElement>(
    `#date-${entryDate} a[href="${CSS.escape(url)}"]`,
  );
  link?.focus({ preventScroll: true });
  // 上端に止まる日付のピルと検索ボタンに隠れないよう中ほどへ
  link?.scrollIntoView({ block: "center" });
};

type EdgeStatus = "idle" | "loading" | "error";

// 読み込むたびに見張りを作り直す。作り直した直後の通知で、中身が画面より短ければ続けて読む
const useEdge = (load: () => Promise<void>, done: boolean) => {
  const ref = useRef<HTMLOutputElement>(null);
  const [status, setStatus] = useState<EdgeStatus>("idle");
  const run = useCallback(async () => {
    setStatus("loading");
    try {
      await load();
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }, [load]);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        void run();
      }
    });
    if (status === "idle" && !done && ref.current !== null) {
      observer.observe(ref.current);
    }
    return () => {
      observer.disconnect();
    };
  }, [status, done, run]);
  return { ref, status, run };
};

const Edge = ({ edge, children }: { edge: ReturnType<typeof useEdge>; children?: ReactNode }) => (
  <output
    ref={edge.ref}
    className={styles.edge}
    data-error={edge.status === "error" ? "" : undefined}
  >
    <span>
      {edge.status === "loading" && "読み込み中"}
      {edge.status === "error" && "読み込めませんでした"}
      {children}
    </span>
    <Button
      className={styles.retry}
      onPress={() => {
        void edge.run();
      }}
    >
      再試行
    </Button>
  </output>
);

interface ViewProps {
  first: Timeline;
  date: string | undefined;
  admin: AdminViewer | undefined;
}

// Storybook は Router を載せないので、route の hook を使わない形で描く
// ponytail: 全件を DOM に積む。数百件で重くなったら仮想化する
export const TimelineView = ({ first, date, admin }: ViewProps) => {
  const fetchPage = useServerFn(listPublishedDigests);
  // 公開のプレビューは範囲内の記事に限る。管理者は範囲の外の記事も読むので任意の URL を取る (specs/016 FR-004・FR-011)
  const loadPreview = admin === undefined ? loadLinkPreview : loadAnyLinkPreview;
  const [timeline, setTimeline] = useState(() => startTimeline(first));
  const { digests, olderDone, newerDone } = timeline;
  const [aiShown, setAiShown] = useState(false);
  const ai = useMemo(() => [aiShown, setAiShown] as const, [aiShown]);
  const [searching, setSearching] = useState(false);
  const picked = useRef<TitleHit>(undefined);
  const searched = useRef<TitleHit>(undefined);
  const unopened = useRef<TitleHit>(undefined);
  // 画面内検索を開いていないので picked・searched・unopened に入れない。入れると到達率 (specs/027) が 1 を超えうる
  const show = useCallback((hit: TitleHit) => {
    picked.current = undefined;
    flushSync(() => {
      setSearching(false);
    });
    moveTo(hit);
  }, []);
  useTimelineTools(digests, show);

  const posts = useMemo(
    () =>
      digests.map((d) => (
        <section key={d.id} aria-labelledby={`digest-${d.id}`} id={`date-${d.entryDate}`}>
          <DigestPost
            action={<SharedAiToggle />}
            ai={aiByPage}
            digest={d}
            headingId={`digest-${d.id}`}
            loadPreview={loadPreview}
            stickyDate
            onAsk={(ask) => {
              const placement = placementAfterSearch(searched.current, d.entryDate, ask.url);
              reportAskAi({ ...ask, entryDate: d.entryDate, placement });
            }}
            onOpen={(article) => {
              const opened = openAfterSearch(unopened.current, d.entryDate, article.url);
              unopened.current = opened.unopened;
              const { placement } = opened;
              reportArticleOpen({ ...article, entryDate: d.entryDate, placement });
            }}
          />
        </section>
      )),
    [digests, loadPreview, searched, unopened],
  );

  useLayoutEffect(() => {
    scrollToDate(date ?? null);
  }, [date]);

  const older = useEdge(
    useCallback(async () => {
      const page = await fetchPage({
        data: { before: digests[0]?.entryDate, limit: TIMELINE_PAGE_SIZE },
      });
      const gap = document.documentElement.scrollHeight - window.scrollY;
      flushSync(() => {
        setTimeline((t) => prependOlder(t, page));
      });
      // Safari は overflow-anchor に未対応で、上に足すと読んでいた投稿が下へずれる
      window.scrollTo(0, document.documentElement.scrollHeight - gap);
    }, [digests, fetchPage]),
    olderDone,
  );
  const newer = useEdge(
    useCallback(async () => {
      const page = await fetchPage({
        data: { after: digests.at(-1)?.entryDate, limit: TIMELINE_PAGE_SIZE },
      });
      setTimeline((t) => appendNewer(t, page));
    }, [digests, fetchPage]),
    newerDone,
  );

  if (digests.length === 0) {
    return (
      <div className={styles.page}>
        <p className={styles.empty}>まだ記事がありません</p>
      </div>
    );
  }
  return (
    <div className={styles.page} data-ai-shown={aiShown ? "" : undefined}>
      <div className={styles.searchBar}>
        <Button
          aria-label="読み込んだ記事を探す"
          className={styles.searchButton}
          onPress={() => {
            setSearching(true);
          }}
        >
          <LineIcon d={searchIcon} size={20} />
        </Button>
      </div>
      {searching && (
        <TimelineSearch
          digests={digests}
          onClose={() => {
            // FocusScope が外れる前に移すと引き戻され、rAF で開くボタンへ戻された後だと上端へスクロールが引かれる
            flushSync(() => {
              setSearching(false);
            });
            if (picked.current !== undefined) {
              moveTo(picked.current);
              picked.current = undefined;
            }
          }}
          onPick={(hit) => {
            picked.current = hit;
            searched.current = hit;
            unopened.current = hit;
          }}
        />
      )}
      <Edge edge={older}>
        {/* 範囲より古い Digest があるかは分からないので、遡れないことではなく範囲の決まりを伝える */}
        {olderDone && admin === undefined && "見られるのは最新から 1 か月分です"}
      </Edge>
      <AiShown value={ai}>{posts}</AiShown>
      {!newerDone && <Edge edge={newer} />}
      {/* SSR の HTML は hydration まで先頭で描かれ、古い日付を見せてから飛ぶので、描く前に動かす */}
      <script
        // oxlint-disable-next-line react/no-danger -- 埋めるのは自分の関数と、検証済みの日付だけ
        dangerouslySetInnerHTML={{
          __html: `(${scrollToDate.toString()})(${JSON.stringify(date ?? null)})`,
        }}
      />
    </div>
  );
};

export const TimelinePage = () => {
  const first = route.useLoaderData();
  const search = route.useSearch();
  const unreadable = "unreadable" in search;
  const { viewer } = useRouteContext({ from: "__root__" });

  useEffect(() => {
    const notice = unreadable ? "unreadable" : first.notice;
    if (notice !== undefined) {
      toast.error(noticeMessage[notice]);
    }
  }, [unreadable, first.notice]);

  return <TimelineView admin={viewer.admin} date={search.date} first={first} />;
};
