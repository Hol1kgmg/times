import { useRouter } from "@tanstack/react-router";
import { useCallback, useId, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import {
  Button,
  Focusable,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Tooltip,
  TooltipTrigger,
} from "react-aria-components";
import type { AiAgent, AiRole, AiSessionHours } from "#/shared/api";
import { aiRole, aiSessionHours } from "#/shared/api/schemas";
import { copyText } from "#/shared/lib/copy-text";
import { formatDateTime } from "#/shared/lib/entry-date";
import { useHovered } from "#/shared/lib/use-hovered";
import { CopyToast, useCopyToast } from "#/shared/ui/copy-toast";
import { ModalDialog } from "#/shared/ui/modal";
import { Chevron } from "#/shared/ui/chevron";
import { banIcon } from "#/shared/ui/icons/ban";
import { checkIcon } from "#/shared/ui/icons/check";
import { clipboardIcon } from "#/shared/ui/icons/clipboard";
import { ellipsisVerticalIcon } from "#/shared/ui/icons/ellipsis-vertical";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { RefreshCw } from "#/shared/ui/icons/refresh-cw";
import { trashIcon } from "#/shared/ui/icons/trash";
import { toast } from "#/shared/ui/toast";
import { agentState, formatRemaining, tokenMinutes } from "../model/agent-state";
import type { AgentState } from "../model/agent-state";
import styles from "./ai-agents-view.module.css";

interface ViewProps {
  agents: AiAgent[];
  serverNow: number;
  onCreate: (agent: {
    name: string;
    role: AiRole;
    sessionHours: AiSessionHours;
  }) => Promise<{ nameTaken: true } | { nameTaken: false; token: string }>;
  onReissue: (id: AiAgent["id"], sessionHours: AiSessionHours) => Promise<string>;
  onRevoke: (id: AiAgent["id"]) => Promise<void>;
  onDelete: (id: AiAgent["id"]) => Promise<void>;
}

const roleLabels: Record<AiRole, string> = {
  operator: "運用",
  collector: "収集",
  analyst: "解析",
  editor: "編集",
};

const roleScopes: Record<AiRole, string> = {
  operator: "運用データを読む",
  collector: "記事の候補を入れる",
  analyst: "記事と候補を読み、サポートデータを管理",
  editor: "記事を読み、カテゴリの変更候補を出す",
};

const stateLabels: Record<AgentState, string> = {
  waiting: "未ログイン",
  active: "ログイン中",
  ended: "終了",
  revoked: "無効",
};

let currentTime: number | null = null;
// サーバーとブラウザで時刻がずれると hydration 不一致になるので、今の時刻はブラウザでだけ読む
// 期限は backend が DB の時刻で決めるので、管理者の PC の時計のずれを読み込んだときのサーバーの時刻で直す
const useNow = (serverNow: number) => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const skew = serverNow - Date.now();
      currentTime = Date.now() + skew;
      const id = setInterval(() => {
        currentTime = Date.now() + skew;
        onChange();
      }, 1000);
      return () => {
        clearInterval(id);
      };
    },
    [serverNow],
  );
  return useSyncExternalStore(
    subscribe,
    () => currentTime,
    () => null,
  );
};

// select の矢印はブラウザが枠の端に描き、padding で内側へ寄せられない
const Picker = ({ children }: { children: ReactNode }) => (
  <span className={styles.picker}>
    {children}
    <Chevron className={styles.pickerIcon} size={14} />
  </span>
);

const HoursSelect = ({
  value,
  onChange,
}: {
  value: AiSessionHours;
  onChange: (hours: AiSessionHours) => void;
}) => (
  <label className={styles.field}>
    <span className={styles.label}>ログインの有効時間</span>
    <Picker>
      <select
        className={styles.select}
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
    </Picker>
  </label>
);

const CreateDialog = ({
  onCreate,
  onIssued,
  onClose,
}: {
  onCreate: ViewProps["onCreate"];
  onIssued: (token: string) => Promise<void>;
  onClose: () => void;
}) => {
  const headingId = useId();
  const [name, setName] = useState("");
  const [role, setRole] = useState<AiRole>("operator");
  const [hours, setHours] = useState<AiSessionHours>(1);
  const [taken, setTaken] = useState(false);
  const [sending, setSending] = useState(false);
  const submit = async () => {
    setSending(true);
    try {
      const issued = await onCreate({ name, role, sessionHours: hours });
      if (issued.nameTaken) {
        setTaken(true);
        toast.error("その名前はもうあります。一覧から再発行してください");
      } else {
        await onIssued(issued.token);
      }
    } catch {
      toast.error("発行できませんでした。時間をおいてもう一度試してください");
    }
    setSending(false);
  };
  return (
    <ModalDialog className={styles.modal} labelledBy={headingId} onClose={onClose}>
      {({ close }) => (
        <form
          className={styles.modalBody}
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <h2 className={styles.modalTitle} id={headingId}>
            AI を登録
          </h2>
          <label className={styles.field}>
            <span className={styles.label}>名前</span>
            <input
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
            <Picker>
              <select
                className={styles.select}
                value={role}
                onChange={(e) => {
                  setRole(aiRole.parse(e.target.value));
                }}
              >
                {aiRole.options.map((r) => (
                  <option key={r} value={r}>
                    {`${roleLabels[r]}: ${roleScopes[r]}`}
                  </option>
                ))}
              </select>
            </Picker>
          </label>
          <HoursSelect value={hours} onChange={setHours} />
          <div className={styles.actions}>
            <Button className={styles.button} isDisabled={sending} type="submit">
              発行
            </Button>
            <Button className={styles.button} onPress={close}>
              やめる
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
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
          <div className={styles.tokenBox}>
            <code className={styles.token}>{token}</code>
            <CopyToast shown={shown}>
              <Button
                aria-label="トークンをコピー"
                className={styles.copy}
                onPress={() => {
                  void copy();
                }}
              >
                <LineIcon d={shown ? checkIcon : clipboardIcon} size={20} />
              </Button>
            </CopyToast>
          </div>
          <p className={styles.text}>
            閉じるともう表示できません。10 分以内に AI に渡して、ログインさせてください。
          </p>
          <div className={styles.actions}>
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
  onReissue,
  onIssued,
  onClose,
}: {
  agent: AiAgent;
  onReissue: ViewProps["onReissue"];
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
          await onIssued(await onReissue(agent.id, hours));
          return true;
        } catch {
          toast.error("再発行できませんでした。時間をおいてもう一度試してください");
          return false;
        }
      }}
    >
      {!agent.revoked && <p className={styles.text}>今のトークンとログインは使えなくなります。</p>}
      <HoursSelect value={hours} onChange={setHours} />
    </ConfirmDialog>
  );
};

const formatAt = (at: string | undefined) => (at === undefined ? "なし" : formatDateTime(at));

const ActionButton = ({
  label,
  tip,
  isDisabled,
  onPress,
  children,
}: {
  label: string;
  tip: string;
  isDisabled?: boolean;
  onPress: () => void;
  children: ReactNode;
}) => (
  <TooltipTrigger closeDelay={0} delay={0}>
    <Button aria-label={label} className={styles.action} isDisabled={isDisabled} onPress={onPress}>
      {children}
    </Button>
    <Tooltip className={styles.tip} offset={4}>
      {tip}
    </Tooltip>
  </TooltipTrigger>
);

const AgentMenu = ({
  agent,
  onReissue,
  onRevoke,
  onDelete,
}: {
  agent: AiAgent;
  onReissue: () => void;
  onRevoke: () => void;
  onDelete: () => void;
}) => (
  <MenuTrigger>
    <Button aria-label={`${agent.name} の操作`} className={styles.more}>
      <LineIcon d={ellipsisVerticalIcon} size={16} />
    </Button>
    <Popover className={styles.menu} offset={4} placement="bottom end">
      <Menu
        aria-label={`${agent.name} の操作`}
        className={styles.menuList}
        disabledKeys={agent.revoked ? ["revoke"] : []}
      >
        <MenuItem
          className={styles.item}
          id="reissue"
          textValue="トークンを再発行"
          onAction={onReissue}
        >
          <RefreshCw aria-hidden="true" size={16} />
          トークンを再発行
        </MenuItem>
        <MenuItem className={styles.item} id="revoke" textValue="停止する" onAction={onRevoke}>
          <LineIcon d={banIcon} size={16} />
          停止する
        </MenuItem>
        <MenuItem className={styles.item} id="delete" textValue="削除する" onAction={onDelete}>
          <LineIcon d={trashIcon} size={16} />
          削除する
        </MenuItem>
      </Menu>
    </Popover>
  </MenuTrigger>
);

const AgentName = ({ name }: { name: string }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const hovered = useHovered({
    onHoverStart: ({ target }) => {
      setOpen(target.scrollWidth > target.clientWidth);
    },
    onHoverEnd: () => {
      setOpen(false);
    },
  });
  return (
    <TooltipTrigger isOpen={open}>
      <span ref={ref} className={styles.name} {...hovered}>
        {name}
      </span>
      <Tooltip className={styles.tip} offset={4} triggerRef={ref}>
        {name}
      </Tooltip>
    </TooltipTrigger>
  );
};

const RemainingHelp = () => (
  <TooltipTrigger closeDelay={0} delay={0} shouldCloseOnPress={false}>
    <Focusable>
      <svg
        aria-label="残りの期限について"
        className={styles.help}
        height={14}
        role="img"
        viewBox="0 0 24 24"
        width={14}
      >
        <circle cx={12} cy={12} fill="currentColor" r={12} />
        <path
          className={styles.helpMark}
          d="M9.09 9a3 3 0 0 1 5.83 1c0 2 -3 3 -3 3M12 17h.01"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2.5}
        />
      </svg>
    </Focusable>
    <Tooltip className={styles.tip} offset={8} placement="bottom">
      <dl className={styles.helpList}>
        <dt>トークン</dt>
        <dd>発行・再発行から {tokenMinutes} 分</dd>
        <dt>セッション</dt>
        <dd>トークンでログインしてから、有効時間まで</dd>
      </dl>
    </Tooltip>
  </TooltipTrigger>
);

const AgentStatus = ({ agent, now }: { agent: AiAgent; now: number | null }) => {
  const status = now === null ? undefined : agentState(agent, now);
  const left =
    now !== null && status?.until !== undefined ? formatRemaining(status.until - now) : "--";
  return (
    <>
      <td>
        <span className={styles.stateBox}>
          {status && (
            <span className={styles.state} data-state={status.state}>
              {status.state === "revoked" && (
                <LineIcon className={styles.stateIcon} d={banIcon} size={12} />
              )}
              {stateLabels[status.state]}
            </span>
          )}
          <span
            aria-hidden="true"
            className={`${styles.state} ${styles.sizer}`}
            data-state="active"
          >
            {stateLabels.active}
          </span>
        </span>
      </td>
      <td className={`${styles.medium} ${styles.remaining}`}>{left}</td>
    </>
  );
};

const AgentRow = ({
  agent,
  now,
  onReissue,
  onRevoke,
  onDelete,
}: {
  agent: AiAgent;
  now: number | null;
  onReissue: () => void;
  onRevoke: () => void;
  onDelete: () => void;
}) => (
  <tr>
    <th className={styles.nameCell} scope="row">
      <AgentName name={agent.name} />
    </th>
    <AgentStatus agent={agent} now={now} />
    <td className={styles.date}>{formatAt(agent.loggedInAt)}</td>
    <td className={styles.medium}>{formatAt(agent.issuedAt)}</td>
    <td className={styles.wide}>{roleLabels[agent.role]}</td>
    <td className={styles.wide}>{agent.sessionHours} 時間</td>
    <td>
      <div className={styles.rowActions}>
        <ActionButton
          label={`${agent.name} のトークンを再発行`}
          tip="トークンを再発行"
          onPress={onReissue}
        >
          <RefreshCw aria-hidden="true" size={16} />
        </ActionButton>
        <ActionButton
          isDisabled={agent.revoked}
          label={`${agent.name} を停止する`}
          tip="停止する"
          onPress={onRevoke}
        >
          <LineIcon d={banIcon} size={16} />
        </ActionButton>
        <ActionButton label={`${agent.name} を削除する`} tip="削除する" onPress={onDelete}>
          <LineIcon d={trashIcon} size={16} />
        </ActionButton>
      </div>
      <div className={styles.rowMenu}>
        <AgentMenu agent={agent} onDelete={onDelete} onReissue={onReissue} onRevoke={onRevoke} />
      </div>
    </td>
  </tr>
);

type Opened =
  | { kind: "create" }
  | { kind: "token"; token: string }
  | { kind: "reissue"; agent: AiAgent }
  | { kind: "revoke"; agent: AiAgent }
  | { kind: "delete"; agent: AiAgent };

export const AiAgentsView = ({
  agents,
  serverNow,
  onCreate,
  onReissue,
  onRevoke,
  onDelete,
}: ViewProps) => {
  const router = useRouter();
  const [opened, setOpened] = useState<Opened>();
  const now = useNow(serverNow);
  // 閉じる動きの後に onClose が届くので、その間に開いたトークンのモーダルを消さない
  const closeOf = (target: Opened) => () => {
    setOpened((current) => (current === target ? undefined : current));
  };
  const showToken = async (token: string) => {
    // 一覧の読み直しに失敗しても、二度と出せないトークンは先に見せる
    setOpened({ kind: "token", token });
    await router.invalidate();
  };
  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <div className={styles.head}>
          <h1 className={styles.heading}>AI のログイン</h1>
          <Button
            className={styles.button}
            onPress={() => {
              setOpened({ kind: "create" });
            }}
          >
            登録
          </Button>
        </div>
        <div>
          <table className={styles.table}>
            <thead className={styles.columns}>
              <tr>
                <th scope="col">名前</th>
                <th scope="col">状態</th>
                <th className={styles.medium} scope="col">
                  <span className={styles.withHelp}>
                    残り
                    <RemainingHelp />
                  </span>
                </th>
                <th scope="col">ログイン</th>
                <th className={styles.medium} scope="col">
                  発行
                </th>
                <th className={styles.wide} scope="col">
                  ロール
                </th>
                <th className={styles.wide} scope="col">
                  有効時間
                </th>
                <th scope="col">操作</th>
              </tr>
            </thead>
            <tbody>
              {agents.map((agent) => (
                <AgentRow
                  key={agent.id}
                  agent={agent}
                  now={now}
                  onDelete={() => {
                    setOpened({ kind: "delete", agent });
                  }}
                  onReissue={() => {
                    setOpened({ kind: "reissue", agent });
                  }}
                  onRevoke={() => {
                    setOpened({ kind: "revoke", agent });
                  }}
                />
              ))}
            </tbody>
          </table>
          {agents.length === 0 && <p className={styles.empty}>0 件です</p>}
        </div>
      </div>
      {opened?.kind === "create" && (
        <CreateDialog onClose={closeOf(opened)} onCreate={onCreate} onIssued={showToken} />
      )}
      {opened?.kind === "token" && <TokenDialog token={opened.token} onClose={closeOf(opened)} />}
      {opened?.kind === "reissue" && (
        <ReissueDialog
          agent={opened.agent}
          onClose={closeOf(opened)}
          onIssued={showToken}
          onReissue={onReissue}
        />
      )}
      {opened?.kind === "revoke" && (
        <ConfirmDialog
          action="停止する"
          title={`「${opened.agent.name}」を停止する`}
          onClose={closeOf(opened)}
          onConfirm={async () => {
            try {
              await onRevoke(opened.agent.id);
              await router.invalidate();
              toast.success("停止しました");
              return true;
            } catch {
              toast.error("停止できませんでした。時間をおいてもう一度試してください");
              return false;
            }
          }}
        >
          <p className={styles.text}>
            トークンでログインできなくなり、ログイン中の AI もすぐに切れます。
          </p>
        </ConfirmDialog>
      )}
      {opened?.kind === "delete" && (
        <ConfirmDialog
          action="削除する"
          title={`「${opened.agent.name}」を削除する`}
          onClose={closeOf(opened)}
          onConfirm={async () => {
            try {
              await onDelete(opened.agent.id);
            } catch {
              toast.error("削除できませんでした。時間をおいてもう一度試してください");
              return false;
            }
            // 停止と違い 2 回目は 404 になるので、読み直しの失敗を削除の失敗として出さない
            toast.success("削除しました");
            void router.invalidate();
            return true;
          }}
        >
          <p className={styles.text}>
            登録ごと消え、元に戻せません。ログイン中の AI もすぐに切れます。
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
};
