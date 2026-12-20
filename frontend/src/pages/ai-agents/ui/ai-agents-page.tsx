import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useId, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "react-aria-components";
import type { AiAgent, AiRole, AiSessionHours } from "#/shared/api";
import { aiRole, aiSessionHours } from "#/shared/api/schemas";
import { copyText } from "#/shared/lib/copy-text";
import { CopyToast, useCopyToast } from "#/shared/ui/copy-toast";
import { ModalDialog } from "#/shared/ui/modal";
import { toast } from "#/shared/ui/toast";
import { createAiAgent, reissueAiAgentToken, revokeAiAgent } from "../api/ai-agents";
import styles from "./ai-agents-page.module.css";

const route = getRouteApi("/_shell/_admin/admin/ai-agents");

const roleLabels: Record<AiRole, string> = {
  operator: "運用",
  collector: "収集",
  analyst: "解析",
};

const stateLabels: Record<AiAgent["state"], string> = {
  unused: "未使用",
  active: "ログイン中",
  ended: "終了",
  revoked: "無効",
};

// SSR (UTC) とブラウザで時差が出ると、ハイドレーションの結果が食い違う
const dateTime = new Intl.DateTimeFormat("ja-JP", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Tokyo",
});

const isUsable = ({ state }: AiAgent) => state === "unused" || state === "active";

const HoursSelect = ({
  value,
  onChange,
}: {
  value: AiSessionHours;
  onChange: (hours: AiSessionHours) => void;
}) => (
  <label className={styles.field}>
    <span className={styles.label}>ログインの有効時間</span>
    <select
      className={styles.input}
      value={value}
      onChange={(e) => {
        onChange(aiSessionHours.parse(Number(e.target.value)));
      }}
    >
      {[...aiSessionHours.values].map((h) => (
        <option key={h} value={h}>
          {h} 時間
        </option>
      ))}
    </select>
  </label>
);

const CreateForm = ({ onIssued }: { onIssued: (token: string) => Promise<void> }) => {
  const [name, setName] = useState("");
  const [role, setRole] = useState<AiRole>("operator");
  const [hours, setHours] = useState<AiSessionHours>(1);
  const [taken, setTaken] = useState(false);
  const [issuedCount, setIssuedCount] = useState(0);
  const [sending, setSending] = useState(false);
  const submit = async () => {
    setSending(true);
    try {
      const issued = await createAiAgent({ data: { name, role, sessionHours: hours } });
      if (issued.nameTaken) {
        setTaken(true);
        toast.error("その名前はもうあります。一覧から再発行してください");
      } else {
        setName("");
        setIssuedCount((n) => n + 1);
        await onIssued(issued.token);
      }
    } catch {
      toast.error("発行できませんでした。時間をおいてもう一度試してください");
    }
    setSending(false);
  };
  return (
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className={styles.field}>
        <span className={styles.label}>名前</span>
        <input
          // 空に戻しただけの欄が :user-invalid で赤くならないよう、触った印ごと作り直す
          key={issuedCount}
          aria-invalid={taken}
          autoComplete="off"
          className={styles.input}
          maxLength={50}
          pattern=".*\S.*"
          placeholder="本番の調査"
          required
          title="空白だけの名前は付けられません"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setTaken(false);
          }}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>ロール</span>
        <select
          className={styles.input}
          value={role}
          onChange={(e) => {
            setRole(aiRole.parse(e.target.value));
          }}
        >
          {aiRole.options.map((r) => (
            <option key={r} value={r}>
              {roleLabels[r]}
            </option>
          ))}
        </select>
      </label>
      <HoursSelect value={hours} onChange={setHours} />
      <Button className={styles.button} isDisabled={sending} type="submit">
        発行
      </Button>
    </form>
  );
};

const TokenDialog = ({ token, onClose }: { token: string; onClose: () => void }) => {
  const headingId = useId();
  const { shown, show } = useCopyToast();
  const copy = async () => {
    if (await copyText(token)) {
      show();
    } else {
      toast.error("コピーできませんでした。トークンを選んでコピーしてください");
    }
  };
  return (
    <ModalDialog
      className={styles.modal}
      closeOnOutside={false}
      labelledBy={headingId}
      onClose={onClose}
    >
      {({ close }) => (
        <div className={styles.modalBody}>
          <h2 className={styles.modalTitle} id={headingId}>
            ログイン用トークン
          </h2>
          <code className={styles.token}>{token}</code>
          <p className={styles.text}>
            閉じるともう表示できません。10 分以内に AI に渡して、ログインさせてください。
          </p>
          <div className={styles.actions}>
            <CopyToast shown={shown}>
              <Button
                className={styles.button}
                onPress={() => {
                  void copy();
                }}
              >
                コピー
              </Button>
            </CopyToast>
            <Button className={styles.button} onPress={close}>
              閉じる
            </Button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
};

const ConfirmDialog = ({
  title,
  action,
  children,
  onConfirm,
  onClose,
}: {
  title: string;
  action: string;
  children: ReactNode;
  onConfirm: () => Promise<boolean>;
  onClose: () => void;
}) => {
  const headingId = useId();
  const [sending, setSending] = useState(false);
  const confirm = async (close: () => void) => {
    setSending(true);
    if (await onConfirm()) {
      close();
    }
    setSending(false);
  };
  return (
    <ModalDialog className={styles.modal} labelledBy={headingId} onClose={onClose}>
      {({ close }) => (
        <div className={styles.modalBody}>
          <h2 className={styles.modalTitle} id={headingId}>
            {title}
          </h2>
          {children}
          <div className={styles.actions}>
            <Button
              className={styles.button}
              isDisabled={sending}
              onPress={() => {
                void confirm(close);
              }}
            >
              {action}
            </Button>
            <Button className={styles.button} onPress={close}>
              やめる
            </Button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
};

const ReissueDialog = ({
  agent,
  onIssued,
  onClose,
}: {
  agent: AiAgent;
  onIssued: (token: string) => Promise<void>;
  onClose: () => void;
}) => {
  const [hours, setHours] = useState(agent.sessionHours);
  return (
    <ConfirmDialog
      action="再発行"
      title={`「${agent.name}」のトークンを再発行`}
      onClose={onClose}
      onConfirm={async () => {
        try {
          const { token } = await reissueAiAgentToken({
            data: { id: agent.id, sessionHours: hours },
          });
          await onIssued(token);
          return true;
        } catch {
          toast.error("再発行できませんでした。時間をおいてもう一度試してください");
          return false;
        }
      }}
    >
      {isUsable(agent) && <p className={styles.text}>今のトークンとログインは使えなくなります。</p>}
      <HoursSelect value={hours} onChange={setHours} />
    </ConfirmDialog>
  );
};

const Agent = ({
  agent,
  onReissue,
  onRevoke,
}: {
  agent: AiAgent;
  onReissue: () => void;
  onRevoke: () => void;
}) => (
  <li className={styles.item}>
    <div className={styles.itemHead}>
      <h2 className={styles.name}>{agent.name}</h2>
      <span className={styles.state}>
        {agent.state === "active" && <span aria-hidden="true" className={styles.dot} />}
        {stateLabels[agent.state]}
      </span>
    </div>
    <dl className={styles.meta}>
      <dt>ロール</dt>
      <dd>{roleLabels[agent.role]}</dd>
      <dt>最後の発行</dt>
      <dd>{dateTime.format(new Date(agent.issuedAt))}</dd>
      <dt>最後のログイン</dt>
      <dd>
        {agent.loggedInAt === undefined ? "なし" : dateTime.format(new Date(agent.loggedInAt))}
      </dd>
      <dt>期限</dt>
      <dd>{agent.expiresAt === undefined ? "なし" : dateTime.format(new Date(agent.expiresAt))}</dd>
      <dt>登録した人</dt>
      <dd>{agent.createdBy}</dd>
    </dl>
    <div className={styles.actions}>
      <Button aria-label={`${agent.name} を再発行`} className={styles.button} onPress={onReissue}>
        再発行
      </Button>
      {isUsable(agent) && (
        <Button
          aria-label={`${agent.name} を無効にする`}
          className={styles.button}
          onPress={onRevoke}
        >
          無効にする
        </Button>
      )}
    </div>
  </li>
);

type Opened =
  | { kind: "token"; token: string }
  | { kind: "reissue"; agent: AiAgent }
  | { kind: "revoke"; agent: AiAgent };

export const AiAgentsPage = () => {
  const agents = route.useLoaderData();
  const router = useRouter();
  const [opened, setOpened] = useState<Opened>();
  // 閉じる動きの後に onClose が届くので、その間に開いたトークンのモーダルを消さない
  const closeOf = (target: Opened) => () => {
    setOpened((now) => (now === target ? undefined : now));
  };
  const showToken = async (token: string) => {
    // 一覧の読み直しに失敗しても、二度と出せないトークンは先に見せる
    setOpened({ kind: "token", token });
    await router.invalidate();
  };
  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>AI のログイン</h1>
      <CreateForm onIssued={showToken} />
      {agents.length === 0 ? (
        <p className={styles.text}>まだ登録がありません</p>
      ) : (
        <ul className={styles.list}>
          {agents.map((agent) => (
            <Agent
              key={agent.id}
              agent={agent}
              onReissue={() => {
                setOpened({ kind: "reissue", agent });
              }}
              onRevoke={() => {
                setOpened({ kind: "revoke", agent });
              }}
            />
          ))}
        </ul>
      )}
      {opened?.kind === "token" && <TokenDialog token={opened.token} onClose={closeOf(opened)} />}
      {opened?.kind === "reissue" && (
        <ReissueDialog agent={opened.agent} onClose={closeOf(opened)} onIssued={showToken} />
      )}
      {opened?.kind === "revoke" && (
        <ConfirmDialog
          action="無効にする"
          title={`「${opened.agent.name}」を無効にする`}
          onClose={closeOf(opened)}
          onConfirm={async () => {
            try {
              await revokeAiAgent({ data: { id: opened.agent.id } });
              await router.invalidate();
              toast.success("無効にしました");
              return true;
            } catch {
              toast.error("無効にできませんでした。時間をおいてもう一度試してください");
              return false;
            }
          }}
        >
          <p className={styles.text}>
            トークンでログインできなくなり、ログイン中の AI もすぐに切れます。
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
};
