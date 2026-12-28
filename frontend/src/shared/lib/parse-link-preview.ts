import { z } from "zod";

export const linkPreview = z.object({
  title: z.string().nullable(),
  altTitle: z.string().nullable(),
  description: z.string().nullable(),
  image: z.string().nullable(),
});
export type LinkPreview = z.infer<typeof linkPreview>;

// 見つからない動画でもサムネイルは出せるので、missing と preview は両方入ることがある
export const linkResult = z.object({ preview: linkPreview.nullable(), missing: z.boolean() });
export type LinkResult = z.infer<typeof linkResult>;

// ponytail: タイトルに出やすいものだけ。表にない参照は文字のまま残るので、出たら足す
const named: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: "\u00A0",
  // 字をそのまま書くと UI の固定文字としてフォントのサブセットに入るのでエスケープで書く
  mdash: "\u2014",
  ndash: "\u2013",
  hellip: "\u2026",
  middot: "\u00B7",
  copy: "\u00A9",
  reg: "\u00AE",
  trade: "\u2122",
};

export const decodeEntities = (s: string) =>
  s.replaceAll(/&(?<ref>[a-z]+|#\d+|#x[\da-f]+);/giu, (match, ref: string) => {
    if (!ref.startsWith("#")) {
      return named[ref.toLowerCase()] ?? match;
    }
    // "#x1F" → "0x1F"、"#39" → "039"。Number は 0x を 16 進、それ以外を 10 進で読む
    const code = Number(`0${ref.slice(1)}`);
    // 範囲外の参照は fromCodePoint が RangeError を投げ、ページ 1 つの誤記でプレビューごと落ちるため
    return code <= 0x10_ff_ff ? String.fromCodePoint(code) : match;
  });

const metaTags = (html: string) => {
  const out = new Map<string, string>();
  for (const tag of html.matchAll(/<meta\b(?<attrs>[^>]*)>/giu)) {
    let key: string | undefined;
    let content: string | undefined;
    const attrs = tag.groups?.attrs ?? "";
    for (const attr of attrs.matchAll(
      /(?<name>[\w:-]+)\s*=\s*(?:"(?<dq>[^"]*)"|'(?<sq>[^']*)')/gu,
    )) {
      const value = attr.groups?.dq ?? attr.groups?.sq ?? "";
      const lower = (attr.groups?.name ?? "").toLowerCase();
      if (lower === "property" || lower === "name") {
        key = value.toLowerCase();
      } else if (lower === "content") {
        content = value;
      }
    }
    if (key !== undefined && content !== undefined && !out.has(key)) {
      out.set(key, decodeEntities(content).trim());
    }
  }
  return out;
};

const nonEmpty = (s: string | undefined) => (s === undefined || s === "" ? null : s);

const httpUrl = (raw: string | undefined, base: string) => {
  if (raw === undefined || raw === "") {
    return null;
  }
  const u = URL.parse(raw, base);
  return u?.protocol === "https:" || u?.protocol === "http:" ? u.href : null;
};

const escapeRegExp = (s: string) => s.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);

// サイト名がないときに区切り以降を推測で削ると、「サイト名 | 記事名」の順のサイトで記事名を消すため
const withoutSiteName = (pageTitle: string, siteName: string | null) =>
  siteName === null
    ? pageTitle
    : pageTitle
        .replace(
          new RegExp(
            String.raw`(?:^|\s*[-|\u2013\u2014:\uff5c\uff1a\u30fb\u00b7\u2022])\s*${escapeRegExp(siteName)}\s*$`,
            "u",
          ),
          "",
        )
        .trim();

export const parseLinkPreview = (html: string, pageUrl: string): LinkPreview | null => {
  const meta = metaTags(html);
  const ogTitle = nonEmpty(meta.get("og:title"));
  const pageTitle = decodeEntities(
    /<title[^>]*>(?<t>[^<]*)<\/title>/iu.exec(html)?.groups?.t ?? "",
  ).trim();
  const title = ogTitle ?? nonEmpty(pageTitle);
  const stripped =
    ogTitle === null
      ? null
      : nonEmpty(withoutSiteName(pageTitle, nonEmpty(meta.get("og:site_name"))));
  const altTitle = stripped === ogTitle ? null : stripped;
  const description = nonEmpty(meta.get("og:description")) ?? nonEmpty(meta.get("description"));
  const image = httpUrl(meta.get("og:image") ?? meta.get("twitter:image"), pageUrl);
  return title === null && description === null && image === null
    ? null
    : { title, altTitle, description, image };
};

const youtubeHosts = new Set(["youtube.com", "www.youtube.com", "m.youtube.com"]);
const videoId = /^[\w-]{11}$/u;

export const youTubeId = (url: string): string | null => {
  const u = URL.parse(url);
  if (u === null) {
    return null;
  }
  let id: string | undefined;
  if (u.hostname === "youtu.be") {
    id = u.pathname.slice(1);
  } else if (youtubeHosts.has(u.hostname)) {
    id =
      u.pathname === "/watch"
        ? (u.searchParams.get("v") ?? undefined)
        : /^\/(?:shorts|live|embed)\/(?<id>[^/]+)/u.exec(u.pathname)?.groups?.id;
  }
  return id !== undefined && videoId.test(id) ? id : null;
};

// maxresdefault は無い動画で 404 の灰色画像を返し onError で拾えないので、必ずある hqdefault にする
export const youTubeThumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

const oEmbed = z.object({
  title: z.string().optional(),
  author_name: z.string().optional(),
});

// oEmbed には概要文がないので、チャンネル名を説明の代わりにする
export const parseOEmbed = (json: unknown): Pick<LinkPreview, "title" | "description"> => {
  const parsed = oEmbed.safeParse(json);
  return {
    title: nonEmpty(parsed.data?.title?.trim()),
    description: nonEmpty(parsed.data?.author_name?.trim()),
  };
};
