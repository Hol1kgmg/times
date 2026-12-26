import type { AskedService } from "#/shared/lib/ai-chat";
import { anonymousId } from "#/shared/lib/anonymous-id";
import type { ArticlePlacement, AskAiPlacement, DurationBand } from "./metrics";
import type { ArticleId } from "./schemas";

let muted = false;

export const muteReports = (next: boolean) => {
  muted = next;
};

// sendBeacon は Chrome で ping 種別になりブロッカーのルールに当たるので、fetch の keepalive で送る
const post = (body: object) => {
  if (muted) {
    return;
  }
  fetch("/open", {
    method: "POST",
    keepalive: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...body, clientId: anonymousId() }),
  }).catch(() => {
    // 計測の失敗は読み手に関係なく、再送もしない (specs/013 FR-003)
  });
};

export const reportArticleOpen = (open: {
  id: ArticleId;
  url: string;
  entryDate: string;
  placement: ArticlePlacement;
}) => {
  post({
    event: "article_click",
    articleId: open.id,
    url: open.url,
    entryDate: open.entryDate,
    placement: open.placement,
  });
};

export const reportAskAi = (ask: {
  id: ArticleId;
  service: AskedService;
  entryDate: string;
  placement: AskAiPlacement;
}) => {
  post({
    event: "ask_ai",
    articleId: ask.id,
    service: ask.service,
    entryDate: ask.entryDate,
    placement: ask.placement,
  });
};

export type AskSearch = { durationBand: DurationBand } & (
  | { outcome: "answered"; recommendedCount: number; away: boolean }
  | { outcome: "failed"; away: boolean }
  | { outcome: "stopped" | "left" }
);

export const reportAskSearch = (search: AskSearch) => {
  post({ event: "ask_search", ...search });
};

export const reportAskAnswerView = () => {
  post({ event: "ask_answer_view" });
};

export const reportTimelineSearch = () => {
  post({ event: "timeline_search" });
};

export const reportPageView = () => {
  post({
    event: "page_view",
    location: location.origin + location.pathname,
    title: document.title,
  });
};
