import { getRouteApi } from "@tanstack/react-router";
import { Button, Disclosure, DisclosurePanel } from "react-aria-components";
import { Chevron } from "#/shared/ui/chevron";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { lockIcon } from "#/shared/ui/icons/lock";
import { pencilIcon } from "#/shared/ui/icons/pencil";
import { RouterLink } from "#/shared/ui/router-link";
import { groupByMonth } from "../model/group-by-month";
import type { DigestStatus, DigestSummary } from "#/shared/api";
import type { YearGroup } from "../model/group-by-month";
import styles from "./digest-list-page.module.css";

const route = getRouteApi("/_shell/_admin/admin/digests/");

// entryDate は UTC の 0 時として読まれるため、UTC で書式化しないと前日になりうる
const dayFormat = new Intl.DateTimeFormat("ja-JP", {
  day: "numeric",
  weekday: "short",
  timeZone: "UTC",
});

// ほとんどが公開なので、印は公開以外にだけ付ける (specs/006 research R6)
const statusMark: Record<DigestStatus, { label: string; icon: string } | undefined> = {
  draft: { label: "下書き", icon: pencilIcon },
  published: undefined,
  private: { label: "非公開", icon: lockIcon },
};

const StatusIcon = ({ d }: { d: string }) => <LineIcon className={styles.icon} d={d} size={14} />;

const Legend = () => (
  <ul className={styles.legend}>
    {(["draft", "private"] as const).map((status) => {
      const mark = statusMark[status];
      return (
        mark && (
          <li key={status} className={styles.legendItem}>
            <span className={styles.swatch} data-status={status}>
              <StatusIcon d={mark.icon} />
            </span>
            {mark.label}
          </li>
        )
      );
    })}
  </ul>
);

const Day = ({ digest }: { digest: DigestSummary }) => {
  const mark = statusMark[digest.status];
  return (
    <RouterLink
      className={styles.day}
      data-status={digest.status}
      params={{ date: digest.entryDate }}
      to="/admin/digests/$date/edit"
    >
      {dayFormat.format(new Date(digest.entryDate))}
      {mark && (
        <>
          <StatusIcon d={mark.icon} />
          <span className="sr-only">{mark.label}</span>
        </>
      )}
    </RouterLink>
  );
};

const Year = ({ group, defaultOpen }: { group: YearGroup; defaultOpen: boolean }) => (
  <Disclosure className={styles.yearItem} defaultExpanded={defaultOpen}>
    <h2 className={styles.yearHeading}>
      <Button className={styles.year} slot="trigger">
        {group.year} 年
        <Chevron className={styles.chevron} size={18} />
      </Button>
    </h2>
    <DisclosurePanel className={styles.panel}>
      <div className={styles.panelInner}>
        {group.months.map((m) => (
          <section key={m.month} className={styles.month}>
            <h3 className={styles.monthHeading}>
              {m.month}月<span className={styles.count}>{m.items.length} 件</span>
            </h3>
            <ul className={styles.days}>
              {m.items.map((d) => (
                <li key={d.id}>
                  <Day digest={d} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </DisclosurePanel>
  </Disclosure>
);

export const DigestListView = ({ digests }: { digests: DigestSummary[] }) => (
  <div className={styles.page}>
    <h1 className={styles.heading}>記事を編集</h1>
    {digests.length === 0 ? (
      <p className={styles.empty}>まだ Digest がありません</p>
    ) : (
      <>
        <Legend />
        <div className={styles.years}>
          {groupByMonth(digests).map((y, i) => (
            <Year key={y.year} defaultOpen={i === 0} group={y} />
          ))}
        </div>
      </>
    )}
  </div>
);

export const DigestListPage = () => <DigestListView digests={route.useLoaderData().digests} />;
