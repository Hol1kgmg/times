import { useEffect } from "react";
import { defineTool, registerTool } from "#/shared/lib/webmcp";
import { saveCategoryProposals } from "../api/save-category-proposals";
import { newCategoryProposals } from "./proposals";

export const useProposalTools = (enabled: boolean) => {
  useEffect(() => {
    const controller = new AbortController();
    if (enabled) {
      void registerTool(
        defineTool({
          name: "save_category_proposals",
          description:
            "カテゴリの変更候補をまとめて保存する (1 回に 100 件まで)。記事は変わらず、管理者が /admin/articles/categories で確かめてから反映する。今のカテゴリと比べずに、判定した記事をすべて渡してよい。同じ記事の未決の候補は置き換わる。保存しなかった記事を skipped で返す: same-category は今のカテゴリと同じ (未決の候補があれば取り下げる)、dismissed は管理者が見送った変更と同じで、管理者が見送りを取り消すまで未決に戻らない、not-reviewable は見直しの対象外。どれも送り直さなくてよい",
          input: newCategoryProposals,
          execute: async (input) => {
            const saved = await saveCategoryProposals({ data: input });
            return saved === undefined
              ? { error: "編集のロールでログインし直してください" }
              : JSON.stringify(saved);
          },
        }),
        controller.signal,
      );
    }
    return () => {
      controller.abort();
    };
  }, [enabled]);
};
