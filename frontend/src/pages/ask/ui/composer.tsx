import type { Ref } from "react";
import { Button } from "react-aria-components";
import { LineIcon } from "#/shared/ui/icons/line-icon";
import { QUESTION_MAX } from "../model/ask";
import styles from "./composer.module.css";

// tabler の arrow-up と player-stop (MIT)
const sendIcon = "M12 5l0 14M18 11l-6 -6M6 11l6 -6";
const stopIcon = "M5 7a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2z";

export type ComposerButton =
  | { kind: "send"; disabled: boolean }
  | { kind: "stop"; disabled: boolean; onStop: () => void };

export const Composer = ({
  text,
  disabled,
  button,
  inputRef,
  placeholder = "探している記事の情報を書く",
  onTextChange,
  onSubmit,
}: {
  text: string;
  placeholder?: string;
  disabled: boolean;
  button: ComposerButton;
  inputRef?: Ref<HTMLTextAreaElement>;
  onTextChange: (text: string) => void;
  onSubmit: () => void;
}) => (
  <form
    className={styles.form}
    onSubmit={(e) => {
      e.preventDefault();
      onSubmit();
    }}
  >
    {/* field-sizing に対応しないブラウザでは rows の高さのまま */}
    <textarea
      ref={inputRef}
      aria-label="探している記事の情報"
      className={styles.input}
      disabled={disabled}
      maxLength={QUESTION_MAX}
      placeholder={placeholder}
      rows={1}
      value={text}
      onChange={(e) => {
        onTextChange(e.target.value);
      }}
      onKeyDown={(e) => {
        // 変換を確定する Enter で送らない
        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.currentTarget.form?.requestSubmit();
        }
      }}
    />
    {button.kind === "stop" ? (
      // key がないと送るボタンの Button が使い回され、マウスで押しても onPress が呼ばれない
      <Button
        key="stop"
        aria-label="止める"
        className={styles.send}
        isDisabled={button.disabled}
        onPress={() => {
          button.onStop();
        }}
      >
        <LineIcon d={stopIcon} size={16} />
      </Button>
    ) : (
      <Button
        key="send"
        aria-label="送る"
        className={styles.send}
        isDisabled={button.disabled}
        type="submit"
      >
        <LineIcon d={sendIcon} size={16} />
      </Button>
    )}
  </form>
);
