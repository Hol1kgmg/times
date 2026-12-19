import type { Loaded } from "./board";
import { rethrowSessionExpired } from "./rethrow-session-expired";

type Translate = (title: string) => Promise<string | null>;

const orUntranslated = async (title: string, translate: Translate) => {
  if (title.trim() === "") {
    return null;
  }
  try {
    return await translate(title);
  } catch (error) {
    rethrowSessionExpired(error);
    // 未翻訳のまま出し、編集画面の翻訳ボタンで訳してもらう (#105)
    return null;
  }
};

export const translateTitles = async (
  title: string,
  altTitle: string | null,
  translate: Translate,
): Promise<Loaded> => {
  const [translation, altTranslation] = await Promise.all([
    orUntranslated(title, translate),
    altTitle === null ? null : orUntranslated(altTitle, translate),
  ]);
  return {
    source: { title, translation },
    ...(altTitle !== null && { alternate: { title: altTitle, translation: altTranslation } }),
  };
};
