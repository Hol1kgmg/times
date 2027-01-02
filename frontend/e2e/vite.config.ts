import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import config, { cloudflareBuiltins } from "../vite.config.ts";

const fake = fileURLToPath(new URL("cloudflare-workers.ts", import.meta.url));

const fakeWorkers: Plugin = {
  name: cloudflareBuiltins.name,
  resolveId: (id) => (id === "cloudflare:workers" ? fake : null),
};

export default defineConfig({
  ...config,
  // 足すと名前の並びが変わり、開発用の dev server と共有する依存のキャッシュが作り直される
  // oxlint-disable-next-line typescript/promise-function-async -- 中身を待たずに、並びのまま渡すだけ
  plugins: config.plugins?.map((plugin) => (plugin === cloudflareBuiltins ? fakeWorkers : plugin)),
});
