import type { Plugin } from "vite";
import { defineConfig } from "vite";

import { tanstackStart } from "@tanstack/react-start/plugin/vite";

import viteReact from "@vitejs/plugin-react";

// fontsource は swap 固定で、フォント到着時に差し替わってチラつく
const fontDisplayBlock: Plugin = {
  name: "fontsource-font-display-block",
  enforce: "pre",
  transform(code, id) {
    if (!/@fontsource\/.*\.css/u.test(id)) {
      return null;
    }
    return code.replaceAll("font-display: swap;", "font-display: block;");
  },
};

// Workers の実行時にだけある組み込みモジュールで、build・dev・vitest のどれでも解決できない
export const cloudflareBuiltins: Plugin = {
  name: "cloudflare-builtins",
  resolveId: (id) => (id.startsWith("cloudflare:") ? { id, external: true } : null),
};

// デプロイ先は Cloudflare Workers (wrangler.toml)。ビルド成果物は dist/{client,server}
const config = defineConfig({
  resolve: { tsconfigPaths: true },
  // FSD: ルーティング関連は src/app/ に集約する (tsr.config.json と揃える)
  plugins: [
    fontDisplayBlock,
    cloudflareBuiltins,
    tanstackStart({
      // パスは srcDirectory (src) 基準
      router: {
        entry: "./app/router.tsx",
        routesDirectory: "./app/routes",
        generatedRouteTree: "./app/routeTree.gen.ts",
      },
    }),
    viteReact(),
  ],
  // lightningcss(cssMinify)がメディアクエリを `(width<=767px)` のようなrange構文に圧縮すると
  // Safari 16.4未満で判定されず崩れるため、明示的にターゲットを指定して従来のmax-width構文を維持する
  build: {
    cssTarget: ["safari16.3", "ios16.3"],
    // 小さなフォントの分割が CSS に埋め込まれ、使わない範囲まで全ページで読ませるため
    assetsInlineLimit: (filePath) => (/\.woff2?$/u.test(filePath) ? false : undefined),
  },
});

export default config;
