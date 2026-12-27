import { createServerFn } from "@tanstack/react-start";
import { rangeInput } from "../model/placements";
import { runListRegisteredDigests } from "./registered-digests.server";

export const listRegisteredDigests = createServerFn({ method: "GET" })
  .validator(rangeInput)
  .handler(async ({ data }) => await runListRegisteredDigests(data));
