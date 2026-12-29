import { z } from "zod";
import { categoryFromAnswer, choiceAnswer } from "./category-answer";
import type { Category } from "./schemas";
import { workersAi } from "./workers-ai.server";

const criteria = {
  セキュリティ:
    "脆弱性、攻撃・インシデント、対策が中心の記事。セキュリティリリースの告知、認証局、漏洩したキーの対策、AI やライブラリの脆弱性も含む",
  開発技術:
    "作り方・技術の記事: 言語、フレームワーク、ライブラリ、HTML・CSS などの Web 標準、設計、テスト、DB、インフラ、CI。新登場やリリース情報、プロジェクトに組み込む開発ツール (Vite、ESLint、Docker、Terraform など)、AI で作ったものの設計や実装も含む。プロジェクトマネジメントや開発の進め方はチーム・キャリア",
  UIデザイン:
    "見た目や操作感の判断が中心の記事: UI・UX の考え方、デザイナー向けの解説、アイコンやフォントなどの素材。CSS の仕様や実装方法は開発技術",
  AI: "モデル、エージェント、MCP、Skill 自体が中心の記事: 仕組み、作り方、使い方、新登場。AI が部品にすぎないアプリの紹介は面白そうなツール・サービス、AI を使った開発の進め方・運用手法はチーム・キャリア",
  "チーム・キャリア":
    "人・チーム・開発の進め方が中心の記事: 組織、開発体制、プロジェクトマネジメント、開発プロセスやチームの運用、AI を使った開発の進め方・運用手法、キャリア、働き方、学び方、登壇や執筆の工夫。AI の導入でチームや分担がどう変わったかも含む",
  "面白そうなツール・サービス":
    "単体で使うものの紹介と更新: アプリ、CLI、エディタ、ターミナル、Web サービス、SaaS。言語・フレームワーク・ライブラリなどコードに組み込むものは開発技術",
  その他: "上のどれでもない記事: ゲーム、ガジェットなど",
} satisfies Record<Category, string>;

const answers = z.object({ answers: z.object({ category: choiceAnswer }) });

export const suggestCategoryWithAi = async (article: {
  url: string;
  title: string;
}): Promise<Category | null> => {
  const ai = await workersAi();
  if (ai === null) {
    return null;
  }
  const res = await ai.run("@cf/cloudflare/clef", {
    model: "clef",
    state: article,
    questions: {
      category: {
        type: "choice",
        instructions:
          "この記事は何について知れる記事か。複数に当てはまるときは、セキュリティ、チーム・キャリア、AI、UIデザイン、面白そうなツール・サービス、開発技術、その他の順に見て、最初に当てはまるものを選ぶ",
        criteria,
      },
    },
  });
  return categoryFromAnswer(answers.parse(res).answers.category);
};
