import type { Category } from "#/shared/api";

// 正式な名前は 7 列に並べると入らない
export const shortNames: Record<Category, string> = {
  セキュリティ: "セキュリティ",
  開発技術: "開発技術",
  デザイン: "デザイン",
  AI: "AI",
  "チーム・キャリア": "チーム",
  "面白そうなツール・サービス": "ツール",
  その他: "その他",
};
