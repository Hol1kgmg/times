import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";

// public/favicon.svg から PWA と iOS ホーム画面のアイコンを書き出す。just fe-pwa-icons から呼ぶ
// 絵は描き直さず favicon.svg をそのまま入れ子にして、縮尺と背景だけを変える
const favicon = readFileSync("public/favicon.svg", "utf-8");
const viewBox = /viewBox="(?<box>[^"]+)"/u.exec(favicon)?.groups?.box;
// 角丸のタイルの色。maskable と apple-touch-icon の背景を同じ色で塗り、タイルの縁を見えなくする
const tileColor = /<rect[^>]*fill="(?<color>#[0-9A-Fa-f]{6})"/u.exec(favicon)?.groups?.color;
const inner = /<svg[^>]*>(?<body>[\s\S]*)<\/svg>/u.exec(favicon)?.groups?.body;
if (viewBox === undefined || tileColor === undefined || inner === undefined) {
  throw new Error("public/favicon.svg の構造が変わった");
}

// maskable はマスクで切られない範囲が中心から半径 40% の円。favicon の中で中心から最も遠いのは右上の黄色いドットで、
// タイルの辺を 100 とすると中心から 59.8 (中心までの 50.5 + 半径 9.3) にある。40 / 59.8 ≈ 0.669 なので少し余裕を持たせる
const MASKABLE_SCALE = 0.66;

const icon = (size: number, scale: number, background: boolean) => {
  const art = size * scale;
  const offset = (size - art) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display: block">
  ${background ? `<rect width="${size}" height="${size}" fill="${tileColor}"/>` : ""}
  <svg x="${offset}" y="${offset}" width="${art}" height="${art}" viewBox="${viewBox}">${inner}</svg>
</svg>`;
};

const outputs: { out: string; size: number; svg: string }[] = [
  // any は favicon そのままで、角は透過にする
  { out: "public/pwa-icon-192.png", size: 192, svg: icon(192, 1, false) },
  { out: "public/pwa-icon-512.png", size: 512, svg: icon(512, 1, false) },
  { out: "public/pwa-icon-maskable-512.png", size: 512, svg: icon(512, MASKABLE_SCALE, true) },
  // iOS は透過を黒で埋めて自前で角を丸めるので、正方形いっぱいに塗る
  { out: "public/apple-touch-icon.png", size: 180, svg: icon(180, 1, true) },
];

const browser = await chromium.launch();
try {
  await Promise.all(
    outputs.map(async ({ out, size, svg }) => {
      const tab = await browser.newPage({ viewport: { width: size, height: size } });
      await tab.setContent(`<!doctype html><body style="margin: 0">${svg}</body>`);
      await tab.screenshot({ path: out, omitBackground: true });
      await tab.close();
    }),
  );
} finally {
  await browser.close();
}
