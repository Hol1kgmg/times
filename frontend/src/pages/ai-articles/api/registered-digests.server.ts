import { Result } from "@praha/byethrow";
import type { Digest } from "#/shared/api";
import { digestPage } from "#/shared/api/schemas";
import { SessionExpiredError, backendFetch, unwrapBackend } from "#/shared/api/index.server";
import { readAiToken } from "#/shared/auth/index.server";
import type { RangeInput } from "../model/placements";

// 401 はロール違いでも返るので Cookie を消さない。消すとほかのロールのログインまで終わる
export const runListRegisteredDigests = async ({
  after,
  before,
}: RangeInput): Promise<Digest[] | undefined> => {
  const token = readAiToken();
  if (token === undefined) {
    return undefined;
  }
  const query = new URLSearchParams({ after, before });
  const result = await backendFetch(`/digests/range?${query}`, undefined, {
    token,
  });
  if (Result.isFailure(result) && result.error instanceof SessionExpiredError) {
    return undefined;
  }
  return digestPage.parse(await unwrapBackend(result).json()).digests;
};
