import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

// public/og.png と透過のロゴ public/logo.png、フィード画像の下地 backend/internal/feed/og-base.png を書き出す。just fe-og-image から呼ぶ
// ロゴはアニメーション中の、ワードマークが右に傾きベルが振り切った瞬間で止める
const LOGO_DURATION_MS = 2100;
const LOGO_PAUSE_AT = 0.65;

const logoSvg = readFileSync("../docs/logo.svg", "utf-8");
const logo = (width: number) =>
  logoSvg.replace('viewBox="0 0 1100 512"', `viewBox="100 118 985 250" width="${width}"`);
const kleeOneCss = path.resolve("node_modules/@fontsource/klee-one/400.css");

const page = (frameCss: string, body: string) => `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="file://${kleeOneCss}">
<style>
  body { margin: 0; width: 1200px; height: 630px; font-family: "Klee One";
    background: linear-gradient(135deg, #ff6b35, #fff4ee 120%); }
  .frame { position: absolute; inset: 32px; background: #fff; border-radius: 24px;
    display: flex; flex-direction: column; align-items: center; ${frameCss} }
  p { margin: 0; font-size: 36px; line-height: 1.6; color: #444; text-align: center; }
</style>
<div class="frame">${body}</div>`;

const description =
  "Web アプリ開発者が見かけて気になった<br>技術や趣味の記事を、日ごとにゆるくまとめてます。";
const LOGO_PNG = "public/logo.png";
// 日付と記事のタイトルは backend/internal/feed が描くので、下地は写真とロゴだけにする。配置は shared/ui/og-image.stories.tsx で決めた
const feedBase = `<!doctype html><body style="margin: 0; width: 1200px; height: 630px;
  background: linear-gradient(rgb(255 255 255 / 0.45), rgb(0 0 0 / 0.5) 50%, rgb(0 0 0 / 0.8)), url(file://${path.resolve("scripts/og-bg.jpg")}) center / cover">
<img src="file://${path.resolve(LOGO_PNG)}" width="336" style="position: absolute; top: 16px; right: 16px;
  filter: drop-shadow(2px 0 0 #fff) drop-shadow(-2px 0 0 #fff) drop-shadow(0 2px 0 #fff) drop-shadow(0 -2px 0 #fff)">`;
const outputs = {
  "public/og.png": page("justify-content: center; gap: 40px;", `${logo(760)}<p>${description}</p>`),
  "../backend/internal/feed/og-base.png": feedBase,
};

// ベルの縁の白は透過の背景で白い枠として残るので、白で塗らず下の面を切り抜く
const cutBellGap = () => {
  const icon = document.querySelector<SVGGraphicsElement>("#icon");
  const body = document.querySelector<SVGGraphicsElement>("#bell-body");
  const gap = document.querySelector("#bell-gap");
  const defs = icon?.ownerSVGElement?.querySelector("defs");
  const iconCtm = icon?.getCTM();
  const bodyCtm = body?.getCTM();
  const bell = gap?.nextElementSibling;
  if (!icon || !body || !gap || !defs || !iconCtm || !bodyCtm || !bell) {
    throw new Error("docs/logo.svg のベルの構造が変わった");
  }
  const knobs = [...body.querySelectorAll("circle")];
  const [gapHole = "", ...knobHoles] = [gap, ...knobs].map((s) => {
    const hole = s.cloneNode();
    if (!(hole instanceof Element)) {
      throw new TypeError("cloneNode of an Element must be an Element");
    }
    hole.removeAttribute("id");
    hole.setAttribute("fill", "#000");
    hole.setAttribute("stroke", "#000");
    return hole.outerHTML;
  });
  const { a, b, c, d, e, f } = iconCtm.inverse().multiply(bodyCtm);
  const area = 'x="-2000" y="-2000" width="5000" height="5000"';
  const mask = (id: string, content: string) =>
    `<mask id="${id}" maskUnits="userSpaceOnUse" ${area}><rect ${area} fill="#fff"/>${content}</mask>`;
  defs.insertAdjacentHTML(
    "beforeend",
    mask(
      "cut-icon",
      `<g transform="matrix(${[a, b, c, d, e, f].join(" ")})">${gapHole}${knobHoles.join("")}</g>`,
    ) + mask("cut-bell", knobHoles.join("")),
  );
  icon.setAttribute("mask", "url(#cut-icon)");
  bell.setAttribute("mask", "url(#cut-bell)");
  gap.remove();
  for (const knob of knobs) {
    knob.removeAttribute("stroke");
  }
};

// file:// の CSS は about:blank から読めないので、HTML も file:// で開く
const dir = mkdtempSync(path.join(tmpdir(), "og-"));
const browser = await chromium.launch();
const shoot = async (out: string, html: string) => {
  const file = path.join(dir, `${path.basename(out)}.html`);
  writeFileSync(file, html);
  const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await tab.goto(`file://${file}`);
  await tab.evaluate(async () => await document.fonts.ready);
  await tab.evaluate((t) => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = t;
    }
  }, LOGO_DURATION_MS * LOGO_PAUSE_AT);
  if (out === LOGO_PNG) {
    await tab.evaluate(cutBellGap);
  }
  await (out === LOGO_PNG ? tab.locator("svg") : tab).screenshot({
    path: out,
    omitBackground: true,
  });
  await tab.close();
};
try {
  // フィードの下地は書き出したロゴを読むので、ロゴを先に作る
  await shoot(LOGO_PNG, `<!doctype html><body style="margin: 0">${logo(1200)}</body>`);
  await Promise.all(
    Object.entries(outputs).map(async ([out, html]) => {
      await shoot(out, html);
    }),
  );
} finally {
  await browser.close();
  rmSync(dir, { recursive: true });
}
