import type { RegisteredRouter } from "@tanstack/react-router";
import type { AdminUser, Viewer } from "#/shared/auth";

type RoutePath = RegisteredRouter["routeTree"]["types"]["fileRouteTypes"]["to"];
const channelPaths = [
  "/timeline",
  "/ask",
  "/admin/digests/new",
  "/admin/digests",
  "/admin/articles/search",
] as const satisfies readonly RoutePath[];
export type ChannelPath = (typeof channelPaths)[number];

export interface Channel {
  to: ChannelPath;
  label: string;
  mark: "#" | "+";
  // 既定では遷移後に router が先頭へ戻し、画面が出した最下段の位置を上書きする
  resetScroll?: false;
}

// specs/016 FR-001
export const publicChannels: Channel[] = [
  { to: "/timeline", label: "timeline", mark: "#", resetScroll: false },
  { to: "/ask", label: "ask", mark: "#" },
];

export const adminChannels = (_admin: AdminUser): Channel[] => [
  { to: "/admin/digests/new", label: "記事を登録", mark: "+" },
  { to: "/admin/digests", label: "記事を編集", mark: "#" },
  { to: "/admin/articles/search", label: "記事を検索", mark: "#" },
];

// トップ自身とログアウトは含めない。管理者向けは照合済みの viewer.admin があるときだけ (adr/frontend/0013, 0014)
export const channelsFor = (viewer: Viewer): Channel[] => [
  ...publicChannels,
  ...(viewer.admin ? adminChannels(viewer.admin.user) : []),
];
