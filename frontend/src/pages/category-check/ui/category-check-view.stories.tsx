import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect } from "react";
import type { ComponentProps } from "react";
import { fireEvent, fn, screen, userEvent } from "storybook/test";
import { z } from "zod";
import { articleId, category } from "#/shared/api/schemas";
import type { Category } from "#/shared/api";
import { toast, Toaster } from "#/shared/ui/toast";
import type { Answer, CheckArticle } from "../model/check";
import { CategoryCheckView } from "./category-check-view";

type Props = ComponentProps<typeof CategoryCheckView>;

const answer = (choice: Category, probability: number, current: Category): Answer => {
  const others = category.options.filter((c) => c !== choice && c !== current);
  const rest = 1 - probability;
  const currentShare = choice === current ? 0 : rest * 0.7;
  const share = (rest - currentShare) / others.length;
  const of = (c: Category) => {
    if (c === choice) {
      return probability;
    }
    return c === current ? currentShare : share;
  };
  return {
    choice,
    probabilities: z
      .record(category, z.number())
      .parse(Object.fromEntries(category.options.map((c) => [c, of(c)]))),
  };
};

const samples: [title: string, current: Category, choice: Category, probability: number][] = [
  [
    "コードレビューを速く回すために、チームで決めた 5 つのこと",
    "開発技術",
    "チーム・キャリア",
    0.86,
  ],
  ["パスキーの認証フローを図で理解する", "セキュリティ", "開発技術", 0.71],
  ["OKLCH で作る、見分けやすい配色", "開発技術", "デザイン", 0.64],
  ["MCP サーバーの権限を安全に設計する", "開発技術", "AI", 0.42],
  ["npm パッケージの乗っ取りで起きたこと", "開発技術", "セキュリティ", 0.97],
  ["CSS の新しい if() 関数を試す", "開発技術", "開発技術", 0.93],
  ["議事録を自動でまとめるサービスを試した", "AI", "面白そうなツール・サービス", 0.55],
  [
    "Staff Engineer として働く: 技術の深さと組織への広がりを両立させるために、最初の半年でやったこととやらなかったこと",
    "その他",
    "チーム・キャリア",
    0.48,
  ],
  ["ローカルで動く小さな言語モデルを比べる", "AI", "AI", 0.99],
  ["ターミナルで使えるファイルマネージャー", "開発技術", "面白そうなツール・サービス", 0.78],
];

const articles: CheckArticle[] = Array.from({ length: 40 }, (_, i) => {
  const [title, current] = samples[i % samples.length] ?? samples[0];
  return {
    id: articleId.parse(`00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`),
    title: i < samples.length ? title : `${title} (${Math.floor(i / samples.length) + 1})`,
    url: `https://example.com/articles/${i + 1}`,
    category: current,
  };
});

const indexOf = (article: CheckArticle) => articles.findIndex((a) => a.id === article.id);

const judge: Props["onJudge"] = async (batch) =>
  await Promise.resolve(
    batch.map((a) => {
      const [, current, choice, probability] = samples[indexOf(a) % samples.length];
      return answer(choice, probability, current);
    }),
  );

const wait = async (ms: number) => {
  // oxlint-disable-next-line promise/avoid-new -- setTimeout を待つ標準の API がブラウザにない
  await new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
};

const forever = async () => await Promise.race<never>([]);

// fn の型のままだと、story ごとに素の関数へ差し替えられない
const args: Props = {
  initialPeriod: { from: "2026-12-01", to: "2026-12-31" },
  onLoad: fn<Props["onLoad"]>(async () => await Promise.resolve(articles)),
  onJudge: fn<Props["onJudge"]>(judge),
  onApply: fn<Props["onApply"]>(async () => await Promise.resolve([])),
  onDownload: fn<Props["onDownload"]>(),
};

const meta = {
  component: CategoryCheckView,
  args,
  render: (props) => <WithToaster {...props} />,
} satisfies Meta<typeof CategoryCheckView>;
export default meta;

type Story = StoryObj<typeof meta>;

const WithToaster = (props: Props) => {
  // キューはモジュールに 1 つなので、前の story の失敗のトーストが残らないように消す
  useEffect(() => toast.clear, []);
  return (
    <>
      <CategoryCheckView {...props} />
      <Toaster />
    </>
  );
};

const run = async () => {
  await userEvent.click(screen.getByRole("button", { name: "判定する" }));
};
const runAndOpenArticles = async () => {
  await run();
  await userEvent.click(await screen.findByRole("tab", { name: "記事ごと" }));
};
const runAndApply = async () => {
  await run();
  await userEvent.click(await screen.findByRole("button", { name: /件を反映$/u }));
  await userEvent.click(await screen.findByRole("button", { name: "反映する" }));
};

export const BeforeRun: Story = {};

/** 1 回ごとに待たせるので、進み具合・中止・続きからの判定を手で試せる */
export const Slow: Story = {
  args: {
    onLoad: async () => {
      await wait(1000);
      return articles;
    },
    onJudge: async (batch) => {
      await wait(1500);
      return await judge(batch);
    },
    onApply: async () => {
      await wait(1500);
      return [];
    },
  },
  play: run,
};

export const Loading: Story = {
  args: { onLoad: forever },
  play: run,
};

export const Judging: Story = {
  args: {
    onJudge: async (batch) =>
      batch[0] !== undefined && indexOf(batch[0]) >= 20 ? await forever() : await judge(batch),
  },
  play: run,
};

export const Result: Story = { play: run };

export const Articles: Story = { play: runAndOpenArticles };

export const HigherThreshold: Story = {
  play: async () => {
    await run();
    await fireEvent.change(await screen.findByRole("slider"), { target: { value: "0.8" } });
  },
};

export const TypedThreshold: Story = {
  play: async () => {
    await run();
    const input = await screen.findByRole("spinbutton", { name: "しきい値 (%)" });
    await userEvent.clear(input);
    await userEvent.type(input, "63");
  },
};

export const Sorted: Story = {
  play: async () => {
    await runAndOpenArticles();
    await userEvent.click(await screen.findByRole("columnheader", { name: "AI" }));
  },
};

export const NoDifference: Story = {
  args: {
    onJudge: async (batch) =>
      await Promise.resolve(batch.map((a) => answer(a.category, 0.9, a.category))),
  },
  play: runAndOpenArticles,
};

export const NoArticles: Story = {
  args: { onLoad: async () => await Promise.resolve([]) },
  play: run,
};

export const LoadFailed: Story = {
  args: { onLoad: async () => await Promise.reject(new Error("network")) },
  play: run,
};

/** 判定できなかった記事は、まとめの割合から除く */
export const PartlyNotJudged: Story = {
  args: {
    onJudge: async (batch) => {
      const answers = await judge(batch);
      return answers.map((a, i) => (i % 4 === 1 ? ("failed" as const) : a));
    },
  },
  play: run,
};

/** 途中で通信が切れても、そこまでの結果を見られて、続きから判定できる */
export const Interrupted: Story = {
  args: {
    onJudge: async (batch) =>
      batch[0] !== undefined && indexOf(batch[0]) >= 20
        ? await Promise.reject(new Error("network"))
        : await judge(batch),
  },
  play: run,
};

export const Confirming: Story = {
  play: async () => {
    await run();
    await userEvent.click(await screen.findByRole("button", { name: /件を反映$/u }));
  },
};

/** 最初の 10 件が終わり、次の 10 件を反映しているところ */
export const Applying: Story = {
  args: {
    onApply: (() => {
      let calls = 0;
      return async () => {
        calls += 1;
        return calls % 2 === 1 ? await Promise.resolve([]) : await forever();
      };
    })(),
  },
  play: runAndApply,
};

export const Applied: Story = { play: runAndApply };

export const PartlyRejected: Story = {
  args: {
    onApply: async (changes) =>
      await Promise.resolve([
        { articleId: changes[0].articleId, reason: "category-changed" as const },
        { articleId: changes[1].articleId, reason: "not-reviewable" as const },
        { articleId: changes[2].articleId, reason: "unexpected" as const },
      ]),
  },
  play: runAndApply,
};

export const ApplyFailed: Story = {
  args: { onApply: async () => await Promise.reject(new Error("network")) },
  play: runAndApply,
};
