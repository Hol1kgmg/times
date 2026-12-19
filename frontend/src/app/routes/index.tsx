import { createFileRoute } from "@tanstack/react-router";
import { setResponseHeader } from "@tanstack/react-start/server";
import { HomePage, latestDigestMarkdown } from "#/pages/home";
import { getDigestIndex, getLatestDigest } from "#/shared/api";
// バレルは server function も再エクスポートしていて、head の定数のために引き込む必要がないため
import { category } from "#/shared/api/schemas";
import { loadLatestDigest } from "#/shared/api/index.server";
import { AUTHOR_URL, FEED_PATH, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "#/shared/config/site";
import { RootLayout } from "../layout/root-layout";

const LINK = [
  `</sitemap.xml>; rel="sitemap"`,
  `<${FEED_PATH}>; rel="alternate"; type="application/rss+xml"`,
  `</>; rel="alternate"; type="text/markdown"`,
].join(", ");

const TITLE = "Web アプリ開発者が気になった技術や趣味の記事まとめ";
const DOCUMENT_TITLE = `${SITE_NAME} | 技術記事まとめ`;
// 画面のヒーローとカテゴリ一覧に出ている内容だけで書く
const DESCRIPTION = `${SITE_DESCRIPTION}${category.options.map((c) => `「${c}」`).join("")}のカテゴリに分けて、元の記事へのリンクを並べてます。`;

// ロゴの綴りは z_times.dev だが、検索で引かれるのはドメインの z-times.dev
const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: new URL(SITE_URL).host,
  alternateName: SITE_NAME,
  url: `${SITE_URL}/`,
  description: DESCRIPTION,
  inLanguage: "ja",
  // 検索の語に使われるので、ページの本文に出ている語だけにする
  keywords: "記事, セキュリティ, AI, ホットトピック",
  author: {
    "@type": "Person",
    name: "Hol1kgmg",
    jobTitle: "Web アプリ開発者",
    description: "z-times.dev をひとりでやってます。",
    url: AUTHOR_URL,
    sameAs: [AUTHOR_URL],
  },
};

// loader でサーバー関数を呼ぶ。SSR は既定の true
export const Route = createFileRoute("/")({
  server: {
    handlers: {
      // TanStack Start はページのルートで HTML 以外の Accept を 406 にするので、Markdown はここで先に返す
      GET: async ({ request, next }) => {
        if (!(request.headers.get("accept") ?? "").includes("text/markdown")) {
          setResponseHeader("link", LINK);
          return next();
        }
        return new Response(latestDigestMarkdown(await loadLatestDigest()), {
          headers: {
            "content-type": "text/markdown; charset=utf-8",
            "cache-control": "no-cache",
            vary: "Accept",
            link: LINK,
          },
        });
      },
    },
  },
  // 索引は公開済みを記事ごと全件読んで遅いので、待たずに流してヒーローを先に返す
  // サーバー関数の中の catch は画面内の移動で通信ごと失敗したときを拾わず、Await がトップごと落とす
  loader: async () => ({
    digest: await getLatestDigest(),
    index: getDigestIndex().catch(() => null),
  }),
  head: () => ({
    meta: [
      { title: DOCUMENT_TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:url", content: `${SITE_URL}/` },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/` }],
    scripts: [{ type: "application/ld+json", children: JSON.stringify(JSON_LD) }],
  }),
  component: () => (
    <RootLayout>
      <HomePage />
    </RootLayout>
  ),
});
