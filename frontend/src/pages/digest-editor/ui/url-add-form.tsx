import { useId, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Button } from "react-aria-components";
import { newChildArticle } from "#/shared/api";
import { isSessionExpired } from "#/shared/auth";
import { clipboardIcon } from "#/shared/ui/icons/clipboard";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { toast } from "#/shared/ui/toast";
import { rejectedText, useAddUrl } from "../model/add-url";
import { addDraft, rejectAdd, stripTracking } from "../model/board";
import type { Board } from "../model/board";
import styles from "./url-add-form.module.css";

const clearIcon = "M18 6l-12 12M6 6l12 12";

interface UrlAddFormProps {
  board: Board;
  setBoard: Dispatch<SetStateAction<Board>>;
  setSuggesting: Dispatch<SetStateAction<number>>;
  setAdding: Dispatch<SetStateAction<number>>;
}

export const UrlAddForm = ({ board, setBoard, setSuggesting, setAdding }: UrlAddFormProps) => {
  const { fill, settle } = useAddUrl(setBoard, setSuggesting);
  const [url, setUrl] = useState("");
  // クリップボードを読めないのは欄の誤りではないので、欄を invalid にしない
  const [addError, setAddError] = useState<{ text: string; invalid: boolean }>();
  const urlInput = useRef<HTMLInputElement>(null);
  const errorId = useId();

  const onAdd = async (input: string) => {
    if (!newChildArticle.shape.url.safeParse(input).success) {
      setAddError({ text: "http か https の URL を入れてください", invalid: true });
      return;
    }
    const link = stripTracking(input);
    const rejected = rejectAdd(board, link);
    if (rejected !== null) {
      setAddError({ text: rejectedText[rejected], invalid: true });
      return;
    }
    setAddError(undefined);
    const id = crypto.randomUUID();
    // 判定と押下の間に取得やエージェントで同じ URL が入ったら、2 つ目は入れない
    setBoard((b) => {
      const added = addDraft(b, link, id);
      return typeof added === "string" ? b : added;
    });
    setUrl("");
    setAdding((n) => n + 1);
    try {
      const loaded = await fill(id, link).finally(() => {
        setAdding((n) => n - 1);
      });
      await settle(id, link, loaded.source.title);
    } catch (error) {
      if (!isSessionExpired(error)) {
        throw error;
      }
      toast.error(
        "ログインが切れたので未分類に入れました。別のタブでログインし直してから振り分けてください",
      );
    }
  };

  const onPaste = async () => {
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setAddError({ text: "クリップボードを読めませんでした。欄に貼ってください", invalid: false });
      return;
    }
    // 弾かれたときに何が貼られたか見えるよう、先に入力欄へ入れる
    setUrl(text.trim());
    await onAdd(text.trim());
  };

  const onClear = () => {
    setUrl("");
    setAddError(undefined);
    urlInput.current?.focus();
  };

  return (
    <>
      <form
        className={styles.add}
        onSubmit={(e) => {
          e.preventDefault();
          void onAdd(url);
        }}
      >
        <div className={styles.urlField}>
          <input
            ref={urlInput}
            aria-describedby={errorId}
            aria-invalid={addError?.invalid === true}
            aria-label="記事の URL"
            className={styles.urlInput}
            maxLength={2000}
            placeholder="https://example.com/article"
            required
            type="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setAddError(undefined);
            }}
          />
          <Button
            aria-label={url === "" ? "クリップボードから追加" : "入力を消去"}
            className={styles.fieldButton}
            onPress={() => {
              if (url === "") {
                void onPaste();
              } else {
                onClear();
              }
            }}
          >
            <LineIcon d={url === "" ? clipboardIcon : clearIcon} size={20} />
          </Button>
        </div>
        <Button className={styles.button} type="submit">
          追加
        </Button>
      </form>
      {/* 出し入れで下のボタンが動かないよう、文がないときも場所を取っておく */}
      <p aria-live="polite" className={styles.message} id={errorId}>
        {addError?.text}
      </p>
    </>
  );
};
