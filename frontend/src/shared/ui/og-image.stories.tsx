import "@fontsource/klee-one/600.css";
import type { Meta, StoryObj } from "@storybook/react-vite";
import background from "../../../scripts/og-bg.jpg";

// ponytail: 本番の画像は backend/internal/feed が Go で描く。ここは配置を決めるための見本で、決めた値を Go に写す (#294)
const W = 1200;
const H = 630;
const box = { left: W * 0.05, top: H * 0.1, width: W * 0.9, height: H * 0.8 };
const outline = [
  [2, 0],
  [-2, 0],
  [0, 2],
  [0, -2],
]
  .map(([x, y]) => `drop-shadow(${x}px ${y}px 0 #fff)`)
  .join(" ");

const MAX_TITLES = 2;

const OgImage = ({
  date,
  titles,
  articleCount,
}: {
  date: string;
  titles: string[];
  articleCount: number;
}) => {
  const others = articleCount - Math.min(titles.length, MAX_TITLES);
  return (
    <div
      style={{
        position: "relative",
        width: W,
        height: H,
        overflow: "hidden",
        color: "#fff",
        fontFamily: '"Klee One"',
        fontWeight: 600,
        background: `linear-gradient(rgb(0 0 0 / 0.5), rgb(0 0 0 / 0.5)), url(${background}) center / cover`,
      }}
    >
      <img
        alt=""
        height={85}
        src="/logo.png"
        style={{ position: "absolute", top: 16, right: 16, filter: outline }}
        width={336}
      />
      <p
        style={{
          position: "absolute",
          left: box.left,
          top: H / 2,
          translate: "0 -50%",
          margin: 0,
          fontSize: 70,
          lineHeight: 1,
        }}
      >
        {date}
      </p>
      <div
        style={{
          position: "absolute",
          left: box.left,
          bottom: H - box.top - box.height,
          width: box.width,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        {titles.slice(0, MAX_TITLES).map((t, i) => (
          <p
            // 同じタイトルの記事が並ぶ日もあるので、並び順で見分ける
            key={i}
            style={{
              margin: 0,
              fontSize: 30,
              lineHeight: 1.4,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {t}
          </p>
        ))}
        {others > 0 && (
          <p style={{ margin: 0, fontSize: 24, lineHeight: 1.4 }}>ほか{others}個の記事</p>
        )}
      </div>
    </div>
  );
};

const meta = {
  component: OgImage,
  parameters: { layout: "centered" },
  args: { date: "2026.11.27(金)", titles: [], articleCount: 12 },
} satisfies Meta<typeof OgImage>;
export default meta;

type Story = StoryObj<typeof meta>;

export const TwoTitles: Story = {
  args: {
    titles: [
      "YouTube DevPay - Suicaはなぜ運賃の計算を遠くのサーバーへ移行しているのか",
      "GitHub Actions の lockfile と workflow 定義がずれたとき何が起こるのか - blog.example.com",
    ],
  },
};

// HOT のない日は先頭の記事を 1 件だけ出す
export const NoHot: Story = {
  args: { titles: ["TypeScript 6.0 の新機能まとめ"] },
};
