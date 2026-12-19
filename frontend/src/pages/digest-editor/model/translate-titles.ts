import type { Link } from "./board";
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
): Promise<{ translation: string | null; alternate: Link["alternate"] }> => {
  const [translation, altTranslation] = await Promise.all([
    orUntranslated(title, translate),
    altTitle === null ? null : orUntranslated(altTitle, translate),
  ]);
  return {
    translation,
    alternate: altTitle === null ? undefined : { title: altTitle, translation: altTranslation },
  };
};
