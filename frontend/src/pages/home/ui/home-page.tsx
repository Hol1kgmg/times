import { Suspense } from "react";
import { Await, getRouteApi } from "@tanstack/react-router";
import { Link } from "react-aria-components";
import { FEED_PATH, SITE_DESCRIPTION } from "#/shared/config/site";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { Logo } from "#/shared/ui/logo";
import { RouterLink } from "#/shared/ui/router-link";
import { useLatestDigestTool } from "../model/latest-digest-tool";
import { useNavigateTool } from "../model/navigate-tool";
import { About } from "./about";
import { ActivityLog } from "./activity-log";
import { DigestCard } from "./digest-card";
import styles from "./home-page.module.css";

// getRouteApi でルート定義 (app 層) を import せずに loader の型を得る
const route = getRouteApi("/");

// tabler の rss (MIT)
const rssIcon = "M5 19m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M4 4a16 16 0 0 1 16 16M4 11a9 9 0 0 1 9 9";

// トップは入り口ページ (adr/frontend/0003)
export const HomePage = () => {
  const { digest, index } = route.useLoaderData();
  const { viewer } = route.useRouteContext();
  useNavigateTool();
  useLatestDigestTool(digest);
  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <div className={styles.fit}>
          <div className={styles.site}>
            <Logo variant="hero" />
          </div>
          {/* 検索エンジンは見出しから検索結果のタイトルを作り直すので、サイト名のロゴではなく説明を h1 にする */}
          <h1 className={styles.intro}>{SITE_DESCRIPTION}</h1>
          <DigestCard digest={digest} />
          <p className={styles.hint}>記事にカーソルを合わせると中身をちょっと覗けます</p>
        </div>
      </div>
      {/* 索引を待つ間も同じ高さを取り、届いたときに下の FAQ を押し下げない */}
      <Suspense fallback={<ActivityLog showRange={viewer.admin === undefined} />}>
        <Await promise={index}>
          {(loaded) =>
            loaded &&
            loaded.digests.length > 0 && (
              <ActivityLog index={loaded} showRange={viewer.admin === undefined} />
            )
          }
        </Await>
      </Suspense>
      <About />
      <footer className={styles.footer}>
        <RouterLink className={styles.feedback} to="/feedback">
          フィードバックを送る
        </RouterLink>
        <Logo />
        {/* フィードは server route なので、router の Link だと画面として描こうとする */}
        <Link className={styles.feed} href={FEED_PATH}>
          <LineIcon d={rssIcon} size={16} />
          RSS
        </Link>
      </footer>
    </div>
  );
};
