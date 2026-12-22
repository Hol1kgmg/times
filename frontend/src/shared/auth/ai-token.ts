import { z } from "zod";

// 管理者専用の関数に渡せないよう、AdminToken と型を分ける
const AiTokenBrand = Symbol("AiToken");
export const aiToken = z.string().min(1).brand<typeof AiTokenBrand>();
export type AiToken = z.infer<typeof aiToken>;
