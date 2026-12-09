// LanguageModel に触るのはこのファイルだけ (adr/frontend/0016)
export type PromptAvailability = Availability;

export interface PromptSession {
  clone: (options: { signal: AbortSignal }) => Promise<PromptSession>;
  prompt: (
    input: string,
    options: { responseConstraint: Record<string, unknown>; signal: AbortSignal },
  ) => Promise<string>;
  destroy: () => void;
}

// availability と create に同じものを渡さないと、使えるのに使えないと返る (developer.chrome.com/docs/ai/prompt-api)
const languages = {
  expectedInputs: [{ type: "text", languages: ["ja"] }],
  expectedOutputs: [{ type: "text", languages: ["ja"] }],
} satisfies LanguageModelCreateCoreOptions;

export const promptAvailability = async (): Promise<PromptAvailability> =>
  "LanguageModel" in globalThis ? await LanguageModel.availability(languages) : "unavailable";

export const createPromptSession = async ({
  system,
  signal,
  onProgress,
}: {
  system: string;
  signal: AbortSignal;
  onProgress?: (loaded: number) => void;
}): Promise<PromptSession> =>
  // ponytail: 入力の量は候補の件数とタイトルの長さで抑えるだけ。QuotaExceededError が出るなら measureContextUsage() で候補を減らす
  await LanguageModel.create({
    ...languages,
    initialPrompts: [{ role: "system", content: system }],
    signal,
    monitor: (m) => {
      m.addEventListener("downloadprogress", (e) => {
        onProgress?.(e.loaded);
      });
    },
  });
