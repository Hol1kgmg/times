import { useId } from "react";
import type { Category } from "#/shared/api";
import { category } from "#/shared/api/schemas";
import { categoryIcons } from "#/shared/ui/category-icons";
import { toPercent } from "../model/check";
import type { CheckRow } from "../model/check";
import { categoryReport, judgedRows, thresholdReport } from "../model/report";
import type { Ratio } from "../model/report";
import styles from "./report.module.css";
import { shortNames } from "./short-names";

const thresholds = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];

const RatioCell = ({ value: { count, total } }: { value: Ratio }) => {
  const percent = total === 0 ? undefined : toPercent(count / total);
  return (
    <td className={styles.cell}>
      <span className={styles.ratio}>
        <span>{percent === undefined ? "—" : `${percent}%`}</span>
        <span className={styles.fraction}>
          {count}/{total}
        </span>
      </span>
      <span aria-hidden className={styles.track}>
        <span className={styles.fill} style={{ inlineSize: `${percent ?? 0}%` }} />
      </span>
    </td>
  );
};

const CategoryName = ({ value }: { value: Category }) => {
  const Icon = categoryIcons[value];
  return (
    <span className={styles.category} title={value}>
      <Icon className={styles.icon} role="none" size={16} />
      <span aria-hidden>{shortNames[value]}</span>
      <span className="sr-only">{value}</span>
    </span>
  );
};

export const Report = ({ rows, threshold }: { rows: CheckRow[]; threshold: number }) => {
  const thresholdId = useId();
  const categoryId = useId();
  const judged = judgedRows(rows);
  // 今の値を途中に差し込むと、しきい値を動かすたびに行がずれる
  const steps = [
    { key: "current", value: threshold, current: true },
    ...thresholds.map((value) => ({ key: String(value), value, current: false })),
  ];
  return (
    <div className={styles.report}>
      <section className={styles.section}>
        <h2 className={styles.heading} id={thresholdId}>
          しきい値ごとの見込み
        </h2>
        <p className={styles.note}>
          判定できた {judged.length} 件で計算してます。一致は、今のカテゴリと同じという意味です
        </p>
        <table aria-labelledby={thresholdId} className={styles.table}>
          <thead>
            <tr>
              <th className={styles.column} scope="col">
                しきい値
              </th>
              <th className={styles.column} scope="col">
                カテゴリが付く割合
              </th>
              <th className={styles.column} scope="col">
                付いた中の一致率
              </th>
            </tr>
          </thead>
          <tbody>
            {steps.map(({ key, value, current }) => {
              const { assigned, agreed } = thresholdReport(judged, value);
              return (
                <tr key={key} className={styles.row} data-current={current ? "" : undefined}>
                  <th className={styles.cell} scope="row">
                    {current && "今 "}
                    {toPercent(value)}%
                  </th>
                  <RatioCell value={assigned} />
                  <RatioCell value={agreed} />
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className={styles.section}>
        <h2 className={styles.heading} id={categoryId}>
          カテゴリごとの一致
        </h2>
        <p className={styles.note}>しきい値に関係なく、AI の 1 位のカテゴリで数えてます</p>
        <table aria-labelledby={categoryId} className={styles.table}>
          <thead>
            <tr>
              <th className={styles.column} scope="col">
                カテゴリ
              </th>
              <th className={styles.column} scope="col">
                拾えた割合
              </th>
              <th className={styles.column} scope="col">
                当たった割合
              </th>
              <th className={styles.column} scope="col">
                多いズレ先
              </th>
            </tr>
          </thead>
          <tbody>
            {category.options.map((c) => {
              const { found, correct, miss } = categoryReport(judged, c);
              return (
                <tr key={c} className={styles.row}>
                  <th className={styles.cell} scope="row">
                    <CategoryName value={c} />
                  </th>
                  <RatioCell value={found} />
                  <RatioCell value={correct} />
                  <td className={styles.cell}>
                    {miss === undefined ? (
                      "—"
                    ) : (
                      <span className={styles.miss}>
                        <CategoryName value={miss.category} />
                        <span className={styles.fraction}>{miss.count} 件</span>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <dl className={styles.terms}>
          <div>
            <dt>拾えた割合</dt>
            <dd>今そのカテゴリの記事のうち、AI も同じ答えだった割合</dd>
          </div>
          <div>
            <dt>当たった割合</dt>
            <dd>AI がそう答えた記事のうち、今も同じカテゴリの割合</dd>
          </div>
        </dl>
      </section>
    </div>
  );
};
