import { fileURLToPath } from "node:url";
import type { StorybookConfig } from "@storybook/react-vite";
import type { Plugin, PluginOption } from "vite";

const withoutTanstack = (plugins: PluginOption[]): PluginOption[] =>
  plugins.map((p): PluginOption => {
    if (Array.isArray(p)) {
      return withoutTanstack(p);
    }
    const tanstack =
      typeof p === "object" && p !== null && "name" in p && p.name.startsWith("tanstack");
    return tanstack ? false : p;
  });

const mock = (file: string) => fileURLToPath(new URL(`mocks/${file}`, import.meta.url));

const DARK_ROOT = /@media \(prefers-color-scheme: dark\) \{\s*:root \{/u;

// prefers-color-scheme はページから変えられないので、ダークの定義を写さずアドオンの data-theme に反応させる
const themeByAttribute: Plugin = {
  name: "storybook-theme-by-attribute",
  enforce: "pre",
  transform(code, id) {
    if (!id.split("?")[0]?.endsWith("/app/styles/global.css")) {
      return null;
    }
    if (!DARK_ROOT.test(code)) {
      throw new Error("global.css にダークの :root がなく、テーマを切り替えられません");
    }
    return code
      .replace("color-scheme: light dark;", "color-scheme: light;")
      .replace(DARK_ROOT, '@media all { :root[data-theme="dark"] { color-scheme: dark;');
  },
};

const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  stories: ["../src/**/*.stories.tsx"],
  staticDirs: ["../public"],
  addons: ["@storybook/addon-themes"],
  // vite.config.ts をそのまま読むと TanStack Start がサーバーとルート生成を Storybook 内で動かして壊れる
  viteFinal: (vite) => ({
    ...vite,
    plugins: [themeByAttribute, ...withoutTanstack(vite.plugins ?? [])],
    resolve: {
      ...vite.resolve,
      // サーバー関数と react-start は Node 専用の処理を読み込む。sb.mock は dev の依存スキャンに効かないので alias で差し替える
      alias: [
        { find: /^@tanstack\/react-start$/u, replacement: mock("react-start.ts") },
        { find: /^#\/shared\/api$/u, replacement: mock("shared-api.ts") },
        { find: /^#\/shared\/auth$/u, replacement: mock("shared-auth.ts") },
      ],
    },
  }),
};

export default config;
