import { useState } from "react";
import type { ReactNode } from "react";
import { useFocusVisible, useHover } from "react-aria";
import { Link } from "react-aria-components";
import type { ArticleId, ChildArticle, Digest, VisibleArticle } from "#/shared/api";
import type { AskedService } from "#/shared/lib/ai-chat";
import { formatEntryDate } from "#/shared/lib/entry-date";
import { countArticles, groupByCategory } from "#/shared/lib/group-by-category";
import type { LinkPreview } from "#/shared/lib/parse-link-preview";
import { reducedMotion } from "#/shared/lib/reduced-motion";
import { AskAi } from "#/shared/ui/ask-ai";
import { categoryIcons } from "#/shared/ui/category-icons";
import { Favicon } from "#/shared/ui/favicon";
import { Flame } from "#/shared/ui/icons/flame";
import { HotBubble } from "#/shared/ui/icons/hot-bubble";
import { Post } from "#/shared/ui/post";
import { useLinkPreview } from "#/shared/ui/use-link-preview";
import styles from "./digest-post.module.css";

// 取得先は呼び出し側が決める。公開ページは Digest 内の URL に限り、管理画面は任意の URL を取る
type LoadPreview = (url: string) => Promise<LinkPreview | null>;
type Open = (url: string) => void;
// 渡したときだけ AI のアイコンを置く。shown はホバーできない環境でも出すかどうかで、祖先の data-ai-shown でも出せる
interface Ai {
  shown: boolean;
}
type Ask = (url: string, service: AskedService) => void;
type PostChild = Pick<ChildArticle, "title" | "url" | "hot">;
type PostArticle =
  | (Pick<VisibleArticle, "category" | "hot" | "repost" | "title" | "url"> & {
      concealed?: undefined;
      firstPublishedOn?: string | undefined;
      children: PostChild[];
    })
  // 表示しない記事の場所。子は表示する子だけが届く
  | { concealed: true; category: VisibleArticle["category"]; children: PostChild[] };
export interface DraftDigest {
  entryDate: string;
  articles: PostArticle[];
}

const ArticleLink = ({
  article,
  hot = false,
  repost = false,
  thin = false,
  loadPreview,
  open,
  ai,
  ask,
}: {
  article: Pick<ChildArticle, "title" | "url">;
  hot?: boolean;
  repost?: boolean;
  thin?: boolean;
  loadPreview: LoadPreview;
  open?: Open | undefined;
  ai?: Ai | undefined;
  ask?: Ask | undefined;
}) => {
  const { show, dismissed, card } = useLinkPreview({
    url: article.url,
    title: article.title,
    className: styles.preview,
    load: loadPreview,
  });
  const { hoverProps, isHovered } = useHover({});
  const [linkFocused, setLinkFocused] = useState(false);
  const { isFocusVisible } = useFocusVisible();
  // タップでもフォーカスは来るので、動かすのはキーボードのフォーカスだけにする
  const pointed = isHovered || (linkFocused && isFocusVisible);
  return (
    <div className={styles.row}>
      <Favicon className={styles.favicon} url={article.url} />
      <span className={thin ? `${styles.text} ${styles.thin}` : styles.text}>
        {repost && <span className={styles.repostMark}>再掲載</span>}
        {/* リンクとアイコンを 1 つのインラインに入れ、間の隙間と折り返しの先もホバーに含める */}
        <span
          className={styles.zone}
          {...hoverProps}
          data-hovered={isHovered ? "" : undefined}
          // カードは portal なので、カードから戻ると React は onPointerEnter を呼ばない
          onPointerOver={(e) => {
            hoverProps.onPointerEnter?.(e);
          }}
        >
          <Link
            className={styles.title}
            data-dismissed={dismissed ? "" : undefined}
            href={article.url}
            rel="noopener noreferrer"
            target="_blank"
            onAuxClick={(e) => {
              // auxclick は右クリックでも来るので、中クリックだけに絞る
              if (e.button === 1) {
                open?.(article.url);
              }
            }}
            onFocus={show}
            onFocusChange={setLinkFocused}
            onHoverStart={show}
            onPress={() => open?.(article.url)}
          >
            <span className={styles.titleText}>
              {article.title.trim() === "" ? (
                <span className={styles.untitled}>タイトルを入れてください</span>
              ) : (
                article.title
              )}
            </span>
          </Link>
          {card}
          {ai !== undefined && (
            <AskAi
              className={styles.askAi}
              title={article.title}
              url={article.url}
              onAsk={
                ask &&
                ((service) => {
                  ask(article.url, service);
                })
              }
            />
          )}
        </span>
        {hot && (
          <span className={styles.hot} data-pointed={pointed ? "" : undefined}>
            <Flame animate={pointed && !reducedMotion()} role="none" size={16} />
            {/* 炎にも名前を付けると HOT と二重に読まれるので、読み上げは吹き出しだけにする */}
            <span className={styles.hotLabel}>
              <HotBubble animate={pointed && !reducedMotion()} />
            </span>
          </span>
        )}
      </span>
    </div>
  );
};

// <li> は呼び出し側に置く。markuplint はコンポーネントの中を追わず、<ul> 直下を不正と判定する
const Entry = ({
  article,
  loadPreview,
  open,
  ai,
  ask,
}: {
  article: PostArticle;
  loadPreview: LoadPreview;
  open?: Open | undefined;
  ai?: Ai | undefined;
  ask?: Ask | undefined;
}) => {
  // 前の掲載が下書き・非公開にしかないと閲覧者は元の記事を見つけられないので、印を出さない (specs/018 FR-010)
  const marked = article.concealed !== true && article.firstPublishedOn !== undefined;
  return (
    <>
      {article.concealed === true ? (
        <div className={styles.row}>
          <span className={styles.concealed}>非公開記事</span>
        </div>
      ) : (
        <ArticleLink
          ai={ai}
          article={article}
          ask={ask}
          hot={!article.repost && article.hot}
          loadPreview={loadPreview}
          open={open}
          repost={marked}
          // 子がなければ再掲載の行そのものを読ませるので、普通の大きさのままにする
          thin={marked && article.children.length > 0}
        />
      )}
      {article.children.length > 0 && (
        <ul className={styles.children}>
          {article.children.map((c) => (
            <li key={c.url}>
              <ArticleLink
                ai={ai}
                article={c}
                ask={ask}
                hot={c.hot}
                loadPreview={loadPreview}
                open={open}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

type DigestPostProps = {
  loadPreview: LoadPreview;
  action?: ReactNode;
  headingId?: string;
  stickyDate?: boolean;
} & (
  | {
      digest: Digest;
      onOpen?: (article: { id: ArticleId; url: string }) => void;
      onAsk?: (ask: { id: ArticleId; url: string; service: AskedService }) => void;
      ai?: Ai;
    }
  // 下書きの記事は id を持たず、数える記事として送れない (specs/013 FR-009)
  | {
      digest: DraftDigest;
      onOpen?: never;
      onAsk?: never;
      ai?: never;
    }
);

// URL は UNIQUE (digest_id, url) で親子をまたいでも重ならない
const articleIds = (props: DigestPostProps) =>
  props.onOpen === undefined && props.onAsk === undefined
    ? new Map<string, ArticleId>()
    : new Map(
        props.digest.articles
          .flatMap((a) => (a.concealed === true ? a.children : [a, ...a.children]))
          .map((a) => [a.url, a.id]),
      );

// 下書きも描くので id のない登録の型で受ける。key の URL は UNIQUE (digest_id, url) で重ならない
export const DigestPost = (props: DigestPostProps) => {
  const { digest, loadPreview, action, ai, headingId, onOpen, onAsk } = props;
  const ids = articleIds(props);
  const open: Open | undefined =
    onOpen &&
    ((url) => {
      const id = ids.get(url);
      if (id !== undefined) {
        onOpen({ id, url });
      }
    });
  const ask: Ask | undefined =
    onAsk &&
    ((url, service) => {
      const id = ids.get(url);
      if (id !== undefined) {
        onAsk({ id, url, service });
      }
    });
  const count = `${countArticles(digest.articles)} 件`;
  return (
    <div
      className={styles.root}
      data-ai-shown={ai?.shown === true ? "" : undefined}
      data-sticky-date={props.stickyDate === true ? "" : undefined}
    >
      <div className={styles.divider}>
        <h2 className={styles.center} id={headingId}>
          {/* 年明けをまたぐと、サーバーとブラウザで今年かどうかの判定が分かれうる */}
          <time className={styles.date} dateTime={digest.entryDate} suppressHydrationWarning>
            {formatEntryDate(digest.entryDate)}
          </time>
          {/* 件数は見た目ではピルの外に置くが、見出しとリージョン名では日付と一緒に読ませる */}
          <span className={styles.srOnly}>{` ${count}`}</span>
        </h2>
        <span className={styles.end}>
          <span aria-hidden className={styles.count}>
            {count}
          </span>
          {action}
        </span>
      </div>
      {groupByCategory<PostArticle>(digest.articles).map(([name, articles]) => {
        const Icon = categoryIcons[name];
        return (
          <Post
            key={name}
            avatar={<Icon role="none" size={20} />}
            className={styles.post}
            heading="h3"
            name={name}
          >
            <ul className={styles.entries}>
              {articles.map((a, i) => (
                // 非公開記事は URL を持たないが、子の URL か並びで決まる
                <li key={a.concealed === true ? `concealed-${a.children[0]?.url ?? i}` : a.url}>
                  <Entry ai={ai} article={a} ask={ask} loadPreview={loadPreview} open={open} />
                </li>
              ))}
            </ul>
          </Post>
        );
      })}
    </div>
  );
};
