import { digest } from "#/shared/api";
import { fixture } from "#storybook/fixture";
import type { Exchange } from "../model/history";
import { parseHistory } from "../model/history";

const article = (n: number, title: string, url: string) => ({
  id: `00000000-0000-4000-8001-${String(n).padStart(12, "0")}`,
  category: "UIデザイン" as const,
  hot: false,
  repost: false,
  hidden: false,
  listed: true,
  originalStatus: "published" as const,
  title,
  url,
  children: [],
});

export const digests = [
  fixture(digest, {
    id: "00000000-0000-4000-8000-000000000001",
    entryDate: "2026-11-20",
    status: "published",
    articles: [
      article(1, "パスキーの仕組みをちゃんと理解する", "https://example.com/passkey"),
      article(2, "CSS の @starting-style", "https://example.org/css"),
      article(3, "CSS の field-sizing で入力欄を伸ばす", "https://example.org/field-sizing"),
    ],
  }),
];

const pick = (n: number, entryDate: string, reason: string) => ({
  articleId: `00000000-0000-4000-8001-${String(n).padStart(12, "0")}`,
  entryDate,
  reason,
});

export const asked = (n: number, question: string, picks: ReturnType<typeof pick>[]) => ({
  id: `00000000-0000-4000-8002-${String(n).padStart(12, "0")}`,
  askedAt: `2026-12-0${n}T05:05:00.000Z`,
  question,
  picks,
});

// 古い順。3 件目の 2 つ目の推薦は読み込んだ範囲 (2026-11-20) の外で、いまは公開してない記事の行になる
export const storedHistory = [
  asked(1, "CSS で入力欄を中身に合わせて伸ばしたい", [
    pick(3, "2026-11-20", "field-sizing で入力欄を伸ばす方法そのものだからです"),
    pick(2, "2026-11-20", "出てくるときのアニメーションも合わせて読めるからです"),
  ]),
  asked(2, "Rust の所有権がよく分からない", []),
  asked(3, "ログインをパスワードなしにしたい", [
    pick(1, "2026-11-20", "パスキーの仕組みから説明してるからです"),
    pick(4, "2020-01-01", "前に載った認証の記事です"),
  ]),
];

export const sessions: Exchange[] = parseHistory(storedHistory).map((x) => ({ ...x, saved: true }));

export const fullHistory = Array.from({ length: 30 }, (_, i) => ({
  ...storedHistory[0],
  id: `00000000-0000-4000-8003-${String(i + 1).padStart(12, "0")}`,
  question: `CSS で入力欄を中身に合わせて伸ばしたい (${i + 1})`,
}));
