// entryDate は日付だけの ISO で UTC の 0 時として読まれるため、UTC で書式化しないと前日になりうる
const dateFormat = new Intl.DateTimeFormat("ja-JP", {
  month: "long",
  day: "numeric",
  weekday: "short",
  timeZone: "UTC",
});
const withYearFormat = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "short",
  timeZone: "UTC",
});
// サーバー (UTC) とブラウザで年明けの判定がずれると、SSR とハイドレーションの結果が食い違う
const tokyoYear = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "Asia/Tokyo" });

export const formatEntryDate = (entryDate: string) =>
  (entryDate.startsWith(tokyoYear.format(new Date())) ? dateFormat : withYearFormat).format(
    new Date(entryDate),
  );

const dateTimeFormat = new Intl.DateTimeFormat("ja-JP", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Tokyo",
});

export const formatDateTime = (at: string) => dateTimeFormat.format(new Date(at));

export const formatFirstPublished = (date: string) => `再掲載 · ${formatEntryDate(date)}に初掲載`;

// フィードの題名と OG 画像 (backend の feed.go) は画像を長くキャッシュするので、今年かどうかで形を変えない
export const formatEntryDateWithoutYear = (entryDate: string) =>
  dateFormat.format(new Date(entryDate));
