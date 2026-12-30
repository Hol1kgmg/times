import type { Digest } from "#/shared/api";
import { digestPage } from "#/shared/api/schemas";
import { aiBackendFetch } from "#/shared/auth/index.server";
import type { RangeInput } from "../model/placements";

export const runListRegisteredDigests = async ({
  after,
  before,
}: RangeInput): Promise<Digest[] | undefined> => {
  const res = await aiBackendFetch(`/digests/range?${new URLSearchParams({ after, before })}`);
  return res && digestPage.parse(await res.json()).digests;
};
