import { useDragDropManager } from "@dnd-kit/react";
import { useSortable } from "@dnd-kit/react/sortable";
import { useServerFn } from "@tanstack/react-start";
import { useId, useRef, useState, ViewTransition } from "react";
import type { PointerEventHandler, ReactNode } from "react";
import {
  Link as AriaLink,
  Menu as AriaMenu,
  MenuItem as AriaMenuItem,
  Button,
  MenuTrigger,
  Popover,
  Text,
} from "react-aria-components";
import { loadAnyLinkPreview, translateTitle } from "#/shared/api";
import type { Category } from "#/shared/api";
import { reducedMotion } from "#/shared/lib/reduced-motion";
import { useHoverPopover } from "#/shared/lib/use-hover-popover";
import { useHovered } from "#/shared/lib/use-hovered";
import { Favicon } from "#/shared/ui/favicon";
import { Flame } from "#/shared/ui/icons/flame";
import { RefreshCw } from "#/shared/ui/icons/refresh-cw";
import { Translate } from "#/shared/ui/icons/translate";
import { ModalDialog } from "#/shared/ui/modal";
import { toast } from "#/shared/ui/toast";
import { useLinkPreview } from "#/shared/ui/use-link-preview";
import { canUnlink, isFetchingTitle, isGhost, listedHome } from "../model/board";
import type { BoxId, Draft, Link, LinkEdit, Rejected } from "../model/board";
import { rethrowSessionExpired } from "../model/rethrow-session-expired";
import { failureMessage } from "#/shared/lib/failure-message";
import { LinkMeta, MISSING_PAGE } from "./link-meta";
import styles from "./draft-card.module.css";

export interface CardActions {
  atLimit: boolean;
  submitting: boolean;
  registered: ReadonlySet<string>;
  converted: ReadonlySet<string>;
  unavailable: ReadonlySet<string>;
  edit: (id: string, next: LinkEdit) => Rejected | null;
  revert: (id: string) => void;
  // back は最初のタイトルへ戻す向き。動きを逆にする
  swapTitle: (id: string, back: boolean) => void;
  toggleHot: (id: string) => void;
  remove: (id: string, childCount: number) => void;
  canMakeChild: (id: string) => boolean;
  makeChild: (id: string) => void;
  unmakeChild: (parentId: string, childId: string) => void;
  moveChild: (parentId: string, childId: string, step: -1 | 1) => void;
  unhide: (id: string) => void;
  canLink: (id: string) => boolean;
  startLink: (id: string) => void;
  unlink: (id: string) => void;
  canUnlist: (id: string) => boolean;
  setListed: (id: string, listed: boolean) => void;
}

const listedNote = (draft: Draft, home: Category | null): string | null => {
  if (draft.unpublished === true) {
    return "初回掲載の Digest が公開されてないので載せられません";
  }
  return home === null ? null : `元のカテゴリ (${home}) に載ります`;
};

interface MenuItem {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  // 押した先で何が起きるかを押す前に伝える
  description?: string | null;
}

const hotItem = (actions: CardActions, link: Link): MenuItem => ({
  label: link.hot ? "ホットを外す" : "ホットにする",
  onSelect: () => {
    actions.toggleHot(link.id);
  },
});

const revertItem = (actions: CardActions, id: string): MenuItem => ({
  label: "変更を戻す",
  onSelect: () => {
    actions.revert(id);
  },
});

const removeItem = (actions: CardActions, id: string, childCount: number): MenuItem => ({
  label: "削除",
  onSelect: () => {
    actions.remove(id, childCount);
  },
});

// AriaMenu はポインターが乗った項目へフォーカスを移し、入力中の欄から奪うので、ホバーの形では使わない
const HoverMenuItem = ({
  item,
  onSelect,
  onPointerUp,
}: {
  item: MenuItem;
  onSelect: () => void;
  onPointerUp: PointerEventHandler<HTMLElement>;
}) => {
  const descriptionId = useId();
  const described = typeof item.description === "string";
  const hovered = useHovered({ isDisabled: item.disabled === true });
  return (
    <button
      aria-describedby={described ? descriptionId : undefined}
      aria-label={item.label}
      className={styles.item}
      data-disabled={item.disabled === true ? "" : undefined}
      disabled={item.disabled}
      role="menuitem"
      tabIndex={-1}
      type="button"
      onClick={onSelect}
      onPointerUp={onPointerUp}
      {...hovered}
    >
      <span>{item.label}</span>
      {described && (
        <span className={styles.itemDescription} id={descriptionId}>
          {item.description}
        </span>
      )}
    </button>
  );
};

const Menu = ({ items }: { items: MenuItem[] }) => {
  const manager = useDragDropManager();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const {
    isOpen,
    shape,
    close,
    onOpenChange,
    triggerProps,
    buttonProps,
    clickOnDragRelease,
    panelProps,
    cardRef,
    safeRef,
  } = useHoverPopover({
    canHover: () => manager?.dragOperation.status.idle !== false,
    opensWithArrows: true,
  });
  return (
    <MenuTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
      <span className={styles.moreTrigger} {...triggerProps}>
        <Button
          ref={buttonRef}
          aria-label="メニュー"
          className={styles.more}
          data-card-menu=""
          {...buttonProps}
        >
          ···
        </Button>
      </span>
      {/* フォーカスの戻り先は開いた時点で決まるので、押した形に替わるときに取り直す */}
      <Popover
        key={shape}
        ref={cardRef}
        className={styles.menu}
        isNonModal={shape === "hover"}
        offset={0}
        placement="bottom end"
      >
        {shape === "press" ? (
          <AriaMenu
            className={styles.menuList}
            disabledKeys={items.filter((item) => item.disabled === true).map((item) => item.label)}
          >
            {items.map((item) => (
              <AriaMenuItem
                key={item.label}
                className={styles.item}
                id={item.label}
                textValue={item.label}
                onAction={() => {
                  item.onSelect();
                }}
              >
                <Text slot="label">{item.label}</Text>
                {typeof item.description === "string" && (
                  <Text className={styles.itemDescription} slot="description">
                    {item.description}
                  </Text>
                )}
              </AriaMenuItem>
            ))}
          </AriaMenu>
        ) : (
          <div {...panelProps}>
            <span ref={safeRef} aria-hidden className="safe-triangle" />
            <div aria-label="メニュー" className={styles.menuList} role="menu">
              {items.map((item) => (
                <HoverMenuItem
                  key={item.label}
                  item={item}
                  onPointerUp={clickOnDragRelease}
                  onSelect={() => {
                    // 項目は閉じると消えるので、編集の画面を閉じた後に戻る先を先に作る
                    buttonRef.current?.focus();
                    close();
                    item.onSelect();
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </Popover>
    </MenuTrigger>
  );
};

const EditDialog = ({
  link,
  onEdit,
  onClose,
}: {
  link: Link;
  onEdit: (next: LinkEdit) => Rejected | null;
  onClose: () => void;
}) => {
  const headingId = useId();
  const titleId = useId();
  const duplicateId = useId();
  // 欄の文字と「この欄に翻訳を入れたか」は、待つ間に手で直されたかを 1 回の更新で見比べるため組で持つ
  const [field, setField] = useState({ title: link.title, translated: false });
  const { title } = field;
  const [url, setUrl] = useState(link.url);
  const [duplicate, setDuplicate] = useState(false);
  const [translation, setTranslation] = useState<"idle" | "translating" | "failed">("idle");
  const translate = useServerFn(translateTitle);

  const translated = async (requested: string) => {
    try {
      return await translate({ data: { title: requested } });
    } catch (error) {
      rethrowSessionExpired(error);
      // 例外も確認を通らなかった結果と同じく失敗の表示にし、押し直してもらう (spec US2)
      return null;
    }
  };

  const onTranslate = async () => {
    const requested = title;
    setTranslation("translating");
    let result: string | null;
    try {
      result = await translated(requested);
    } catch (error) {
      setTranslation("failed");
      toast.error(failureMessage(error, "翻訳"));
      return;
    }
    setTranslation(result === null ? "failed" : "idle");
    if (result !== null) {
      // 翻訳を待つ間に手で直したタイトルは上書きしない
      setField((current) =>
        current.title === requested ? { title: result, translated: true } : current,
      );
    }
  };
  return (
    <ModalDialog
      className={styles.dialog}
      closeOnOutside={false}
      labelledBy={headingId}
      onClose={onClose}
    >
      {({ close }) => (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault();
            if (onEdit({ title: title.trim(), url, translated: field.translated }) === null) {
              close();
            } else {
              setDuplicate(true);
            }
          }}
        >
          <h2 className={styles.heading} id={headingId}>
            記事を編集
          </h2>
          <div className={styles.field}>
            {/* 状態の文言を欄の下に出すと、下の URL 欄とボタンが押す途中で動く */}
            <div className={styles.labelRow}>
              <label className={styles.label} htmlFor={titleId}>
                タイトル
              </label>
              <span aria-live="polite" className={styles.translationNote}>
                {translation === "translating" && "翻訳してます"}
                {translation === "failed" && "翻訳できませんでした"}
              </span>
            </div>
            <div className={styles.inputBox}>
              <input
                className={styles.boxedInput}
                id={titleId}
                maxLength={300}
                required
                type="text"
                value={title}
                onChange={(e) => {
                  setField((current) => ({ ...current, title: e.target.value }));
                  setTranslation((s) => (s === "failed" ? "idle" : s));
                }}
              />
              <Button
                aria-label="タイトルを翻訳"
                className={styles.translate}
                // ローカルの vite dev には clef が無く、翻訳できない (spec FR-012)
                isDisabled={
                  import.meta.env.DEV ||
                  link.translated ||
                  field.translated ||
                  translation === "translating" ||
                  title.trim() === ""
                }
                onPress={() => {
                  void onTranslate();
                }}
              >
                <Translate />
              </Button>
            </div>
          </div>
          <label className={styles.field}>
            <span className={styles.label}>URL</span>
            <input
              aria-describedby={duplicateId}
              aria-invalid={duplicate}
              className={styles.input}
              maxLength={2000}
              pattern="https?://.+"
              required
              title="http か https で始まる URL"
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                setDuplicate(false);
              }}
            />
          </label>
          {/* 出し入れで下のボタンが動かないよう、文がないときも場所を取っておく */}
          <p aria-live="polite" className={styles.note} id={duplicateId}>
            {duplicate && "その URL はもう入ってます"}
          </p>
          <div className={styles.formActions}>
            <Button
              className={styles.button}
              onPress={() => {
                close();
              }}
            >
              やめる
            </Button>
            <Button className={styles.button} type="submit">
              確定
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
};

// 候補を捨てたら、消える動きを見せ終えてから外す
const SwapTitle = ({
  link,
  disabled,
  editable,
  onSwap,
}: {
  link: Link;
  disabled: boolean;
  editable: boolean;
  onSwap: (back: boolean) => void;
}) => {
  const shown = editable && link.alternate !== undefined;
  const back = link.swapped === true;
  // 切り替えは transition で遅れて描くので、押した時点の向きを覚えておく
  const [spin, setSpin] = useState({ turns: 0, back: false });
  const [wasShown, setWasShown] = useState(shown);
  const [leaving, setLeaving] = useState(false);
  if (shown !== wasShown) {
    setWasShown(shown);
    setLeaving(!shown && !reducedMotion());
  }
  if (!shown && !leaving) {
    return null;
  }
  return (
    <span
      className={styles.swap}
      data-leaving={leaving ? "" : undefined}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) {
          setLeaving(false);
        }
      }}
    >
      <Button
        aria-label="もう 1 つのタイトルに切り替え"
        className={styles.swapButton}
        isDisabled={disabled || leaving}
        onPress={() => {
          setSpin((s) => ({ turns: s.turns + 1, back }));
          onSwap(back);
        }}
      >
        <RefreshCw
          key={spin.turns}
          animate={spin.turns > 0 && !reducedMotion() && (spin.back ? "reverse" : "default")}
          aria-hidden="true"
          size={16}
        />
      </Button>
    </span>
  );
};

// 公開ページの細い「再掲載」の行と同じく、印・タイトル・注記を 1 行に収める
const SlimText = ({ ghost, children }: { ghost: boolean; children: ReactNode }) => (
  <span className={styles.slimText} data-ghost={ghost ? "" : undefined}>
    <span className={styles.repostMark}>再掲載</span>
    {children}
    {ghost && <span className={styles.slimNote}>子がないので保存されません</span>}
  </span>
);

const titleOf = (link: Link) => {
  if (link.title.trim() !== "") {
    return link.title;
  }
  if (link.missing === true) {
    return MISSING_PAGE;
  }
  return isFetchingTitle(link) ? "タイトルを取得中" : "タイトルを取れませんでした";
};

const hostLabel = (link: Link, host: string) =>
  link.checking === true && !isFetchingTitle(link) ? "リンク先を確認中" : host;

const FetchingSpinner = ({ active }: { active: boolean }) =>
  active && <span aria-hidden="true" className={styles.spinner} />;

const LinkRow = ({
  link,
  hot = false,
  suggested = false,
  repost = false,
  firstPublishedOn,
  converted = false,
  unavailable = false,
  hidden = false,
  slim,
  handle,
  action,
  menu,
  actions,
  editable,
}: {
  link: Link;
  hot?: boolean;
  suggested?: boolean;
  repost?: boolean;
  firstPublishedOn?: string;
  converted?: boolean;
  unavailable?: boolean;
  hidden?: boolean;
  slim?: { ghost: boolean };
  handle?: ReactNode;
  action?: ReactNode;
  menu: MenuItem[];
  actions: CardActions;
  // 再掲載は元の記事を書き換えないので、「編集」と切り替えを出さない
  editable: boolean;
}) => {
  const [editing, setEditing] = useState(false);
  const registered = actions.registered.has(link.url);
  const host = new URL(link.url).hostname;
  const { show, dismissed, card } = useLinkPreview({
    url: link.url,
    title: link.title === "" ? host : link.title,
    className: styles.preview,
    load: loadAnyLinkPreview,
  });
  const untitled = link.title.trim() === "";
  const shownTitle = titleOf(link);
  const meta = {
    converted,
    fetching: isFetchingTitle(link),
    hidden,
    missing: link.missing === true,
    registered,
    suggested,
    unavailable,
    unpublished: link.unpublished === true,
    untitled,
  };
  const anchor = (
    <AriaLink
      className={slim === undefined ? styles.title : styles.slimTitle}
      data-dismissed={dismissed ? "" : undefined}
      data-placeholder={untitled ? "" : undefined}
      href={link.url}
      rel="noopener noreferrer"
      target="_blank"
      onFocus={show}
      onHoverStart={show}
    >
      <FetchingSpinner active={meta.fetching} />
      {/* 手直しや並べ替えで動かさないよう、切り替えの type のときだけ滑らせる */}
      <ViewTransition
        default="none"
        update={{
          [`title-switch:${link.id}`]: styles.titleSwitch,
          [`title-switch-back:${link.id}`]: styles.titleSwitchBack,
          default: "none",
        }}
      >
        <span className={styles.titleText} title={link.title}>
          {shownTitle}
        </span>
      </ViewTransition>
      {hot && (
        <span className={styles.hot}>
          {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- <img> だと currentColor で塗れない */}
          <Flame aria-label="ホット" role="img" size={14} />
        </span>
      )}
    </AriaLink>
  );
  return (
    <div
      className={styles.row}
      data-private={hidden || link.unpublished === true ? "" : undefined}
      data-rejected={registered || unavailable || meta.missing ? "" : undefined}
    >
      {handle}
      <Favicon alt="" className={styles.favicon} url={link.url} />
      {slim === undefined ? (
        <span className={styles.text}>
          {anchor}
          {card}
          <LinkMeta
            {...meta}
            firstPublishedOn={firstPublishedOn}
            host={hostLabel(link, host)}
            repost={repost}
          />
        </span>
      ) : (
        <SlimText ghost={slim.ghost}>
          {anchor}
          {card}
          {/* 「再掲載」の印は行頭に出しているので、ここでは重ねない */}
          <LinkMeta {...meta} repost={false} />
        </SlimText>
      )}
      <SwapTitle
        disabled={actions.submitting}
        editable={editable}
        link={link}
        onSwap={(back) => {
          actions.swapTitle(link.id, back);
        }}
      />
      {action}
      <Menu
        items={[
          ...(editable
            ? [
                {
                  label: "編集",
                  onSelect: () => {
                    setEditing(true);
                  },
                },
              ]
            : []),
          ...menu,
        ]}
      />
      {editing && (
        <EditDialog
          link={link}
          onClose={() => {
            setEditing(false);
          }}
          onEdit={(next) => actions.edit(link.id, next)}
        />
      )}
    </div>
  );
};

// lucide の grip-vertical (ISC)
const Grip = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height={16}
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth={2}
    viewBox="0 0 24 24"
    width={16}
  >
    <circle cx="9" cy="12" r="1" />
    <circle cx="9" cy="5" r="1" />
    <circle cx="9" cy="19" r="1" />
    <circle cx="15" cy="12" r="1" />
    <circle cx="15" cy="5" r="1" />
    <circle cx="15" cy="19" r="1" />
  </svg>
);

// 関連記事は sortable にしない。親と一緒に動き、単独では掴めない (spec FR-020)
export const DraftCard = ({
  draft,
  index,
  box,
  actions,
}: {
  draft: Draft;
  index: number;
  box: BoxId;
  actions: CardActions;
}) => {
  const reasonId = useId();
  const [showVisibilityReason, setShowVisibilityReason] = useState(false);
  const visibilityHovered = useHovered();
  const { ref, handleRef, isDragging } = useSortable({
    id: draft.id,
    index,
    group: box,
    // 読み上げ (announcements.ts) で id の代わりに読む
    data: { title: draft.title === "" ? new URL(draft.url).hostname : draft.title, box },
  });
  const last = draft.children.length - 1;
  const remove = removeItem(actions, draft.id, draft.children.length);
  const menuOf = (): MenuItem[] => {
    if (draft.repost === undefined) {
      return [
        hotItem(actions, draft),
        {
          label: "上の記事の関連記事にする",
          disabled: !actions.canMakeChild(draft.id),
          onSelect: () => {
            actions.makeChild(draft.id);
          },
        },
        {
          label: "掲載済みの記事に紐付ける",
          disabled: !actions.canLink(draft.id),
          onSelect: () => {
            actions.startLink(draft.id);
          },
        },
        revertItem(actions, draft.id),
        remove,
      ];
    }
    if (draft.repost.listed) {
      return [
        ...(actions.canUnlist(draft.id)
          ? [
              {
                label: "親の掲載をやめる",
                onSelect: () => {
                  actions.setListed(draft.id, false);
                },
              },
            ]
          : []),
        remove,
      ];
    }
    const home = listedHome(draft, box);
    // 子は消えないので、確認せずに外す
    return [
      {
        label: "紐付けを外す",
        disabled: !canUnlink(draft),
        onSelect: () => {
          actions.unlink(draft.id);
        },
      },
      {
        label: "親も掲載する",
        // 前の公開の掲載がない記事は、その日に載せると backend が断る (specs/018 FR-005)
        disabled: draft.unpublished === true,
        description: listedNote(draft, home),
        onSelect: () => {
          actions.setListed(draft.id, true);
        },
      },
    ];
  };
  return (
    <li
      ref={ref}
      className={styles.card}
      data-draft-id={draft.id}
      data-dragging={isDragging ? "" : undefined}
    >
      <LinkRow
        action={
          (draft.hidden === true || draft.unpublished === true) && (
            <span className={styles.visibilityAction} {...visibilityHovered}>
              <Button
                className={styles.button}
                isDisabled={draft.repost !== undefined || draft.unpublished === true}
                onPress={() => {
                  actions.unhide(draft.id);
                }}
              >
                表示に戻す
              </Button>
              {draft.repost !== undefined && (
                <>
                  <Button
                    aria-describedby={reasonId}
                    aria-label="表示に戻せない理由"
                    className={styles.visibilityHelp}
                    onBlur={() => {
                      setShowVisibilityReason(false);
                    }}
                    onPress={() => {
                      setShowVisibilityReason((shown) => !shown);
                    }}
                  >
                    ?
                  </Button>
                  <span
                    className={styles.visibilityReason}
                    data-open={showVisibilityReason ? "" : undefined}
                    id={reasonId}
                    role="tooltip"
                  >
                    再掲載なので表示を切り替えられません
                  </span>
                </>
              )}
            </span>
          )
        }
        actions={actions}
        converted={actions.converted.has(draft.url)}
        editable={draft.repost === undefined}
        firstPublishedOn={draft.repost?.firstPublishedOn}
        handle={
          <button ref={handleRef} aria-label="並べ替え" className={styles.handle} type="button">
            <Grip />
          </button>
        }
        hidden={draft.hidden === true}
        hot={draft.hot}
        link={draft}
        menu={menuOf()}
        repost={draft.repost !== undefined}
        slim={draft.repost?.listed === false ? { ghost: isGhost(draft) } : undefined}
        suggested={draft.suggested}
        unavailable={actions.unavailable.has(draft.url)}
      />
      {draft.children.length > 0 && (
        <ul className={styles.children}>
          {draft.children.map((child, i) => (
            <li key={child.id} data-draft-id={child.id}>
              <LinkRow
                actions={actions}
                editable={child.repostChild !== true}
                hidden={child.hidden === true}
                hot={child.hot}
                link={child}
                menu={[
                  hotItem(actions, child),
                  {
                    label: "上へ",
                    disabled: i === 0,
                    onSelect: () => {
                      actions.moveChild(draft.id, child.id, -1);
                    },
                  },
                  {
                    label: "下へ",
                    disabled: i === last,
                    onSelect: () => {
                      actions.moveChild(draft.id, child.id, 1);
                    },
                  },
                  // 再掲載の子は記事の親を書き換えないので、親から外せない
                  ...(child.repostChild === true
                    ? []
                    : [
                        {
                          label: "関連記事から外す",
                          disabled: actions.atLimit,
                          onSelect: () => {
                            actions.unmakeChild(draft.id, child.id);
                          },
                        },
                        revertItem(actions, child.id),
                      ]),
                  removeItem(actions, child.id, 0),
                ]}
                repost={child.repostChild === true}
              />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
};
