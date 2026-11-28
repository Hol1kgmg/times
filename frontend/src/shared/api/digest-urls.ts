import type { Digest } from "./schemas";

export const digestsHaveUrl = (digests: Digest[], url: string) =>
  digests.some((digest) =>
    digest.articles.some(
      (a) => (a.concealed !== true && a.url === url) || a.children.some((c) => c.url === url),
    ),
  );
