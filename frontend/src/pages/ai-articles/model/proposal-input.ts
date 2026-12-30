import { z } from "zod";
import { articleId } from "#/shared/api";

export const proposalInput = z.object({
  ids: articleId.array().min(1).max(50).describe("管理者から渡された候補の ID (記事の ID)"),
});
