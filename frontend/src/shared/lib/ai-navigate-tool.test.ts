import { describe, expect, it } from "vitest";
import { aiRole } from "#/shared/api/schemas";
import { aiDestinations, describeAiPages } from "./ai-navigate-tool";

describe(aiDestinations, () => {
  it.each([
    { role: undefined, paths: ["/ai/login"] },
    { role: "operator", paths: ["/ai/login"] },
    { role: "collector", paths: ["/ai/login"] },
    { role: "analyst", paths: ["/ai/login", "/ai/articles"] },
    { role: "editor", paths: ["/ai/login", "/ai/articles", "/ai/category-proposals"] },
  ] as const)("offers only the pages the $role role can use", ({ role, paths }) => {
    expect(aiDestinations(role).map((p) => p.path)).toStrictEqual(paths);
  });
});

describe(describeAiPages, () => {
  // Chrome の WebMCP ガイドの推奨上限 (adr/frontend/0014)
  it("keeps the description of the destinations within 150 characters for every role", () => {
    const lengths = aiRole.options.map((r) => describeAiPages(aiDestinations(r)).length);

    expect(Math.max(...lengths)).toBeLessThanOrEqual(150);
  });
});
