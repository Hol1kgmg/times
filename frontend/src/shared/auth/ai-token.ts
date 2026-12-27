import { z } from "zod";

const AiTokenBrand = Symbol("AiToken");
// 管理者専用の関数に渡せないよう、AdminToken と型を分ける。形は backend の auth.NewToken (base64url の 43 文字) で、違う値で backend を呼ばない
export const aiToken = z
  .string()
  .regex(/^[\w-]{43}$/u)
  .brand<typeof AiTokenBrand>();
export type AiToken = z.infer<typeof aiToken>;
