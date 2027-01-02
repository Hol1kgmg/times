import { category } from "#/shared/api";
import type {
  Category,
  ChildEntry,
  Digest,
  DigestContent,
  DigestEntry,
  repostCandidate,
} from "#/shared/api";
import type { z } from "zod";
import type { Hideable, Repostable } from "../api/rejection-of";
import type { LinkPreview } from "#/shared/lib/parse-link-preview";
import type { DraftDigest } from "#/shared/ui/digest-post";
import { youTubeId } from "#/shared/lib/parse-link-preview";

export const UNSORTED = "未分類";
export type BoxId = typeof UNSORTED | Category;
const boxIds: readonly BoxId[] = [UNSORTED, ...category.options];

// 上限は openapi.yaml の NewDigest.articles (maxItems 100) と NewArticle.children (maxItems 20)
export const MAX_DRAFTS = 100;
const MAX_CHILDREN = 20;

export interface TitleSource {
  title: string;
  translation: string | null;
}

export interface Loaded {
  source: TitleSource;
  alternate?: TitleSource;
  missing?: true;
  // パスの末尾の / を取っても開けたか、確かめられなかったので、取った URL で保存する
  slashless?: true;
}

export interface Link {
  id: string;
  url: string;
  title: string;
  initialUrl: string;
  // 出している側のタイトルの原文と訳。「変更を戻す」と切り替えで使う
  source: TitleSource;
  // 一度翻訳した記事を重ねて訳さないための印。保存しない
  translated: boolean;
  hot: boolean;
  // 保存済みの記事のカテゴリ。枠と違えば、保存で変わるか (元の掲載)、変わらないか (再掲載) を示す
  category?: Category;
  // 前の日付に掲載がある子。記事を書き換えないので、並べ替えと削除だけにする
  repostChild?: true;
  // 元の掲載の Digest が公開済みでなく、公開ページに出ない
  unpublished?: true;
  // 子がほかの日にいて外せないので、外す代わりに隠した行
  hidden?: true;
  // もう 1 つのタイトル。どちらを載せるかは保存までに選ぶので保存しない
  alternate?: TitleSource;
  // 候補の側を出している印で、切り替えの動きの向きを決める
  swapped?: true;
  // リンク先が 404 / 410 を返した。ページがあっても返ることがあるので、保存は止めない
  missing?: true;
  // リンク先の情報を待っている間の印。追加した直後と、URL を直した後に付く
  checking?: true;
}

export interface LinkEdit {
  url: string;
  title: string;
  translated?: boolean;
}

export interface Draft extends Link {
  suggested: boolean;
  children: Link[];
  // category は子がない間に戻す元の記事のカテゴリ。listed は親もその日に載せるか (specs/018 Revision 4)
  repost?: { category: Category; firstPublishedOn?: string; listed: boolean };
}

export type Board = Record<BoxId, Draft[]>;
export type RepostCandidate = z.infer<typeof repostCandidate>;
export type Rejected = "duplicate" | "limit";

export type Blocker =
  | { kind: "empty" }
  | { kind: "unsorted"; count: number }
  | { kind: "untitled"; ids: string[] }
  | { kind: "limit"; count: number };

// キーを列挙して組むことで、カテゴリが増えたら型エラーで気づける
const byBox = <T>(f: (box: BoxId) => T): Record<BoxId, T> => ({
  [UNSORTED]: f(UNSORTED),
  セキュリティ: f("セキュリティ"),
  開発技術: f("開発技術"),
  デザイン: f("デザイン"),
  AI: f("AI"),
  "チーム・キャリア": f("チーム・キャリア"),
  "面白そうなツール・サービス": f("面白そうなツール・サービス"),
  その他: f("その他"),
});

export const emptyBoard = (): Board => byBox(() => []);

const drafts = (board: Board) => boxIds.flatMap((b) => board[b]);
const links = (board: Board) => drafts(board).flatMap((d): Link[] => [d, ...d.children]);
// 紐付け直すときに探し直さずに済むよう消さずに残すが、保存では送らない
export const isGhost = (d: Draft) => d.repost?.listed === false && d.children.length === 0;
// 上限は送る件数なので、送らない幽霊の親は数えない
export const draftCount = (board: Board) => drafts(board).filter((d) => !isGhost(d)).length;
export const hasDrafts = (board: Board) => draftCount(board) > 0;

// 同じ親が子のカテゴリごとに並ぶので、記事の id だけでは行を見分けられない
const freshId = (board: Board, id: string) => {
  const used = new Set(links(board).map((l) => l.id));
  let n = 1;
  let next = id;
  while (used.has(next)) {
    n += 1;
    next = `${id}-${n}`;
  }
  return next;
};

const linkById = (board: Board, id: string) => links(board).find((l) => l.id === id);

const withoutHash = (url: string) => url.replace(/#.*$/u, "");
// クエリは YouTube の ?v= のように記事を指すことがあるので、違えば別のページとして扱う
const samePage = (a: string, b: string) => withoutHash(a) === withoutHash(b);

// クエリや # の中の / は別のページを指すことがあるので、パスの末尾だけを見る
export const withoutSlash = (url: string) =>
  url.replace(/^(?<path>[^?#]*)\/(?=[?#]|$)/u, "$<path>");

// 前の URL で付いた 404 の印を、確かめていない URL に引き継がない
const withUrl = <T extends Link>(l: T, url: string): T =>
  samePage(l.url, url) ? { ...l, url } : { ...l, url, missing: undefined, checking: true };

export const changedUrl = (before: Board, after: Board, id: string): string | undefined => {
  const from = linkById(before, id)?.url;
  const to = linkById(after, id)?.url;
  return from === undefined || to === undefined || samePage(from, to) ? undefined : to;
};

const findDuplicate = (board: Board, url: string, exceptId?: string) => {
  // / の有無だけ違う記事が両方とも保存済みでも、タイトルだけは直せるようにする
  const unchanged = exceptId !== undefined && linkById(board, exceptId)?.url === url;
  return links(board).some(
    (l) =>
      l.id !== exceptId &&
      (l.url === url || (!unchanged && withoutSlash(l.url) === withoutSlash(url))),
  );
};

// 保存すると同じ親の子は 1 つの記事の下にまとまるので、上限は枠をまたいで数える
const childCount = (board: Board, url: string) =>
  drafts(board).reduce((n, d) => n + (d.url === url ? d.children.length : 0), 0);

const mapDrafts = (board: Board, f: (d: Draft) => Draft): Board => byBox((b) => board[b].map(f));

const mapLink = (board: Board, id: string, f: <T extends Link>(l: T) => T): Board =>
  mapDrafts(board, (d) => {
    if (d.id === id) {
      return f(d);
    }
    return d.children.some((c) => c.id === id)
      ? { ...d, children: d.children.map((c) => (c.id === id ? f(c) : c)) }
      : d;
  });

const locate = (board: Board, id: string) => {
  for (const box of boxIds) {
    const index = board[box].findIndex((d) => d.id === id);
    if (index !== -1) {
      return { box, index };
    }
  }
  return null;
};

// クエリごと消すと YouTube の ?v= のように記事を指すクエリまで消えるので、追跡用だけを消す
const trackingParams = new Set([
  "fbclid",
  "gclid",
  "yclid",
  "mc_cid",
  "mc_eid",
  "ref_src",
  "si",
  "sub_rt",
]);
// 短い名前はほかのサイトでは記事を指すことがあるので、ホストを限る
const trackingParamsByHost = new Map([["findy-code.io", new Set(["fr"])]]);

export const stripTracking = (url: string): string => {
  const video = youTubeId(url);
  if (video !== null) {
    return `https://www.youtube.com/watch?v=${video}`;
  }
  const u = new URL(url);
  const site = u.hostname.replace(/^(?:www|mobile)\./u, "");
  // X は共有リンクに Dk のような決まっていない名前も付けるので、名前を並べても漏れる
  if (site === "x.com" || site === "twitter.com") {
    return `https://x.com${u.pathname}`;
  }
  const ofHost = trackingParamsByHost.get(site);
  const kept = [...u.searchParams].filter(
    ([key]) => !key.startsWith("utm_") && !trackingParams.has(key) && ofHost?.has(key) !== true,
  );
  // URLSearchParams で組み直すと ?a が ?a= になるなど別の URL に変わるので、消すものが無ければ触らない
  if (kept.length === u.searchParams.size) {
    return url;
  }
  u.search = new URLSearchParams(kept).toString();
  return u.toString();
};

const replaceBox = (board: Board, box: BoxId, items: Draft[]): Board => ({
  ...board,
  [box]: items,
});

export const rejectAdd = (board: Board, url: string): Rejected | null => {
  if (findDuplicate(board, url)) {
    return "duplicate";
  }
  return draftCount(board) >= MAX_DRAFTS ? "limit" : null;
};

const showSource = <T extends Link>(l: T, source: TitleSource): T => ({
  ...l,
  title: source.translation ?? source.title,
  source,
  translated: source.translation !== null,
});

// 手で直した文を切り替えで失わないよう、直したら候補を捨てる (specs/029 FR-008)
const dropAlternate = <T extends Link>(l: T): T => ({
  ...l,
  alternate: undefined,
  swapped: undefined,
});

// タイトルは取得を待たずに空で出し、settleLink で埋める
export const addDraft = (board: Board, url: string, id: string): Board | Rejected => {
  const rejected = rejectAdd(board, url);
  if (rejected !== null) {
    return rejected;
  }
  const draft: Draft = {
    ...savedLink({ id, url, title: "", hot: false }),
    checking: true,
    suggested: false,
    children: [],
  };
  return replaceBox(board, UNSORTED, [...board[UNSORTED], draft]);
};

// YouTube のプレビューは description にチャンネル名を入れている (parseOEmbed)
export const draftTitle = (url: string, preview: LinkPreview | null): string | null => {
  const title = preview?.title ?? null;
  const channel = preview?.description ?? null;
  return title !== null && channel !== null && youTubeId(url) !== null
    ? `YouTube ${channel} - ${title}`
    : title;
};

export const editLink = (board: Board, id: string, next: LinkEdit): Board | Rejected => {
  const url = stripTracking(next.url);
  return findDuplicate(board, url, id)
    ? "duplicate"
    : mapLink(board, id, (l) => {
        const edited = {
          ...withUrl(l, url),
          title: next.title,
          // 訳した後に手で直しても、訳し直すのは「変更を戻す」の後だけにする
          translated: l.translated || next.translated === true,
        };
        return url === l.url && next.title === l.title ? edited : dropAlternate(edited);
      });
};

export const swapTitle = (board: Board, id: string): Board =>
  mapLink(board, id, (l) =>
    l.alternate === undefined
      ? l
      : {
          ...showSource(l, l.alternate),
          alternate: l.source,
          swapped: l.swapped === true ? undefined : true,
        },
  );

// 原文に戻し、手動で訳し直せるようにする。訳は source に残るので、切り替えで戻ってくる
export const revert = (board: Board, id: string): Board =>
  mapLink(board, id, (l) => ({
    ...withUrl(l, l.initialUrl),
    title: l.source.title,
    translated: false,
  }));

export const settleCategory = (board: Board, id: string, suggested: Category | null): Board => {
  const draft = board[UNSORTED].find((d) => d.id === id);
  if (suggested === null || draft === undefined) {
    return board;
  }
  return {
    ...board,
    [UNSORTED]: board[UNSORTED].filter((d) => d.id !== id),
    [suggested]: [...board[suggested], { ...draft, suggested: true }],
  };
};

export const toggleHot = (board: Board, id: string): Board =>
  mapLink(board, id, (l) => ({ ...l, hot: !l.hot }));

const repostTag = (d: Draft) => {
  if (d.repost === undefined) {
    return "";
  }
  if (d.repost.listed) {
    return " [再掲載]";
  }
  return isGhost(d) ? " [紐付けの親・子がないので保存されない]" : " [紐付けの親]";
};

const linkLine = (l: Link) => `${l.id}: ${l.title === "" ? "(タイトルなし)" : l.title} / ${l.url}`;

export const describeBoard = (board: Board): string =>
  boxIds
    .flatMap((box) => [
      `${box} (${board[box].length} 件)`,
      ...board[box].flatMap((d) => [
        `- ${linkLine(d)}${d.hot ? " [hot]" : ""}${repostTag(d)}${d.hidden === true ? " [隠した行]" : ""}`,
        ...d.children.map(
          (c) =>
            `  - 子記事 ${linkLine(c)}${c.hot ? " [hot]" : ""}${c.repostChild === true ? " [再掲載]" : ""}`,
        ),
      ]),
    ])
    .join("\n");

export type UpdateRejected = "missing" | "child" | "repost";

export const rejectUpdate = (
  board: Board,
  { id, title, category: box, hot }: DraftUpdate & { id: string },
): UpdateRejected | null => {
  const at = locate(board, id);
  if (at !== null) {
    const d = board[at.box][at.index];
    // 再掲載は送るときにタイトル・HOT を持たないので、変えても保存で黙って消える (specs/018 FR-008)
    const fixed =
      title !== undefined ||
      hot !== undefined ||
      (box !== undefined && d?.children.every((c) => c.repostChild === true));
    return d?.repost !== undefined && fixed ? "repost" : null;
  }
  const link = links(board).find((l) => l.id === id);
  if (link === undefined) {
    return "missing";
  }
  if (box !== undefined || hot !== undefined) {
    return "child";
  }
  return link.repostChild === true && title !== undefined ? "repost" : null;
};

// 訳のない結果が先に届いても、後から届いた訳と候補を捨てない
const awaitsTranslation = (l: Link, source: TitleSource) =>
  l.title === source.title &&
  l.source.title === source.title &&
  l.source.translation === null &&
  l.alternate === undefined;

// 取得を待つ間にエージェントや人が入れたタイトルを、後から届いた取得結果で消さない
const fillTitle = <T extends Link>(l: T, { source, alternate }: Loaded): T => {
  // source は「変更を戻す」で元の URL と一緒に戻すので、直した URL のタイトルを入れない
  if (!samePage(l.url, l.initialUrl)) {
    return l.title === "" ? { ...l, title: source.title, translated: false } : l;
  }
  if (awaitsTranslation(l, source) || (l.title === "" && l.source.title === "")) {
    return { ...showSource(l, source), alternate, swapped: undefined };
  }
  return l.source.title === "" ? { ...l, source } : l;
};

const dropSlash = <T extends Link>(l: T): T => {
  if (!samePage(l.url, l.initialUrl)) {
    return { ...l, url: withoutSlash(l.url) };
  }
  // 「変更を戻す」で保存済みの URL に戻したときは、別の記事にならないよう保存済みの形を保つ
  return l.category === undefined
    ? { ...l, url: withoutSlash(l.url), initialUrl: withoutSlash(l.initialUrl) }
    : l;
};

// 取得を待つ間に URL を直されたら、古い URL の結果を当てない
export const settleLink = (board: Board, id: string, url: string, loaded: Loaded): Board =>
  mapLink(board, id, (l) => {
    if (!samePage(l.url, url)) {
      return l;
    }
    const settled = { ...fillTitle(l, loaded), missing: loaded.missing, checking: undefined };
    return loaded.slashless === true ? dropSlash(settled) : settled;
  });

// / の要否が決まる前に保存すると、/ なしで登録済みの記事との重複を見逃す
export const hasUnsettledSlash = (board: Board) =>
  links(board).some((l) => l.checking === true && withoutSlash(l.url) !== l.url);

export const isFetchingTitle = (l: Link) => l.checking === true && l.title.trim() === "";
export const hasFetchingTitle = (board: Board) => links(board).some(isFetchingTitle);

export const emptyTitle: Loaded = { source: { title: "", translation: null }, slashless: true };

interface Entry {
  id: string;
  url: string;
}

export const addUntitled = (board: Board, entries: readonly Entry[]) => {
  let next = board;
  const accepted: Entry[] = [];
  const rejected: { url: string; reason: Rejected }[] = [];
  for (const entry of entries) {
    const added = addDraft(next, entry.url, entry.id);
    if (typeof added === "string") {
      rejected.push({ url: entry.url, reason: added });
    } else {
      next = added;
      accepted.push(entry);
    }
  }
  return { board: next, accepted, rejected };
};

export const remove = (board: Board, id: string): Board =>
  byBox((b) =>
    board[b]
      .filter((d) => d.id !== id)
      .map((d) =>
        d.children.some((c) => c.id === id)
          ? { ...d, children: d.children.filter((c) => c.id !== id) }
          : d,
      ),
  );

export const canMakeChild = (board: Board, id: string) => {
  const at = locate(board, id);
  if (at === null || at.index === 0) {
    return false;
  }
  const items = board[at.box];
  const above = items[at.index - 1];
  // 再掲載は親を書き換えないので、ほかの記事の子にできない
  return (
    items[at.index]?.repost === undefined &&
    items[at.index]?.children.length === 0 &&
    above !== undefined &&
    childCount(board, above.url) < MAX_CHILDREN
  );
};

export const makeChild = (board: Board, id: string): Board => {
  const at = locate(board, id);
  if (at === null || !canMakeChild(board, id)) {
    return board;
  }
  const items = [...board[at.box]];
  const [draft] = items.splice(at.index, 1);
  const parent = items[at.index - 1];
  if (draft === undefined || parent === undefined) {
    return board;
  }
  items[at.index - 1] = { ...parent, children: [...parent.children, asChild(draft)] };
  return replaceBox(board, at.box, items);
};

const asChild = ({
  id,
  url,
  title,
  initialUrl,
  source,
  translated,
  hot,
  category: saved,
  alternate,
  swapped,
  missing,
  checking,
}: Draft): Link => ({
  id,
  url,
  title,
  initialUrl,
  source,
  translated,
  hot,
  ...(saved !== undefined && { category: saved }),
  ...(alternate !== undefined && { alternate }),
  ...(swapped !== undefined && { swapped }),
  ...(missing !== undefined && { missing }),
  ...(checking !== undefined && { checking }),
});

// 子を持つ記事を子にすると孫になり、再掲載と隠した行は記事の親を書き換えられない
export const canLink = (board: Board, id: string) => {
  const at = locate(board, id);
  const d = at === null ? undefined : board[at.box][at.index];
  return d !== undefined && d.repost === undefined && d.hidden !== true && d.children.length === 0;
};

export type LinkBlock = ReturnType<typeof repostBlock> | "has-parent" | "full";

// ボードにある再掲載の親には子を足せる。ほかの形で載っている記事は親にできない
export const linkBlock = (
  board: Board,
  candidate: RepostCandidate,
  entryDate: string,
): LinkBlock => {
  if (candidate.parent !== undefined) {
    return "has-parent";
  }
  const parent = drafts(board).find((d) => d.url === candidate.url);
  if (parent?.repost === undefined) {
    return repostBlock(board, candidate, entryDate);
  }
  return childCount(board, parent.url) >= MAX_CHILDREN ? "full" : null;
};

export const linkToParent = (
  board: Board,
  childId: string,
  candidate: RepostCandidate,
  parentId: string,
): Board => {
  const at = locate(board, childId);
  const draft = at === null ? undefined : board[at.box][at.index];
  if (at === null || draft === undefined || !canLink(board, childId)) {
    return board;
  }
  const child = asChild(draft);
  const without = replaceBox(board, at.box, board[at.box].toSpliced(at.index, 1));
  const parents = drafts(without).filter((d) => d.url === candidate.url && d.repost !== undefined);
  // 紐付けた記事のカテゴリも親の掲載も動かさないよう、ほかの枠の親には入れない。未分類の記事はまだカテゴリを持たない
  const existing =
    parents.find((d) => boxOf(without, d.id) === at.box) ??
    parents.find((d) => isGhost(d) || !isCategory(at.box));
  if (existing === undefined) {
    const { url, title, category: c, firstPublishedOn } = candidate;
    const parent: Draft = {
      ...savedLink({ id: parentId, url, title, hot: false }),
      suggested: false,
      category: c,
      children: [child],
      repost: { category: c, firstPublishedOn, listed: false },
    };
    return replaceBox(without, at.box, without[at.box].toSpliced(at.index, 0, parent));
  }
  const joined = mapDrafts(without, (d) =>
    d.id === existing.id ? { ...d, children: [...d.children, child] } : d,
  );
  // 投稿のカテゴリは子のカテゴリなので、子のいなかった親は子のいた枠へ移す (specs/018 FR-014)
  return existing.children.length === 0 && isCategory(at.box)
    ? moveToBoxEnd(joined, existing.id, at.box)
    : joined;
};

// 再掲載の子は記事の親の下でしか保存できないので、親だけを外せない
export const canUnlink = (d: Draft) =>
  d.repost?.listed === false && d.children.every((c) => c.repostChild !== true);

export const unlinkParent = (board: Board, id: string): Board | Rejected => {
  const at = locate(board, id);
  const d = at === null ? undefined : board[at.box][at.index];
  if (at === null || d === undefined || !canUnlink(d)) {
    return board;
  }
  if (draftCount(board) - 1 + d.children.length > MAX_DRAFTS) {
    return "limit";
  }
  const freed = d.children.map((c): Draft => ({ ...c, suggested: false, children: [] }));
  return replaceBox(board, at.box, board[at.box].toSpliced(at.index, 1, ...freed));
};

// 親の掲載は親の記事のカテゴリに出るので、載せると別の枠に出ることがある。その枠を押す前に示すために返す
export const listedHome = (d: Draft, box: BoxId): Category | null =>
  d.repost !== undefined && d.repost.category !== box ? d.repost.category : null;

const markListed = (board: Board, id: string, listed: boolean): Board =>
  mapDrafts(board, (d) =>
    d.repost !== undefined && d.id === id ? { ...d, repost: { ...d.repost, listed } } : d,
  );

const parentsOf = (board: Board, url: string) =>
  drafts(board).filter((d) => d.repost !== undefined && d.url === url);

// 親の掲載は親の記事のカテゴリの枠だけが持つ (specs/018 Revision 7)
const listAtHome = (board: Board, url: string): Board => {
  const listed = parentsOf(board, url).find((d) => d.repost?.listed === true);
  if (listed?.repost === undefined) {
    return board;
  }
  const { repost } = listed;
  const home = repost.category;
  const own = board[home].find((d) => d.repost !== undefined && d.url === url);
  if (own === undefined && listed.children.length === 0) {
    return moveToBoxEnd(board, listed.id, home);
  }
  const target = own ?? {
    ...listed,
    id: freshId(board, listed.id),
    suggested: false,
    children: [],
  };
  const placed = own === undefined ? replaceBox(board, home, [...board[home], target]) : board;
  return mapDrafts(placed, (d) =>
    d.repost !== undefined && d.url === url
      ? { ...d, repost: { ...d.repost, listed: d.id === target.id } }
      : d,
  );
};

export const setListed = (board: Board, id: string, listed: boolean): Board => {
  const next = markListed(board, id, listed);
  const url = linkById(next, id)?.url;
  return listed && url !== undefined ? listAtHome(next, url) : next;
};

// 子がどこにもいない親は掲載をやめると保存されなくなるので、やめる代わりに削除させる
export const canUnlist = (board: Board, id: string) => {
  const d = drafts(board).find((x) => x.id === id);
  return d?.repost?.listed === true && childCount(board, d.url) > 0;
};

// 掲載を切り替えると同じ親の別のカードに移ることがあるので、続きを操作するカードを探す
export const parentAfterListing = (after: Board, before: Board, id: string, listed: boolean) => {
  const same = drafts(after).filter((d) => d.url === linkById(before, id)?.url);
  const next = same.find((d) => (listed ? d.repost?.listed === true : d.id === id)) ?? same[0];
  return next?.id ?? id;
};

export const unmakeChild = (board: Board, parentId: string, childId: string): Board | Rejected => {
  const at = locate(board, parentId);
  const parent = at === null ? undefined : board[at.box][at.index];
  const child = parent?.children.find((c) => c.id === childId);
  // 再掲載の子は記事の親の下でしか保存できない
  if (at === null || parent === undefined || child === undefined || child.repostChild === true) {
    return board;
  }
  if (draftCount(board) >= MAX_DRAFTS) {
    return "limit";
  }
  const items = [...board[at.box]];
  items.splice(
    at.index,
    1,
    { ...parent, children: parent.children.filter((c) => c.id !== childId) },
    { ...child, suggested: false, children: [] },
  );
  return replaceBox(board, at.box, items);
};

export const moveChild = (board: Board, parentId: string, childId: string, step: -1 | 1): Board =>
  mapDrafts(board, (d) => {
    const from = d.children.findIndex((c) => c.id === childId);
    const to = from + step;
    if (d.id !== parentId || from === -1 || to < 0 || to >= d.children.length) {
      return d;
    }
    const children = [...d.children];
    const [moved] = children.splice(from, 1);
    if (moved === undefined) {
      return d;
    }
    children.splice(to, 0, moved);
    return { ...d, children };
  });

export const successorOf = (
  before: Board,
  after: Board,
  id: string,
): { draft: string } | { box: BoxId } | null => {
  for (const box of boxIds) {
    const index = before[box].findIndex((d) => d.id === id);
    if (index !== -1) {
      const next = after[box][index] ?? after[box][index - 1];
      return next === undefined ? { box } : { draft: next.id };
    }
    const parent = before[box].find((d) => d.children.some((c) => c.id === id));
    if (parent !== undefined) {
      const i = parent.children.findIndex((c) => c.id === id);
      const siblings = after[box].find((d) => d.id === parent.id)?.children ?? [];
      const to = siblings[i] ?? siblings[i - 1] ?? parent;
      // 子がいなくなった親は、同じ親の残りのカードにまとまって消えることがある
      const rest = linkById(after, to.id) ?? drafts(after).find((d) => d.url === parent.url);
      return rest === undefined ? { box } : { draft: rest.id };
    }
  }
  return null;
};

export const boxOf = (board: Board, id: string): BoxId | undefined =>
  boxIds.find((box) => board[box].some((d) => d.id === id || d.children.some((c) => c.id === id)));

export const isBoxId = (id: unknown): id is BoxId => (boxIds as readonly unknown[]).includes(id);
export const isCategory = (box: BoxId): box is Category => box !== UNSORTED;

// move() は箱そのもの (見出しや空き) に落とすと先頭に入れるが、spec は末尾に入れる
export const moveToBoxEnd = (board: Board, id: string, box: BoxId): Board => {
  const at = locate(board, id);
  const draft = at === null ? undefined : board[at.box][at.index];
  if (
    at === null ||
    draft === undefined ||
    (at.box === box && at.index === board[box].length - 1)
  ) {
    return board;
  }
  const without = replaceBox(
    board,
    at.box,
    board[at.box].filter((d) => d.id !== id),
  );
  return replaceBox(without, box, [
    ...without[box],
    at.box === box || !draft.suggested ? draft : { ...draft, suggested: false },
  ]);
};

// 盤面ごと戻すと、ドラッグ中に届いたタイトルや推定まで消える
export const cancelMove = (board: Board, before: Board, id: string): Board => {
  const at = locate(board, id);
  const was = locate(before, id);
  const draft = at === null ? undefined : board[at.box][at.index];
  const original = was === null ? undefined : before[was.box][was.index];
  if (at === null || was === null || draft === undefined || original === undefined) {
    return board;
  }
  // ドラッグでは推定の印は付かないので、付いていれば AI が振り分けた場所にいる
  if (draft.suggested && !original.suggested) {
    return board;
  }
  const without = replaceBox(board, at.box, board[at.box].toSpliced(at.index, 1));
  return replaceBox(
    without,
    was.box,
    without[was.box].toSpliced(was.index, 0, { ...draft, suggested: original.suggested }),
  );
};

interface DraftUpdate {
  title?: string;
  category?: Category;
  hot?: boolean;
}

export const updateDraft = (
  board: Board,
  id: string,
  { title, category: box, hot }: DraftUpdate,
): Board => {
  const titled =
    title === undefined ? board : mapLink(board, id, (l) => dropAlternate({ ...l, title }));
  // moveToBoxEnd は箱を移ると印を消すが、エージェントが移したことは人に見せる
  const moved =
    box === undefined
      ? titled
      : mapDrafts(moveToBoxEnd(titled, id, box), (d) =>
          d.id === id ? { ...d, suggested: true } : d,
        );
  return hot === undefined ? moved : mapDrafts(moved, (d) => (d.id === id ? { ...d, hot } : d));
};

export const toIds = (board: Board): Record<BoxId, string[]> =>
  byBox((b) => board[b].map((d) => d.id));

export const fromIds = (board: Board, ids: Record<BoxId, string[]>): Board => {
  const byId = new Map(boxIds.flatMap((box) => board[box].map((d) => [d.id, { d, box }] as const)));
  return byBox((b) =>
    ids[b].map((id) => {
      const found = byId.get(id);
      if (found === undefined) {
        throw new Error(`board: unknown draft id "${id}"`);
      }
      return found.box === b || !found.d.suggested ? found.d : { ...found.d, suggested: false };
    }),
  );
};

export const blockers = (board: Board): Blocker[] => {
  const out: Blocker[] = [];
  if (category.options.every((c) => board[c].every(isGhost))) {
    out.push({ kind: "empty" });
  }
  const unsorted = board[UNSORTED].filter((d) => !isGhost(d)).length;
  if (unsorted > 0) {
    out.push({ kind: "unsorted", count: unsorted });
  }
  const untitled = links(board).filter((l) => l.title.trim() === "");
  if (untitled.length > 0) {
    out.push({ kind: "untitled", ids: untitled.map((l) => l.id) });
  }
  // 再掲載の親は掲載の切り替えやドラッグでも枠ごとに分かれて増えるので、足すときの上限だけでは防げない
  const count = draftCount(board);
  if (count > MAX_DRAFTS) {
    out.push({ kind: "limit", count });
  }
  return out;
};

const savedLink = ({ id, url, title, hot }: Pick<Link, "id" | "url" | "title" | "hot">): Link => ({
  id,
  url,
  title,
  hot,
  initialUrl: url,
  source: { title, translation: null },
  translated: false,
});

export const fromDigest = (digest: Digest): Board => {
  const board = emptyBoard();
  for (const a of digest.articles) {
    // 編集画面の取得は表示しない記事も中身ごと返すので、ここには来ない
    if (a.concealed === true) {
      continue;
    }
    board[a.category].push({
      ...savedLink(a),
      id: freshId(board, a.id),
      suggested: false,
      category: a.originalCategory ?? a.category,
      ...(a.repost && a.originalStatus !== "published" && { unpublished: true }),
      children: a.children.map((c) => ({
        ...savedLink(c),
        category: c.category,
        ...(c.repost && { repostChild: true as const }),
        ...(c.repost && c.originalStatus !== "published" && { unpublished: true as const }),
        ...(c.hidden && { hidden: true as const }),
      })),
      ...(a.hidden && { hidden: true }),
      ...(a.repost && {
        repost: {
          category: a.originalCategory ?? a.category,
          ...(a.firstPublishedOn !== undefined && { firstPublishedOn: a.firstPublishedOn }),
          listed: a.listed,
        },
      }),
    });
  }
  return board;
};

// 再掲載の子は記事のカテゴリを書き換えないので、自分のカテゴリの枠から動かさない (specs/018 Revision 6)
const strayBox = (c: Link, box: BoxId): Category | undefined =>
  c.repostChild === true && c.category !== box ? c.category : undefined;

const splitStrays = (board: Board): Board => {
  let next = board;
  for (const box of boxIds) {
    for (const d of board[box]) {
      const { repost } = d;
      const strays =
        repost === undefined
          ? []
          : category.options.flatMap((c) => {
              const children = d.children.filter((ch) => strayBox(ch, box) === c);
              return children.length > 0 ? [{ home: c, children }] : [];
            });
      if (repost === undefined || strays.length === 0) {
        continue;
      }
      const stay = d.children.filter((ch) => strayBox(ch, box) === undefined);
      // 残る子がいなければ、カードごと移して親の行を空で残さない
      const moved = stay.length === 0 ? strays.shift() : undefined;
      next = mapDrafts(next, (x) =>
        x.id === d.id ? { ...x, children: moved?.children ?? stay } : x,
      );
      if (moved !== undefined) {
        next = moveToBoxEnd(next, d.id, moved.home);
      }
      for (const { home, children } of strays) {
        const card = {
          ...d,
          id: freshId(next, d.id),
          suggested: false,
          children,
          repost: { ...repost, listed: false },
        };
        next = replaceBox(next, home, [...next[home], card]);
      }
    }
  }
  return next;
};

// 子と一緒に別の枠へ動かした親は、元のカテゴリに掲載だけを残さない (specs/018 Revision 8)
const settleListing = (board: Board, url: string): Board => {
  const listed = parentsOf(board, url).find((d) => d.repost?.listed === true);
  const home = listed?.repost?.category;
  if (listed === undefined || home === undefined) {
    return board;
  }
  const leftHome = !board[home].some((d) => d.repost !== undefined && d.url === url);
  return leftHome && listed.children.length > 0
    ? markListed(board, listed.id, false)
    : listAtHome(board, url);
};

// 同じ親のカードは枠ごとに 1 枚にし、子も掲載もないカードは残さない
const mergeParents = (board: Board, url: string, moved: ReadonlySet<string>): Board => {
  const cards = boxIds.flatMap((box) =>
    board[box].filter((d) => d.url === url && d.repost !== undefined).map((d) => ({ box, d })),
  );
  if (cards.length < 2) {
    return board;
  }
  const listed = cards.filter(({ d }) => d.repost?.listed === true);
  const withChildren = cards.filter(({ d }) => d.children.length > 0);
  // 動かしたカードを消すと、置いた位置と、エージェントが次に使う id が失われる
  const candidates = [
    ...withChildren.filter(({ d }) => moved.has(d.id)),
    ...withChildren.filter(({ d }) => !moved.has(d.id)),
    ...listed,
  ];
  const kept = (candidates.length > 0 ? candidates : cards.slice(0, 1)).filter(
    ({ box }, i, all) => all.findIndex((k) => k.box === box) === i,
  );
  const keptIds = new Set(kept.map(({ d }) => d.id));
  const dropped = new Set(cards.map(({ d }) => d.id).filter((id) => !keptIds.has(id)));
  return byBox((box) =>
    board[box]
      .filter((d) => !dropped.has(d.id))
      .map((d) =>
        d.repost !== undefined && keptIds.has(d.id)
          ? {
              ...d,
              // 消すカードの推定の印も引き継がないと、人が確かめないまま保存される
              suggested: cards.some((k) => k.box === box && k.d.suggested),
              children: cards.filter((k) => k.box === box).flatMap((k) => k.d.children),
              repost: { ...d.repost, listed: listed.some((k) => k.box === box) },
            }
          : d,
      ),
  );
};

const movedIds = (board: Board, before: Board): ReadonlySet<string> =>
  new Set(
    boxIds.flatMap((box) =>
      board[box].filter((d) => (locate(before, d.id)?.box ?? box) !== box).map((d) => d.id),
    ),
  );

export const pinReposts = (board: Board, before: Board = board): Board => {
  const moved = movedIds(board, before);
  let next = splitStrays(board);
  for (const url of new Set(drafts(next).flatMap((d) => (d.repost === undefined ? [] : [d.url])))) {
    next = mergeParents(settleListing(next, url), url, moved);
  }
  return next;
};

export interface BoardState {
  board: Board;
  dragging: boolean;
  // ドラッグ中は board が組み替わっていくので、始める前の盤面と比べる
  before?: Board;
}
export type BoardAction = Board | ((board: Board) => Board) | { dragging: Board };

export const applyAction = (state: BoardState, action: BoardAction): BoardState => {
  const before = state.before ?? state.board;
  if (typeof action === "function") {
    const board = action(state.board);
    // ドラッグ中にまとめると掴んでいるカードが消え、Esc で戻せなくなる
    return { ...state, board: state.dragging ? board : pinReposts(board, before) };
  }
  return "dragging" in action
    ? { board: action.dragging, dragging: true, before }
    : { board: pinReposts(action, before), dragging: false };
};

// firstPublishedOn は公開の掲載のいちばん古い日なので、日付より前でなければ前の公開の掲載もない (specs/018 FR-005)
export const repostBlock = (
  board: Board,
  candidate: RepostCandidate,
  entryDate: string,
): "not-before" | "on-board" | null => {
  if (candidate.firstPublishedOn >= entryDate) {
    return "not-before";
  }
  return findDuplicate(board, candidate.url) ? "on-board" : null;
};

// 紐付けは親を上限に数えないので、上限は足すときだけ見る
export const repostAddBlock = (
  board: Board,
  candidate: RepostCandidate,
  entryDate: string,
): ReturnType<typeof repostBlock> | "limit" =>
  repostBlock(board, candidate, entryDate) ?? (draftCount(board) >= MAX_DRAFTS ? "limit" : null);

// 子の候補も単独の行にする。保存後に読むと元の親が呼び出される (specs/018 FR-004)
export const addRepost = (board: Board, candidate: RepostCandidate, id: string): Board => {
  // ピッカーが今のボードで選べない候補を弾くので、ここで断られるのは判定と押下の間にボードが変わったときだけ
  if (rejectAdd(board, candidate.url) !== null) {
    return board;
  }
  const { url, title, category: c, firstPublishedOn } = candidate;
  const draft: Draft = {
    ...savedLink({ id, url, title, hot: false }),
    suggested: false,
    category: c,
    children: [],
    repost: { category: c, firstPublishedOn, listed: true },
  };
  return replaceBox(board, c, [...board[c], draft]);
};

export const convertToReposts = (board: Board, repostable: readonly Repostable[]): Board => {
  const byUrl = new Map(repostable.map((r) => [r.url, r]));
  return pinReposts(
    mapDrafts(board, (d) => {
      const r = byUrl.get(d.url);
      return r === undefined
        ? d
        : {
            ...dropAlternate(showSource(d, { title: r.title, translation: null })),
            hot: false,
            category: r.category,
            // 子が主役の日に、親を親のカテゴリにも並べない (specs/018 FR-007)
            repost: {
              category: r.category,
              firstPublishedOn: r.firstPublishedOn,
              listed: d.children.length === 0,
            },
          };
    }),
  );
};

// 外したのに消せなかった親を、隠した行として戻す。外す前の行があれば、その枠・位置・HOT のまま戻す
export const restoreHidden = (
  board: Board,
  hideable: readonly Hideable[],
  before: Board,
): Board => {
  let next = board;
  for (const h of hideable) {
    if (links(next).some((l) => l.url === h.url)) {
      next = mapDrafts(next, (d) => (d.url === h.url ? { ...d, hidden: true } : d));
      continue;
    }
    const box = boxIds.find((b) => before[b].some((d) => d.url === h.url)) ?? h.category;
    const index = before[box].findIndex((d) => d.url === h.url);
    const old = before[box][index];
    const draft: Draft = {
      ...(old ?? {
        ...savedLink({ id: `hidden:${h.url}`, url: h.url, title: h.title, hot: false }),
        suggested: false,
        category: h.category,
      }),
      // 子はこの保存で外したか、ほかの日に載っているので連れ戻さない
      children: [],
      hidden: true,
    };
    next = replaceBox(
      next,
      box,
      next[box].toSpliced(index === -1 ? next[box].length : index, 0, draft),
    );
  }
  return next;
};

export const unhide = (board: Board, id: string): Board =>
  mapDrafts(board, (d) => {
    if (d.id !== id) {
      return d;
    }
    const { hidden: _, ...rest } = d;
    return rest;
  });

const toChildEntry = (ch: Link): ChildEntry =>
  ch.repostChild === true
    ? { repostOf: ch.url, hot: ch.hot }
    : { title: ch.title, url: ch.url, hot: ch.hot };

const toEntry = (d: Draft, c: Category): DigestEntry => {
  const children = d.children.map(toChildEntry);
  return d.repost === undefined
    ? { category: c, hot: d.hot, hidden: d.hidden === true, title: d.title, url: d.url, children }
    : { repostOf: d.url, category: c, listed: d.repost.listed, children };
};

export const toNewDigest = (board: Board, entryDate: string): DigestContent => ({
  entryDate,
  articles: category.options.flatMap((c) =>
    board[c].filter((d) => !isGhost(d)).map((d) => toEntry(d, c)),
  ),
});

// 公開ページと同じく、隠した行と公開されない記事は出さない
export const toPreview = (board: Board, entryDate: string): DraftDigest => ({
  entryDate,
  articles: category.options.flatMap((c) =>
    board[c].flatMap((d): DraftDigest["articles"] => {
      const children = d.children
        .filter((ch) => ch.unpublished !== true && ch.hidden !== true)
        .map(({ title, url, hot }) => ({ title, url, hot }));
      if (d.repost?.listed === false && children.length === 0) {
        return [];
      }
      if (d.hidden === true || d.unpublished === true) {
        return children.length > 0 || d.repost !== undefined
          ? [{ concealed: true, category: c, children }]
          : [];
      }
      return [
        {
          category: c,
          hot: d.repost === undefined && d.hot,
          repost: d.repost !== undefined,
          title: d.title,
          url: d.url,
          ...(d.repost?.firstPublishedOn !== undefined && {
            firstPublishedOn: d.repost.firstPublishedOn,
          }),
          children,
        },
      ];
    }),
  ),
});
