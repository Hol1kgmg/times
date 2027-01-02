import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import { useHover } from "react-aria";
import { safeTriangle } from "./safe-triangle";

// hover は覗いているだけなので、モーダルにしてフォーカスを奪わない (specs/015 research R2)
export type PopoverMode = "hover" | "press";

// 矢印は MenuTrigger だけが受ける
const OPEN_KEYS = new Set(["Enter", " ", "ArrowDown", "ArrowUp"]);

// 閉じた瞬間に三角形の下のボタンが hover になり、開き直してしまうので、ポインターが動くまで止める
const holdHover = (dismissed: RefObject<boolean>) => {
  dismissed.current = true;
  window.addEventListener(
    "pointermove",
    () => {
      dismissed.current = false;
    },
    { once: true },
  );
};

// マウスではホバー、タッチとキーボードでは押して開く
export const useHoverPopover = ({
  onOpen,
  onClose,
  canHover,
}: {
  onOpen?: () => void;
  onClose?: (shape: PopoverMode) => void;
  canHover?: () => boolean;
} = {}) => {
  const [mode, setMode] = useState<PopoverMode | null>(null);
  // 閉じるアニメーションの間も開いたときの形を保つ。途中で中身を外すとフォーカスの戻り先が消える
  const [shape, setShape] = useState<PopoverMode>("hover");
  const dismissed = useRef(false);
  const openAs = (m: PopoverMode) => {
    if (mode === null) {
      onOpen?.();
    }
    setMode(m);
    setShape(m);
  };
  const close = () => {
    holdHover(dismissed);
    setMode(null);
    onClose?.(shape);
  };
  // RAC のトリガーは自分の押下を先に処理するので、外側の capture で押されたことを先に知る
  const pressed = useRef<"mouse" | "other" | null>(null);
  const closer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const keep = () => {
    clearTimeout(closer.current);
  };
  const leave = () => {
    keep();
    closer.current = setTimeout(() => {
      setMode((m) => (m === "hover" ? null : m));
    }, 300);
  };
  useEffect(
    () => () => {
      clearTimeout(closer.current);
    },
    [],
  );

  // 非モーダルの Popover はフォーカスが中にないと Esc を受けない (WCAG 1.4.13)
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        holdHover(dismissed);
        setMode(null);
      }
    };
    if (mode === "hover") {
      window.addEventListener("keydown", onKey);
    }
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [mode]);

  const { hoverProps: panelProps } = useHover({ onHoverStart: keep, onHoverEnd: leave });

  // ボタンからカードへ斜めに動かすと、間にあるほかの行のプレビューやボタンが反応するため
  const cardRef = useRef<HTMLElement>(null);
  const safeRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // 開いた直後はカードの位置が決まっておらず、1 回だけ測るとカードの外まで覆ったまま残る
    const aim = () => {
      if (safeRef.current !== null && cardRef.current !== null && triggerRef.current !== null) {
        safeRef.current.style.clipPath = safeTriangle(
          triggerRef.current.getBoundingClientRect(),
          cardRef.current.getBoundingClientRect(),
        );
      }
    };
    if (mode === "hover") {
      window.addEventListener("pointermove", aim, { capture: true });
    }
    return () => {
      window.removeEventListener("pointermove", aim, { capture: true });
    };
  }, [mode]);

  return {
    isOpen: mode !== null,
    shape,
    close,
    onOpenChange: (open: boolean) => {
      const by = pressed.current;
      pressed.current = null;
      // 押して開いた形はホバーが外れても残るので、マウスでは押してもホバーの形で開く
      if (by === "mouse") {
        if (open) {
          openAs("hover");
        }
        return;
      }
      // ホバーで開いた後に押されたら閉じずに、押して開いた形へ切り替える
      if (open || (mode === "hover" && by !== null)) {
        openAs("press");
      } else {
        close();
      }
    },
    triggerProps: {
      ref: triggerRef,
      onKeyDownCapture: (e: KeyboardEvent) => {
        pressed.current = OPEN_KEYS.has(e.key) ? "other" : null;
      },
      onPointerDownCapture: (e: PointerEvent) => {
        pressed.current = e.pointerType === "mouse" ? "mouse" : "other";
      },
    },
    buttonProps: {
      onHoverStart: () => {
        keep();
        if (mode === null && !dismissed.current && canHover?.() !== false) {
          openAs("hover");
        }
      },
      onHoverEnd: () => {
        // 開いたままボタンを押すと onOpenChange が来ず、次に閉じる操作まで mouse が残る
        pressed.current = null;
        leave();
      },
    },
    panelProps,
    cardRef,
    safeRef,
  };
};
