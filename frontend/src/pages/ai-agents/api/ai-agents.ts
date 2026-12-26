import { Result } from "@praha/byethrow";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  aiAgentId,
  aiAgentList,
  aiSessionHours,
  issuedAiAgent,
  newAiAgent,
} from "#/shared/api/schemas";
import { BackendProblemError, backendFetch, unwrapBackend } from "#/shared/api/index.server";
import { requireAdminToken } from "#/shared/auth/index.server";

const json = (method: string, body: unknown) => ({
  method,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export const listAiAgents = createServerFn({ method: "GET" }).handler(async () => {
  const res = unwrapBackend(await backendFetch("/ai-agents", {}, { token: requireAdminToken() }));
  return { agents: aiAgentList.parse(await res.json()).items, serverNow: Date.now() };
});

// 名前の重複だけは直し方が違うので、例外にせず返す
export const createAiAgent = createServerFn({ method: "POST" })
  .validator(newAiAgent)
  .handler(async ({ data }) => {
    const result = await backendFetch("/ai-agents", json("POST", data), {
      token: requireAdminToken(),
    });
    if (
      Result.isFailure(result) &&
      result.error instanceof BackendProblemError &&
      result.error.problem?.type === "/problems/ai-agent-name-taken"
    ) {
      return { nameTaken: true as const };
    }
    const { token } = issuedAiAgent.parse(await unwrapBackend(result).json());
    return { nameTaken: false as const, token };
  });

export const reissueAiAgentToken = createServerFn({ method: "POST" })
  .validator(z.object({ id: aiAgentId, sessionHours: aiSessionHours }))
  .handler(async ({ data: { id, sessionHours } }) => {
    const res = unwrapBackend(
      await backendFetch(`/ai-agents/${id}/token`, json("POST", { sessionHours }), {
        token: requireAdminToken(),
      }),
    );
    return issuedAiAgent.parse(await res.json());
  });

export const revokeAiAgent = createServerFn({ method: "POST" })
  .validator(z.object({ id: aiAgentId }))
  .handler(async ({ data: { id } }) => {
    unwrapBackend(
      await backendFetch(
        `/ai-agents/${id}/token`,
        { method: "DELETE" },
        { token: requireAdminToken() },
      ),
    );
  });

export const deleteAiAgent = createServerFn({ method: "POST" })
  .validator(z.object({ id: aiAgentId }))
  .handler(async ({ data: { id } }) => {
    unwrapBackend(
      await backendFetch(`/ai-agents/${id}`, { method: "DELETE" }, { token: requireAdminToken() }),
    );
  });
