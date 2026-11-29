// トップは最新の 1 日分だけを見せ、timeline は未ログインに直近の範囲だけを見せる (specs/016 FR-006)
export const digestDestination = (date: string, recentDatesNewestFirst: string[]): string =>
  date === recentDatesNewestFirst[0] || !recentDatesNewestFirst.includes(date)
    ? "/"
    : `/timeline?${new URLSearchParams({ date })}`;
