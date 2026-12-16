import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link } from "react-aria-components";
// バレルは server function も再エクスポートしていて、Storybook で Start のサーバー実装まで引き込むため
import { category } from "#/shared/api/schemas";
import { AUTHOR_URL, FEED_PATH, SITE_NAME, SITE_URL } from "#/shared/config/site";
import { RouterLink } from "#/shared/ui/router-link";
import styles from "./site-info-page.module.css";

const SITE_INFO = {
  about: {
    title: "このサイトについて",
    description: "z-times.dev が何を載せてて、どのくらい更新してて、誰がどう作ってるかの説明です。",
  },
  contact: {
    title: "お問い合わせ",
    description: "z-times.dev への連絡のしかたと、載せた記事を外してほしいときの頼み方です。",
  },
  feedback: {
    title: "フィードバックを送る",
    description: "z-times.dev への意見や改善案、不具合を送るフォームです。返事はしません。",
  },
  privacy: {
    title: "プライバシーポリシー",
    description:
      "z-times.dev が計測で集めてる情報、ブラウザに保存するもの、ほかのサービスへ渡るものです。",
  },
};

export const siteInfoHead = (page: keyof typeof SITE_INFO) => {
  const { title, description } = SITE_INFO[page];
  const url = `${SITE_URL}/${page}`;
  return {
    meta: [
      { title: `${title} | ${SITE_NAME}` },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
    ],
    links: [{ rel: "canonical", href: url }],
  };
};

const Page = ({ title, children }: { title: string; children: ReactNode }) => (
  <article className={styles.page}>
    <h1 className={styles.heading}>{title}</h1>
    {children}
  </article>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className={styles.section}>
    <h2 className={styles.sectionHeading}>{title}</h2>
    {children}
  </section>
);

const P = ({ children }: { children: ReactNode }) => <p className={styles.body}>{children}</p>;

const GitHub = ({ children }: { children: ReactNode }) => (
  <Link className={styles.link} href={AUTHOR_URL} rel="noopener noreferrer" target="_blank">
    {children}
  </Link>
);

const Contact = () => (
  <RouterLink className={styles.link} to="/contact">
    お問い合わせ
  </RouterLink>
);

const Feedback = () => (
  <RouterLink className={styles.link} to="/feedback">
    フィードバックを送る
  </RouterLink>
);

const TALLY_FORM =
  "https://tally.so/embed/jeQNla?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1";
const TALLY_SCRIPT = "https://tally.so/widgets/embed.js";

declare global {
  interface Window {
    Tally?: { loadEmbeds: () => void };
  }
}

let tallyScriptFailed = false;

// 広告ブロックなどで embed.js が読めなくても、高さが固定のままフォームは出す
const showFormsWithoutScript = () => {
  for (const iframe of document.querySelectorAll("iframe[data-tally-src]:not([src])")) {
    iframe.setAttribute("src", TALLY_FORM);
  }
};

// 高さを中身に合わせるのは Tally の embed.js だけなので、src ではなく data-tally-src を渡して読み込ませる
const TallyForm = () => {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    window.addEventListener(
      "message",
      (e) => {
        if (
          e.origin === "https://tally.so" &&
          typeof e.data === "string" &&
          e.data.includes("Tally.FormLoaded")
        ) {
          setLoaded(true);
        }
      },
      { signal: controller.signal },
    );
    return () => {
      controller.abort();
    };
  }, []);
  useEffect(() => {
    if (window.Tally) {
      window.Tally.loadEmbeds();
      return;
    }
    if (tallyScriptFailed) {
      showFormsWithoutScript();
      return;
    }
    // 読み込み中に開き直したときは、今の iframe も load と error の側で拾う
    if (document.querySelector(`script[src="${TALLY_SCRIPT}"]`)) {
      return;
    }
    const script = document.createElement("script");
    script.src = TALLY_SCRIPT;
    script.addEventListener("load", () => window.Tally?.loadEmbeds());
    script.addEventListener("error", () => {
      tallyScriptFailed = true;
      showFormsWithoutScript();
    });
    document.body.append(script);
  }, []);
  return (
    <div className={styles.formFrame}>
      {!loaded && (
        <output className={styles.formLoading}>
          <span aria-hidden="true" className={styles.spinner} />
          フォームを読み込んでます
        </output>
      )}
      <iframe
        className={styles.form}
        data-tally-src={TALLY_FORM}
        height={400}
        loading="lazy"
        // oxlint-disable-next-line react/iframe-missing-sandbox -- 別オリジンの Tally なので親へは抜けられず、same-origin を外すと Tally の保存が壊れる
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
        title="フィードバックのフォーム"
        // Tally の FormLoaded は公開された仕様ではなく、届かないときに読み込み中が残り続けるため
        onLoad={(e) => {
          if (e.currentTarget.src) {
            setLoaded(true);
          }
        }}
      />
    </div>
  );
};

export const FeedbackPage = () => (
  <Page title={SITE_INFO.feedback.title}>
    <P>
      意見や不具合を気軽に送ってください。
      <br />
      また、個人情報は書かないようご注意ください。
    </P>
    <TallyForm />
  </Page>
);

export const AboutPage = () => (
  <Page title={SITE_INFO.about.title}>
    <P>
      z-times.dev (ロゴでは z_times.dev) は、Web
      アプリ開発者が見かけて気になった技術や趣味の記事を、日ごとにゆるくまとめてる個人サイトです。ニュースサイトや会社の公式サイトではなく、ひとりで読んだものを残しておく場所として続けてます。
    </P>
    <Section title="何を載せてる？">
      <P>
        記事のリンクを日付ごとにまとめて、{category.options.join("・")}の {category.options.length}{" "}
        つのカテゴリに分けて並べてます。個人的にホットな話題の記事には炎を付けてます。載せてるのはタイトルとリンクだけで、記事の中身は写してません。続きは元のページで読んでください。
      </P>
    </Section>
    <Section title="どのくらい更新してる？">
      <P>
        決まってません。気になる記事がたまったら投稿してます。
        <RouterLink className={styles.link} to="/">
          トップ
        </RouterLink>
        にはいちばん新しい 1 日分を出してて、公開したことは{" "}
        <Link className={styles.link} href={FEED_PATH}>
          RSS
        </Link>{" "}
        でお知らせしてます。
      </P>
    </Section>
    <Section title="どうやって作ってる？">
      <P>
        画面は Cloudflare Workers から出してて、記事のデータは Google Cloud (Cloud Run と Cloud SQL)
        に置いてます。カテゴリの振り分けは Workers AI、タイトルの翻訳は Google の Cloud Translation
        に任せてます。作りは TanStack Start (React) と Go です。
      </P>
    </Section>
    <Section title="誰がやってる？">
      <P>
        Web アプリ開発者の Hol1kgmg がひとりでやってます (<GitHub>GitHub</GitHub>
        )。載せた記事のことやサイトの不具合は、
        <Contact /> に書いた方法で知らせてもらえると助かります。
      </P>
    </Section>
  </Page>
);

export const ContactPage = () => (
  <Page title={SITE_INFO.contact.title}>
    <P>
      z-times.dev は Hol1kgmg
      がひとりでやってる個人サイトです。窓口の会社や担当者はいないので、連絡はすべて本人に届きます。
    </P>
    <Section title="連絡のしかた">
      <P>
        Hol1kgmg の <GitHub>GitHub のプロフィール</GitHub>
        にある連絡先からお願いします。メールアドレスや電話番号はこのサイトには載せてません。
      </P>
    </Section>
    <P>
      返事がいらない意見や不具合は <Feedback /> からどうぞ。
    </P>
    <Section title="こんなときに連絡してください">
      <ul className={styles.list}>
        <li>載せた記事のリンクが切れている、タイトルが間違っている</li>
        <li>自分の記事を載せないでほしい、外してほしい (確かめたら外します)</li>
        <li>サイトの表示や動きがおかしい (ブラウザの種類と画面の幅を書いてもらえると助かります)</li>
        <li>
          <RouterLink className={styles.link} to="/privacy">
            プライバシーポリシー
          </RouterLink>
          に書いた計測について聞きたいことがある
        </li>
      </ul>
    </Section>
    <Section title="記事を外してほしいとき">
      <P>
        外してほしい記事の URL と、書いた人や運営している人だと分かるもの
        (記事のページやプロフィールへのリンクなど)
        を添えてください。確かめられたら、このサイトからその記事のリンクを消します。消したあとは、トップにも過去の日付の記事一覧にも出なくなります。ただ、すでに届いた
        RSS には、記事のタイトルが残ることがあります。
      </P>
    </Section>
    <Section title="お返事について">
      <P>
        ひとりでやってるので、お返事まで時間をいただくことがあります。届いたものから順に読んでるので、気長に待ってもらえるとうれしいです。
      </P>
      <P>
        記事の中身についての質問は、元の記事を書いた人に直接聞いてもらえると助かります。こちらで答えると、書いた人の意図と違う答えになってしまうかもしれないためです。リンク切れやタイトルの間違いなど、このサイトに載せてるもののことなら気軽に知らせてください。
      </P>
    </Section>
  </Page>
);

export const PrivacyPage = () => (
  <Page title={SITE_INFO.privacy.title}>
    <P>
      z-times.dev
      で集めている情報と、その使い方です。名前やメールアドレスなど、人を特定する情報を入力してもらう欄はありません。ただ、
      <Feedback /> の自由に書ける欄に書いたものは、そのまま Tally に保存されます。
    </P>
    <Section title="アクセスの計測">
      <P>
        Google アナリティクス 4
        で、ページが見られた数と記事が押された数を数えてます。送るのは、見たページの URL
        (クエリは除きます) とタイトル、押した記事の URL と Digest の日付、端末の種類
        (PC・スマホ・タブレット)、地域を出すための IP アドレスです。ブラウザから Google
        に直接は送らず、このサイトのサーバー (Cloudflare Workers) から送ってます。クローラーなど bot
        と分かるアクセスは送りません。
      </P>
      <P>
        #ask と #timeline の検索がどのくらい役に立ってるかを見るために、記事が押された場所
        (トップ・#timeline・その検索・#ask) と、検索が使われた回数も数えてます。#ask
        では、問いが答え・失敗・止めた・待つ間に離れたのどれで終わったか、かかった時間のおおまかな幅
        (5 秒未満など)、選んだ記事の件数、#ask
        の外で答えが出たか、答えが表示されたかを送ります。送った文、探した語、AI
        の理由、選んだ記事、やりとりの ID は送りません。
      </P>
    </Section>
    <Section title="ブラウザに保存するもの">
      <P>
        同じブラウザを見分けるために、ランダムな ID をブラウザ (localStorage)
        に保存してます。ログインやほかの情報とは結び付けてません。ブラウザの設定でこのサイトのデータを消すと、ID
        も消えます。保存を止めたブラウザでは、ページを開いている間だけ使います。Cookie
        は管理者のログインにだけ使ってて、見るだけの人には付けません。
      </P>
      <P>
        #ask で AI に相談すると、送った文・AI が選んだ記事の ID
        と理由・日時を、後から見直せるようにブラウザ (localStorage)
        に残してます。上限に達したら古いものから消すかの設定も一緒に残します。記事のタイトルや URL
        は残さず、見るたびにいま公開してる記事から引きます。どれもブラウザの外へは送りません。#ask
        の画面から 1
        件ずつでも全部まとめてでも消せます。保存を止めたブラウザでは、ページを開いている間だけ持ちます。
      </P>
    </Section>
    <Section title="ほかのサービスへ渡るもの">
      <ul className={styles.list}>
        <li>
          記事の行頭のアイコンは Google の favicon
          の配信から読み込むので、ブラウザから記事のドメインが Google に送られます。
        </li>
        <li>
          記事にカーソルを合わせたときのプレビューの画像は、記事のサイトから直接読み込みます。
        </li>
        <li>
          AI のアイコンから AI サービスを選ぶと、そのサービスが開き、記事のタイトルと URL
          を含む頼み方の文がそのサービスに渡ります。
        </li>
        <li>
          <Feedback /> のフォームは Tally のもので、送った内容は Tally に保存されます。
        </li>
      </ul>
    </Section>
    <Section title="このページの変更">
      <P>
        集めるものを変えたら、このページを書き直します。聞きたいことがあれば <Contact />{" "}
        からどうぞ。
      </P>
    </Section>
    <p className={styles.meta}>最終更新: 2026年12月6日</p>
  </Page>
);
