import { useCallback, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Button,
  CheckboxButton,
  CheckboxField,
  Disclosure,
  DisclosurePanel,
  Group as ActionGroup,
  Link,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  ToggleButton,
  ToggleButtonGroup,
} from "react-aria-components";
import { flushSync } from "react-dom";
import type {
  ArticleId,
  Category,
  CategoryProposal,
  CategoryProposalDecision,
  CategoryProposalList,
  CategoryProposalState,
  FailedCategoryProposal,
} from "#/shared/api";
import {
  category,
  categoryProposalDecisionLimit,
  categoryProposalState,
} from "#/shared/api/schemas";
import { copyText } from "#/shared/lib/copy-text";
import { formatDateTime, formatEntryDate } from "#/shared/lib/entry-date";
import { failureMessage } from "#/shared/lib/failure-message";
import { categoryIcons } from "#/shared/ui/category-icons";
import { Chevron } from "#/shared/ui/chevron";
import { CopyToast, useCopyToast } from "#/shared/ui/copy-toast";
import { banIcon } from "#/shared/ui/icons/ban";
import { checkIcon } from "#/shared/ui/icons/check";
import { circleIcon } from "#/shared/ui/icons/circle";
import { clipboardIcon } from "#/shared/ui/icons/clipboard";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { minusIcon } from "#/shared/ui/icons/minus";
import { RouterLink } from "#/shared/ui/router-link";
import { toast } from "#/shared/ui/toast";
import styles from "./category-proposals-view.module.css";

type Decide = (items: CategoryProposalDecision[]) => Promise<FailedCategoryProposal[]>;

interface CategoryFilter {
  from: Category[];
  to: Category[];
}

interface ViewProps extends CategoryProposalList {
  states: CategoryProposalState[];
  onStatesToggle: (toggled: CategoryProposalState[]) => void;
  categories: CategoryFilter;
  onCategoriesChange: (categories: CategoryFilter) => void;
  onApply: Decide;
  onDismiss: Decide;
  onReopen: (id: ArticleId) => Promise<void>;
}

type Outcome = "sending" | "applied" | "dismissed" | "reopened" | FailedCategoryProposal["reason"];

const stateLabels: Record<CategoryProposalState, string> = {
  ready: "Ready",
  blocked: "Stuck",
  applied: "Done",
  dismissed: "Skip",
};

interface Decision {
  state: CategoryProposalState;
  outcome: Outcome;
}

const failureLabels: Record<FailedCategoryProposal["reason"], string> = {
  "proposal-changed": "候補の内容が変わってます",
  "follows-parent": "親に従う記事になってます",
  "category-changed": "ほかで変わってます",
  unexpected: "反映できませんでした",
};

const isFailure = (outcome: Outcome | undefined): outcome is FailedCategoryProposal["reason"] =>
  outcome !== undefined && outcome in failureLabels;

const arrowIcon = "M5 12h14m-6 -6l6 6l-6 6";

const stateIcons: Record<CategoryProposalState, string> = {
  ready: circleIcon,
  blocked: banIcon,
  applied: checkIcon,
  dismissed: minusIcon,
};

const decisionTexts = {
  applied: { verb: "反映", done: "反映しました", failed: "反映できませんでした" },
  dismissed: { verb: "見送り", done: "見送りました", failed: "見送れませんでした" },
};

const categoryOrder = (c: Category) => category.options.indexOf(c);

// 同じ変更が続くと、1 つの問いのまま続けて判断できる
const sortByChange = (items: CategoryProposal[]) =>
  items.toSorted(
    (a, b) =>
      categoryOrder(a.from) - categoryOrder(b.from) || categoryOrder(a.to) - categoryOrder(b.to),
  );

// 何も選んでいなければ絞り込まない
const matches = (selected: Category[], value: Category) =>
  selected.length === 0 || selected.includes(value);

const Check = ({
  label,
  ...props
}: {
  label: string;
  isSelected: boolean;
  isIndeterminate?: boolean;
  isDisabled?: boolean;
  onChange: (selected: boolean) => void;
}) => (
  <CheckboxField {...props} aria-label={label} className={styles.check}>
    <CheckboxButton className={styles.checkbox}>
      <span aria-hidden className={styles.box}>
        {(props.isSelected || props.isIndeterminate === true) && (
          <LineIcon d={props.isIndeterminate === true ? minusIcon : checkIcon} size={12} />
        )}
      </span>
    </CheckboxButton>
  </CheckboxField>
);

const Filter = ({
  counts,
  states,
  onStatesToggle,
}: Pick<ViewProps, "counts" | "states" | "onStatesToggle">) => (
  <ToggleButtonGroup
    aria-label="表示する状態"
    className={styles.filter}
    selectedKeys={states}
    selectionMode="multiple"
    onSelectionChange={(keys) => {
      onStatesToggle(
        categoryProposalState.options.filter((s) => keys.has(s) !== states.includes(s)),
      );
    }}
  >
    {categoryProposalState.options.map((s) => (
      <ToggleButton key={s} className={styles.filterItem} data-state={s} id={s}>
        <LineIcon className={styles.stateIcon} d={stateIcons[s]} size={14} />
        <span className={styles.filterLabel} data-text={stateLabels[s]}>
          {stateLabels[s]}
        </span>
        <span className={styles.filterCount}>{counts[s]}</span>
      </ToggleButton>
    ))}
  </ToggleButtonGroup>
);

const CategoryMenu = ({
  label,
  selected,
  countOf,
  onChange,
}: {
  label: string;
  selected: Category[];
  countOf: (value: Category) => number;
  onChange: (selected: Category[]) => void;
}) => (
  <MenuTrigger>
    <Button
      aria-label={`${label}のカテゴリで絞り込む、${selected.length === 0 ? "指定なし" : selected.join("・")}`}
      className={styles.menuButton}
      data-active={selected.length > 0 ? "" : undefined}
    >
      {label}
      <span className={styles.menuCount}>{selected.length > 0 && selected.length}</span>
      <Chevron className={styles.chevron} size={14} />
    </Button>
    <Popover className={styles.menu} offset={4} placement="bottom end">
      <Menu
        aria-label={`${label}のカテゴリ`}
        className={styles.menuList}
        selectedKeys={selected}
        selectionMode="multiple"
        onSelectionChange={(keys) => {
          onChange(category.options.filter((c) => keys === "all" || keys.has(c)));
        }}
      >
        {category.options.map((c) => {
          const Icon = categoryIcons[c];
          return (
            <MenuItem key={c} className={styles.menuItem} id={c} textValue={c}>
              {({ isSelected }) => (
                <>
                  <span aria-hidden className={styles.box}>
                    {isSelected && <LineIcon d={checkIcon} size={12} />}
                  </span>
                  <Icon className={styles.categoryIcon} role="none" size={16} />
                  <span>{c}</span>
                  <span className={styles.menuItemCount}>{countOf(c)}</span>
                </>
              )}
            </MenuItem>
          );
        })}
      </Menu>
    </Popover>
  </MenuTrigger>
);

const Change = ({ from, to }: { from: Category; to: Category }) => {
  const FromIcon = categoryIcons[from];
  const ToIcon = categoryIcons[to];
  return (
    <span className={styles.change}>
      <span className={styles.category}>
        <FromIcon className={styles.categoryIcon} role="none" size={14} />
        {from}
      </span>
      <LineIcon className={styles.arrow} d={arrowIcon} size={14} />
      <span className="sr-only">から</span>
      <span className={styles.category} data-to="">
        <ToIcon className={styles.categoryIcon} role="none" size={14} />
        {to}
      </span>
    </span>
  );
};

const EditLink = ({ entryDate, children }: { entryDate: string; children: ReactNode }) => (
  <RouterLink className={styles.link} params={{ date: entryDate }} to="/admin/digests/$date/edit">
    {children}
  </RouterLink>
);

const StatePill = ({ state, hidden }: { state: CategoryProposalState; hidden: boolean }) => (
  <span className={styles.pill} data-hidden={hidden ? "" : undefined} data-state={state}>
    <LineIcon className={styles.pillIcon} d={stateIcons[state]} size={12} />
    <span className={styles.pillLabel}>{stateLabels[state]}</span>
  </span>
);

const usualSummary = (item: CategoryProposal) => {
  if (item.state === "ready") {
    const followers = item.followers.length === 0 ? "" : `・子 ${item.followers.length} 件`;
    return `掲載 ${item.placements.length} 日${followers}`;
  }
  if (item.state === "blocked") {
    return item.blocked.reason === "follows-parent" ? "親のカテゴリに従う" : "ほかで変更済み";
  }
  return formatDateTime(item.decidedAt);
};

const summaryOf = (item: CategoryProposal, outcome: Outcome | undefined) => {
  if (isFailure(outcome)) {
    return failureLabels[outcome];
  }
  return outcome === "reopened" ? "見送りを取り消しました" : usualSummary(item);
};

const Details = ({ item }: { item: CategoryProposal }) => (
  <div className={styles.details}>
    {item.state === "ready" && (
      <p>
        変わる掲載:{" "}
        {item.placements.map((p, i) => (
          <span key={p.entryDate}>
            {i > 0 && "・"}
            <EditLink entryDate={p.entryDate}>{formatEntryDate(p.entryDate)}</EditLink>
            {p.repost && " 再掲載"}
          </span>
        ))}
      </p>
    )}
    {item.state === "ready" && item.followers.length > 0 && (
      <p>一緒に移動: {item.followers.map((title) => `「${title}」`).join("")}</p>
    )}
    {item.state === "blocked" && (
      <p>
        {item.blocked.reason === "follows-parent" ? (
          <>
            親「{item.blocked.parent.title}」のカテゴリに従うので、単独では変えられません{" "}
            <EditLink entryDate={item.blocked.parent.entryDate}>
              {formatEntryDate(item.blocked.parent.entryDate)}を編集
            </EditLink>
          </>
        ) : (
          `候補が出た後に「${item.currentCategory}」へ変わってます`
        )}
      </p>
    )}
    <p>
      候補: {item.agentName} · {formatDateTime(item.proposedAt)}
    </p>
  </div>
);

const Meta = ({ item, outcome }: { item: CategoryProposal; outcome: Outcome | undefined }) => {
  const summary = summaryOf(item, outcome);
  return (
    <Disclosure className={styles.meta}>
      <div className={styles.metaLine}>
        <StatePill
          hidden={outcome === "reopened"}
          state={outcome === "applied" || outcome === "dismissed" ? outcome : item.state}
        />
        <Change from={item.from} to={item.to} />
        <Button
          aria-label={`${summary}、「${item.title}」の詳細`}
          className={styles.toggle}
          slot="trigger"
        >
          <span className={styles.summary}>{summary}</span>
          <Chevron className={styles.chevron} size={14} />
        </Button>
      </div>
      <DisclosurePanel className={styles.panel}>
        <Details item={item} />
      </DisclosurePanel>
    </Disclosure>
  );
};

const Reason = ({ text }: { text: string }) => {
  const [clipped, setClipped] = useState(false);
  const [open, setOpen] = useState(false);
  // 閉じる動きが終わるまで折り返しを残さないと、先に 1 行へ戻って下の行が消える
  const [wrapped, setWrapped] = useState(false);
  const textRef = useRef<HTMLSpanElement>(null);
  const observeClip = useCallback(
    (el: HTMLSpanElement) => {
      textRef.current = el;
      const observer = new ResizeObserver(() => {
        // 開くと折り返して収まるので、測ると閉じるボタンが消える
        if (!wrapped) {
          setClipped(el.scrollWidth > el.clientWidth);
        }
      });
      observer.observe(el);
      return () => {
        observer.disconnect();
      };
    },
    [wrapped],
  );
  const toggle = () => {
    const el = textRef.current;
    if (el === null || el.getAnimations().length > 0) {
      return;
    }
    flushSync(() => {
      setOpen(!open);
      setWrapped(true);
    });
    const heights = ["1lh", `${el.scrollHeight}px`];
    const animation = el.animate(
      { height: open ? heights.toReversed() : heights },
      {
        duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 200,
        easing: "ease-out",
        fill: "forwards",
      },
    );
    animation.addEventListener("finish", () => {
      flushSync(() => {
        setWrapped(!open);
      });
      animation.cancel();
    });
  };

  const content = (
    <span ref={observeClip} className={styles.reasonText} data-wrapped={wrapped ? "" : undefined}>
      {text}
    </span>
  );
  return (
    <p className={styles.reason}>
      {clipped ? (
        <Button aria-expanded={open} className={styles.reasonToggle} onPress={toggle}>
          {content}
          <Chevron className={styles.chevron} size={14} />
        </Button>
      ) : (
        content
      )}
    </p>
  );
};

const CopyIdButton = ({ item }: { item: CategoryProposal }) => {
  const { shown, show } = useCopyToast();
  const copy = async () => {
    if (await copyText(item.articleId)) {
      show();
    }
  };
  return (
    <CopyToast className={styles.copyWrap} shown={shown}>
      <Button
        aria-label={`「${item.title}」の ID をコピー`}
        className={styles.copy}
        onPress={() => {
          void copy();
        }}
      >
        <LineIcon d={shown ? checkIcon : clipboardIcon} size={20} />
      </Button>
    </CopyToast>
  );
};

const Row = ({
  item,
  outcome,
  selected,
  onSelect,
  onApply,
  onDismiss,
  onReopen,
}: {
  item: CategoryProposal;
  outcome: Outcome | undefined;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  onApply: () => void;
  onDismiss: () => void;
  onReopen: () => void;
}) => {
  const open = outcome === undefined || isFailure(outcome);
  const sending = outcome === "sending";
  return (
    <li
      className={styles.row}
      data-decided={open || sending ? undefined : ""}
      data-failed={isFailure(outcome) ? "" : undefined}
      data-selected={selected ? "" : undefined}
    >
      {item.state === "ready" && open && (
        <Check isSelected={selected} label={`「${item.title}」を選ぶ`} onChange={onSelect} />
      )}
      <div className={styles.body}>
        <Link className={styles.title} href={item.url} rel="noopener noreferrer" target="_blank">
          <span title={item.title}>{item.title}</span>
        </Link>
        <Reason text={item.reason} />
        <Meta item={item} outcome={outcome} />
      </div>
      <div className={styles.actions}>
        {item.state === "ready" && (
          <Button
            aria-label={`「${item.title}」を反映`}
            className={styles.button}
            isDisabled={sending}
            onPress={onApply}
          >
            反映
          </Button>
        )}
        {(item.state === "ready" || item.state === "blocked") && (
          <Button
            aria-label={`「${item.title}」を見送り`}
            className={styles.button}
            isDisabled={sending}
            onPress={onDismiss}
          >
            見送り
          </Button>
        )}
        {item.state === "dismissed" && (
          <Button
            aria-label={`「${item.title}」の見送りを取り消す`}
            className={styles.button}
            isDisabled={sending}
            onPress={onReopen}
          >
            見送りを取り消す
          </Button>
        )}
        <CopyIdButton item={item} />
      </div>
    </li>
  );
};

export const CategoryProposalsView = ({
  items,
  counts,
  states,
  onStatesToggle,
  categories,
  onCategoriesChange,
  onApply,
  onDismiss,
  onReopen,
}: ViewProps) => {
  const [selected, setSelected] = useState<ReadonlySet<ArticleId>>(new Set());
  const [decisions, setDecisions] = useState<ReadonlyMap<ArticleId, Decision>>(new Map());
  const [loaded, setLoaded] = useState(items);
  // key で作り直すと、絞り込みのボタンまで作り直されてフォーカスが外れる
  if (loaded !== items) {
    setLoaded(items);
    setSelected(new Set());
    // 送信中の候補を読み直した後も押せると、同じ候補を二重に送れてしまう
    setDecisions((prev) => new Map([...prev].filter(([, d]) => d.outcome === "sending")));
  }

  const select = (ids: ArticleId[], on: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (on) {
          next.add(id);
        } else {
          next.delete(id);
        }
      }
      return next;
    });
  };
  const mark = (targets: CategoryProposal[], outcomeFor: (id: ArticleId) => Outcome | null) => {
    setDecisions((prev) => {
      const next = new Map(prev);
      for (const { articleId, state } of targets) {
        const outcome = outcomeFor(articleId);
        if (outcome === null) {
          next.delete(articleId);
        } else {
          next.set(articleId, { state, outcome });
        }
      }
      return next;
    });
  };
  // 送信中に読み直して状態が変わった行に、読み直す前の結果を付けない
  const outcomeOf = ({ articleId, state }: CategoryProposal) => {
    const decision = decisions.get(articleId);
    return decision?.outcome === "sending" || decision?.state === state
      ? decision.outcome
      : undefined;
  };

  const decide = async (targets: CategoryProposal[], done: "applied" | "dismissed") => {
    const text = decisionTexts[done];
    const send = done === "applied" ? onApply : onDismiss;
    let succeeded = 0;
    let rejected = 0;
    mark(targets, () => "sending");
    try {
      for (let start = 0; start < targets.length; start += categoryProposalDecisionLimit) {
        const batch = targets.slice(start, start + categoryProposalDecisionLimit);
        // oxlint-disable-next-line no-await-in-loop -- 途中で失敗したら残りを送らず、どこまで決まったかを示す
        const failed = await send(
          batch.map((t) => ({ articleId: t.articleId, from: t.from, category: t.to })),
        );
        const reasons = new Map(failed.map((f) => [f.articleId, f.reason]));
        mark(batch, (id) => reasons.get(id) ?? done);
        select(
          batch.map((t) => t.articleId),
          false,
        );
        succeeded += batch.length - failed.length;
        rejected += failed.length;
      }
    } catch (error) {
      mark(targets.slice(succeeded + rejected), () => null);
      toast.error(failureMessage(error, text.verb));
    }
    if (succeeded > 0) {
      toast.success(`${succeeded} 件を${text.done}`);
    }
    if (rejected > 0) {
      toast.error(`${rejected} 件は${text.failed}。開き直して、赤枠の記事を確かめてください`);
    }
  };
  const reopen = async (item: CategoryProposal) => {
    mark([item], () => "sending");
    try {
      await onReopen(item.articleId);
      mark([item], () => "reopened");
      toast.success("見送りを取り消しました");
    } catch (error) {
      mark([item], () => null);
      toast.error(failureMessage(error, "取り消し"));
    }
  };

  const isSelectable = (item: CategoryProposal) => {
    const outcome = outcomeOf(item);
    return item.state === "ready" && (outcome === undefined || isFailure(outcome));
  };
  const visible = sortByChange(
    items.filter((i) => matches(categories.from, i.from) && matches(categories.to, i.to)),
  );
  const selectable = visible.filter(isSelectable);
  const chosen = selectable.filter((i) => selected.has(i.articleId));
  const all = chosen.length > 0 && chosen.length === selectable.length;
  const changeCategories = (next: Partial<CategoryFilter>) => {
    // 見えなくなった候補を選んだまま残すと、確かめずにまとめて反映してしまう
    setSelected(new Set());
    onCategoriesChange({ ...categories, ...next });
  };

  return (
    <div className={styles.page}>
      <div className={styles.content}>
        <h1 className={styles.heading}>カテゴリの見直し</h1>
        <div className={styles.list}>
          <div className={styles.bar}>
            <div className={styles.filters}>
              <Filter counts={counts} states={states} onStatesToggle={onStatesToggle} />
              <ActionGroup aria-label="カテゴリの絞り込み" className={styles.menus}>
                <CategoryMenu
                  countOf={(c) =>
                    items.filter((i) => i.from === c && matches(categories.to, i.to)).length
                  }
                  label="変更前"
                  selected={categories.from}
                  onChange={(from) => {
                    changeCategories({ from });
                  }}
                />
                <CategoryMenu
                  countOf={(c) =>
                    items.filter((i) => i.to === c && matches(categories.from, i.from)).length
                  }
                  label="変更後"
                  selected={categories.to}
                  onChange={(to) => {
                    changeCategories({ to });
                  }}
                />
              </ActionGroup>
            </div>
            <div className={styles.selection}>
              <Check
                isDisabled={selectable.length === 0}
                isIndeterminate={chosen.length > 0 && !all}
                isSelected={all}
                label="表示中の Ready をすべて選ぶ"
                onChange={(on) => {
                  select(
                    selectable.map((i) => i.articleId),
                    on,
                  );
                }}
              />
              <span className={styles.bulkCount}>
                <span className={styles.total}>{visible.length} 件・</span>選択中 {chosen.length}
                &nbsp;件
              </span>
              <ActionGroup aria-label="選んだ候補の操作" className={styles.actions}>
                <Button
                  aria-label="まとめて反映"
                  className={styles.button}
                  isDisabled={chosen.length === 0}
                  onPress={() => {
                    void decide(chosen, "applied");
                  }}
                >
                  反映
                </Button>
                <Button
                  aria-label="まとめて見送り"
                  className={styles.button}
                  isDisabled={chosen.length === 0}
                  onPress={() => {
                    void decide(chosen, "dismissed");
                  }}
                >
                  見送り
                </Button>
              </ActionGroup>
            </div>
          </div>
          {visible.length === 0 ? (
            <p className={styles.empty}>
              {items.length === 0
                ? `${states.length === 0 ? "" : `${states.map((s) => stateLabels[s]).join("・")} の`}候補はありません`
                : "このカテゴリの候補はありません"}
            </p>
          ) : (
            <ul className={styles.rows}>
              {visible.map((item) => (
                <Row
                  key={item.articleId}
                  item={item}
                  outcome={outcomeOf(item)}
                  selected={selected.has(item.articleId)}
                  onApply={() => {
                    void decide([item], "applied");
                  }}
                  onDismiss={() => {
                    void decide([item], "dismissed");
                  }}
                  onReopen={() => {
                    void reopen(item);
                  }}
                  onSelect={(on) => {
                    select([item.articleId], on);
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
