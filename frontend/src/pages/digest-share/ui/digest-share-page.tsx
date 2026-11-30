import { getRouteApi } from "@tanstack/react-router";
import { SITE_URL } from "#/shared/config/site";
import { formatEntryDateWithoutYear } from "#/shared/lib/entry-date";
import styles from "./digest-share-page.module.css";

// 題名はフィードの item と同じ形にする。fixed-chars の対象外に置き、表示しない字でトップのサブセットを太らせない
// 日付の画像はフィードに載る日付にだけ作るので、載らない日付は root のトップと同じ og のままにする (specs/010 FR-010)
const feedEntryOg = (date: string, imageAlt: string | undefined) => {
  const label = formatEntryDateWithoutYear(date);
  return [
    { property: "og:title", content: `${label}の times 投稿が公開されました` },
    // v は backend の feed.go の imageVersion と揃える。フィードの画像 URL と同じものを指すため
    { property: "og:image", content: `${SITE_URL}/feed/images/${date}.png?v=2` },
    { property: "og:image:alt", content: imageAlt ?? label },
  ];
};

export const digestShareHead = ({
  date,
  to,
  inFeed,
  imageAlt,
}: {
  date: string;
  to: string;
  inFeed: boolean;
  imageAlt?: string | undefined;
}) => ({
  meta: [
    { httpEquiv: "refresh", content: `0; url=${to}` },
    { name: "robots", content: "noindex" },
    ...(inFeed ? feedEntryOg(date, imageAlt) : []),
  ],
  links: [{ rel: "canonical", href: new URL(to, SITE_URL).href }],
});

// getRouteApi でルート定義 (app 層) を import せずに loader の型を得る
const route = getRouteApi("/digest/$date");

// refresh を止めている人には移動が起きないので、案内の中にリンクを置く
// RouterLink だと refresh の読み込み中に押されたとき、SPA 遷移の後に文書ごと移動先へ置き換わって page_view が二重になる
export const DigestSharePage = () => {
  const { to } = route.useLoaderData();
  const label = to === "/" ? "トップ" : "その日の記事";
  return (
    <main className={styles.page}>
      <span aria-hidden="true" className={styles.spinner} />
      <p className={styles.message}>
        {label}へ移動してます。移らないときは
        <a className={styles.link} href={to}>
          {label}へ
        </a>
      </p>
    </main>
  );
};
