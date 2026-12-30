import { articleId } from "#/shared/api";
import { rangeInput } from "./placements";

export const reviewInput = rangeInput.safeExtend({
  cursor: articleId
    .optional()
    .describe("前の返事の next。after と before を変えずに渡すと続きを返す"),
});
