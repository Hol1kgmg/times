import type { ReactNode } from "react";
import { Link } from "react-aria-components";
import { loadLinkPreview } from "#/shared/api";
import { formatEntryDate } from "#/shared/lib/entry-date";
import type { ArticleHit } from "#/shared/lib/find-articles";
import { Favicon } from "#/shared/ui/favicon";
import { BotMessageSquare } from "#/shared/ui/icons/bot-message-square";
import { Post } from "#/shared/ui/post";
import { useLinkPreview } from "#/shared/ui/use-link-preview";
import type { ResolvedPick } from "../model/history";
import styles from "./chat.module.css";

// tabler の trash (MIT)
export const trashIcon =
  "M4 7l16 0M10 11l0 6M14 11l0 6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3";

const askedAtFormat = new Intl.DateTimeFormat("ja-JP", {
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Tokyo",
});

export const formatAskedAt = (askedAt: string) => askedAtFormat.format(new Date(askedAt));

export const Message = ({ from, children }: { from: "bot" | "you"; children: ReactNode }) =>
  from === "bot" ? (
    <Post avatar={<BotMessageSquare role="none" size={20} />} heading="h2" name="ask AI">
      {children}
    </Post>
  ) : (
    <Post avatar="あ" heading="h2" muted name="あなた">
      {children}
    </Post>
  );

const ArticleRow = ({
  article,
  reason,
  onOpen,
}: {
  article: ArticleHit;
  reason: string;
  onOpen: (article: ArticleHit) => void;
}) => {
  const { show, dismissed, card } = useLinkPreview({
    url: article.url,
    title: article.title,
    className: styles.preview,
    load: loadLinkPreview,
  });
  return (
    <li className={styles.article}>
      <span className={styles.date}>{formatEntryDate(article.entryDate)}</span>
      <span className={styles.titleLine}>
        <Favicon className={styles.favicon} url={article.url} />
        <Link
          className={styles.title}
          data-dismissed={dismissed ? "" : undefined}
          href={article.url}
          rel="noopener noreferrer"
          target="_blank"
          onAuxClick={(e) => {
            // auxclick は右クリックでも来るので、中クリックだけに絞る
            if (e.button === 1) {
              onOpen(article);
            }
          }}
          onFocus={show}
          onHoverStart={show}
          onPress={() => {
            onOpen(article);
          }}
        >
          {article.title}
        </Link>
        {card}
      </span>
      <p className={styles.reason}>{reason}</p>
    </li>
  );
};

// 記事の情報は残さないので、読み込んだ範囲から外れた記事は前のタイトルも出せない
const MissingRow = ({ entryDate, reason }: { entryDate: string; reason: string }) => (
  <li className={styles.article}>
    <span className={styles.date}>{formatEntryDate(entryDate)}</span>
    <span className={styles.titleLine}>
      <span aria-hidden className={styles.blank} />
      <span className={styles.missing}>いまは公開してない記事</span>
    </span>
    <p className={styles.reason}>{reason}</p>
  </li>
);

export const AnswerView = ({
  answer,
  onOpen,
}: {
  answer: ResolvedPick[];
  onOpen: (article: ArticleHit) => void;
}) =>
  answer.length === 0 ? (
    <p className={styles.text}>探し終わりました。近い記事は見つかりませんでした。</p>
  ) : (
    <div className={styles.answer}>
      <p className={styles.text}>探し終わりました。候補の記事は {answer.length} 件です。</p>
      <ul className={styles.articles}>
        {answer.map(({ articleId, entryDate, article, reason }) =>
          article === undefined ? (
            <MissingRow key={`${articleId}/${entryDate}`} entryDate={entryDate} reason={reason} />
          ) : (
            <ArticleRow
              key={`${articleId}/${entryDate}`}
              article={article}
              reason={reason}
              onOpen={onOpen}
            />
          ),
        )}
      </ul>
    </div>
  );
