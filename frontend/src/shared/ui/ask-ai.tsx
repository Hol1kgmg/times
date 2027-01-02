import { useEffect, useRef, useState } from "react";
import { FocusScope } from "react-aria";
import { Button, Dialog, DialogTrigger, Link, Popover, Toolbar } from "react-aria-components";
import { aiChatUrl, aiPrompt } from "#/shared/lib/ai-chat";
import type { AiService, AskedService } from "#/shared/lib/ai-chat";
import { copyText } from "#/shared/lib/copy-text";
import { reducedMotion } from "#/shared/lib/reduced-motion";
import { useHoverPopover } from "#/shared/lib/use-hover-popover";
import { CopyToast, useCopyToast } from "./copy-toast";
import { AiBrandIcon } from "./icons/ai-brand";
import { BotMessageSquare } from "./icons/bot-message-square";
import styles from "./ask-ai.module.css";

const services: { id: AiService; name: string }[] = [
  { id: "claude", name: "Claude" },
  { id: "chatgpt", name: "ChatGPT" },
  { id: "grok", name: "Grok" },
];

const Choices = ({
  prompt,
  copied,
  onOpen,
  onCopy,
}: {
  prompt: string;
  copied: boolean;
  onOpen: (service: AiService) => void;
  onCopy: () => void;
}) => (
  <>
    <p className={styles.heading}>AI に解説</p>
    <Toolbar aria-label="AI チャット" className={styles.services}>
      {services.map((s) => (
        <Link
          key={s.id}
          aria-label={`${s.name} で解説`}
          className={styles.service}
          href={aiChatUrl(s.id, prompt)}
          rel="noopener noreferrer"
          target="_blank"
          onAuxClick={(e) => {
            // 中クリックは usePress が拾わず、onPress では数えられない
            if (e.button === 1) {
              onOpen(s.id);
            }
          }}
          onPress={() => {
            onOpen(s.id);
          }}
        >
          <AiBrandIcon service={s.id} size={20} />
          {s.name}
        </Link>
      ))}
    </Toolbar>
    <CopyToast shown={copied}>
      <Button className={styles.copy} onPress={onCopy}>
        プロンプトをコピー
      </Button>
    </CopyToast>
  </>
);

export const AskAi = ({
  title,
  url,
  className,
  onAsk,
}: {
  title: string;
  url: string;
  className?: string;
  onAsk?: ((service: AskedService) => void) | undefined;
}) => {
  // カードは選んだ後も開いたままで、押し直しやコピー後の行き先選びを 1 回の依頼として数える
  const asked = useRef(false);
  const ask = (service: AskedService) => {
    if (!asked.current) {
      asked.current = true;
      onAsk?.(service);
    }
  };
  const toast = useCopyToast();
  const prompt = aiPrompt({ title, url });

  // RAC がフォーカスをボタンへ戻すのは閉じるアニメーションの後なので、それまでボタンを隠さない
  const [holding, setHolding] = useState(false);
  const holder = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(holder.current);
    },
    [],
  );
  const {
    isOpen,
    shape,
    close,
    onOpenChange,
    triggerProps,
    buttonProps,
    panelProps,
    cardRef,
    safeRef,
  } = useHoverPopover({
    onOpen: () => {
      asked.current = false;
    },
    onClose: (closed) => {
      if (closed === "press") {
        setHolding(true);
        clearTimeout(holder.current);
        holder.current = setTimeout(() => {
          setHolding(false);
        }, 400);
      }
    },
  });
  const copy = async () => {
    if (await copyText(prompt)) {
      toast.show();
      ask("other");
    }
  };
  const choices = (
    <Choices
      copied={toast.shown}
      prompt={prompt}
      onCopy={() => {
        void copy();
      }}
      onOpen={(service) => {
        ask(service);
        close();
      }}
    />
  );

  return (
    <span
      className={className === undefined ? styles.root : `${styles.root} ${className}`}
      data-holding={holding ? "" : undefined}
    >
      <DialogTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
        <span className={styles.trigger} {...triggerProps}>
          <Button
            aria-label={`「${title}」を AI で解説`}
            className={styles.button}
            {...buttonProps}
          >
            {({ isHovered }) => (
              <BotMessageSquare animate={isHovered && !reducedMotion()} role="none" size={16} />
            )}
          </Button>
        </span>
        <Popover
          ref={cardRef}
          className={styles.card}
          isNonModal={shape === "hover"}
          placement="bottom start"
        >
          {/* Dialog は開くとフォーカスを自分へ移すので、ホバーで開いたときは使わない */}
          {shape === "press" ? (
            <Dialog aria-label={`「${title}」を AI で解説`} className={styles.panel}>
              {/* 子のフォーカスが先に入るので、Dialog は自分へフォーカスを移さない */}
              <FocusScope autoFocus>{choices}</FocusScope>
            </Dialog>
          ) : (
            <div className={styles.panel} {...panelProps}>
              <span ref={safeRef} aria-hidden className="safe-triangle" />
              {choices}
            </div>
          )}
        </Popover>
      </DialogTrigger>
    </span>
  );
};
