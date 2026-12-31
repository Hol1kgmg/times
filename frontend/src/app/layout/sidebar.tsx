import { Link, useMatchRoute, useRouteContext } from "@tanstack/react-router";
import { useAskRunning } from "#/pages/ask";
import type { AdminViewer } from "#/shared/auth";
import type { Channel } from "#/shared/config/channels";
import { adminChannels, publicChannels } from "#/shared/config/channels";
import { RouterLink } from "#/shared/ui/router-link";
import { Logo } from "#/shared/ui/logo";
import styles from "./sidebar.module.css";

interface Props {
  onNavigate?: () => void;
}

const AskRunning = () =>
  useAskRunning() && (
    <>
      <span className="sr-only">ask AI が動いてます</span>
      <span aria-hidden="true" className={styles.spinner} />
    </>
  );

const ChannelLink = ({ channel, onNavigate }: Props & { channel: Channel }) => {
  const matchRoute = useMatchRoute();
  return (
    <RouterLink
      // 登録の画面は編集の一覧の下にあるので、登録中は編集を選択中にしない
      activeOptions={
        channel.to === "/admin/digests"
          ? { exact: Boolean(matchRoute({ to: "/admin/digests/new" })) }
          : undefined
      }
      className={styles.link}
      resetScroll={channel.resetScroll}
      to={channel.to}
      onClick={onNavigate}
    >
      <span className={styles.hash}>{channel.mark}</span>
      {channel.label}
      {channel.to === "/ask" && <AskRunning />}
    </RouterLink>
  );
};

const AdminTabs = ({ admin, onNavigate }: Props & { admin: AdminViewer }) => (
  <>
    {adminChannels(admin.user).map((channel) => (
      <ChannelLink key={channel.to} channel={channel} onNavigate={onNavigate} />
    ))}
    {/* WebMCP の移動先の説明が字数の上限に届いているので、adminChannels に入れない (adr/frontend/0014) */}
    <RouterLink className={styles.link} to="/admin/articles/categories" onClick={onNavigate}>
      <span className={styles.hash}>#</span>カテゴリの見直し
    </RouterLink>
    <RouterLink className={styles.link} to="/admin/articles/category-check" onClick={onNavigate}>
      <span className={styles.hash}>#</span>AI の判定とのズレ
    </RouterLink>
    {/* トークンを発行する画面を AI に案内しないよう、WebMCP の移動先にもなる adminChannels に入れない */}
    <RouterLink className={styles.link} to="/admin/ai-agents" onClick={onNavigate}>
      <span className={styles.hash}>#</span>AI のログイン
    </RouterLink>
    {admin.loginPath !== undefined && (
      <RouterLink
        className={styles.link}
        params={{ loginPath: admin.loginPath }}
        to="/$loginPath/auth/login"
        onClick={onNavigate}
      >
        <span className={styles.hash}>#</span>ログアウト
      </RouterLink>
    )}
  </>
);

export const ChannelNav = ({ onNavigate }: Props) => {
  const { viewer } = useRouteContext({ from: "__root__" });
  return (
    <nav aria-label="チャンネル" className={styles.nav}>
      <span className={styles.group}>Channels</span>
      <RouterLink className={styles.link} to="/" onClick={onNavigate}>
        <span className={styles.hash}>#</span>general
      </RouterLink>
      {publicChannels.map((channel) => (
        <ChannelLink key={channel.to} channel={channel} onNavigate={onNavigate} />
      ))}
      {/* WebMCP の移動先 (channelsFor) は説明の字数に上限があるので、チャンネルの一覧に入れない */}
      <RouterLink className={styles.link} to="/feedback" onClick={onNavigate}>
        <span className={styles.hash}>#</span>feedback
      </RouterLink>
      {viewer.admin && <AdminTabs admin={viewer.admin} onNavigate={onNavigate} />}
    </nav>
  );
};

export const Sidebar = () => (
  <div className={styles.sidebar}>
    <Link className={styles.title} to="/">
      <Logo variant="hover" />
    </Link>
    <ChannelNav />
  </div>
);
