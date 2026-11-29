// トップは最新の 1 日分だけを見せ、timeline は未ログインに直近の範囲だけを見せる (specs/016 FR-006)
export const digestDestination = (
  date: string,
  publishedDatesNewestFirst: string[],
  since: string | undefined,
): string =>
  since === undefined ||
  date < since ||
  date === publishedDatesNewestFirst[0] ||
  !publishedDatesNewestFirst.includes(date)
    ? "/"
    : `/timeline?${new URLSearchParams({ date })}`;
