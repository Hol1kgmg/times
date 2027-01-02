import { createFileRoute } from "@tanstack/react-router";
// 既定の入口は実行環境の Temporal を優先し、Workers が壊れた Temporal を出した障害 (2026-07) を踏む
import { Temporal } from "temporal-polyfill/implementation";
import { CategoryCheckPage } from "#/pages/category-check";

export const Route = createFileRoute("/_shell/_admin/admin/articles/category-check")({
  // 部品の中で決めると、日付をまたぐときにサーバーとブラウザの描画が食い違う
  loader: () => {
    const today = Temporal.Now.plainDateISO("Asia/Tokyo");
    return { from: today.subtract({ months: 1 }).toString(), to: today.toString() };
  },
  component: CategoryCheckPage,
});
