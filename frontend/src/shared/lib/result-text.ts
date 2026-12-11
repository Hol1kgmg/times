export const resultText = (items: readonly unknown[] | undefined) => {
  if (items === undefined) {
    return "";
  }
  return items.length === 0 ? "見つかりませんでした" : `${items.length} 件見つかりました`;
};
