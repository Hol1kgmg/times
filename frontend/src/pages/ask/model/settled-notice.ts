export type Settled = "answered" | "failed" | "stopped";

// /ask を見ている間は答えも失敗も画面に出るので、知らせるのは見ていない間だけ
export const settledNotice = (
  result: Settled,
  viewingAsk: boolean,
): { kind: "success" | "error"; text: string } | undefined => {
  if (viewingAsk || result === "stopped") {
    return undefined;
  }
  return result === "answered"
    ? { kind: "success", text: "答えが出ました。#ask で見られます" }
    : { kind: "error", text: "うまく答えられませんでした。#ask からもう一度試せます" };
};
