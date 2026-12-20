import type { z } from "zod";
import { prettifyError, toJSONSchema } from "zod";

// throw した文はエージェントに届かないので、直し方を伝えたい失敗は返り値で表す
type ToolResult = string | { error: string };

const toContent = (result: ToolResult) =>
  typeof result === "string"
    ? { content: [{ type: "text" as const, text: result }] }
    : { content: [{ type: "text" as const, text: result.error }], isError: true };

export type Tool<I extends z.ZodType> = Omit<WebMCP.ModelContextTool, "inputSchema" | "execute"> & {
  input: I;
  execute: (
    input: z.infer<I>,
    options: WebMCP.ToolExecuteCallbackOptions,
  ) => ToolResult | Promise<ToolResult>;
};

export const defineTool = <I extends z.ZodType>(tool: Tool<I>) => tool;

export const registerTool = async <I extends z.ZodType>(tool: Tool<I>, signal: AbortSignal) => {
  const context = document.modelContext;
  if (context === undefined) {
    return;
  }
  const { input, execute, ...meta } = tool;
  const { $schema: _, ...inputSchema } = toJSONSchema(input);
  try {
    await context.registerTool(
      {
        ...meta,
        inputSchema,
        // ブラウザは inputSchema に照らさず、throw した文はエージェントに届かないので、検証の失敗は isError で返す
        execute: async (raw, options) => {
          const parsed = input.safeParse(raw);
          if (!parsed.success) {
            return toContent({ error: prettifyError(parsed.error) });
          }
          return toContent(await execute(parsed.data, options));
        },
      },
      { signal },
    );
  } catch (error) {
    // 登録の途中で画面を離れて外した失敗は、外したかった結果と同じ
    if (!signal.aborted) {
      throw error;
    }
  }
};
