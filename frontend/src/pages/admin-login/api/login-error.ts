import { z } from "zod";

export const loginError = z.enum(["forbidden", "cancelled", "failed"]);
export type LoginError = z.infer<typeof loginError>;
