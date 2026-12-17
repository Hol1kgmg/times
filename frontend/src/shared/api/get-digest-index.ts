import { createServerFn } from "@tanstack/react-start";
import { loadDigestIndex } from "./digest-index";

export const getDigestIndex = createServerFn({ method: "GET" }).handler(async () => {
  try {
    return await loadDigestIndex();
  } catch {
    // 活動ログは任意の表示で、索引を読めなくてもトップごと落とさない (specs/028 FR-012)
    return null;
  }
});
