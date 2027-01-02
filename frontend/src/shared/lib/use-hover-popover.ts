import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { useHover } from "react-aria";
import type { HoverEvent, PressEvent } from "react-aria";
import { isVirtualPointerEvent } from "react-aria/private/utils/isVirtualEvent";
import { safeTriangle } from "./safe-triangle";

// hover は覗いているだけなので、モーダルにしてフォーカスを奪わない (specs/015 research R2)
export type PopoverMode = "hover" | "press";

const PRESS_KEYS = new Set(["Enter", " "]);
const ARROW_KEYS = new Set(["ArrowDown", "ArrowUp"]);

// 閉じた瞬間に下のボタンが hover になって開くので、ポインターが動くまで止める。ほかの行のボタンのこともあるので共有する
let dismissed = false;
let pointer = { x: 0, y: 0 };
const holdHover = () => {
  dismissed = true;
  window.addEventListener(
    "pointermove",
    () => {
      dismissed = false;
    },
    { once: true },
  );
};

// マウスではホバー、タッチとキーボードでは押して開く
export const useHoverPopover = ({
  onOpen,
  onClose,
  canHover,
  opensWithArrows = false,
}: {
  onOpen?: () => void;
  onClose?: (shape: PopoverMode) => void;
  canHover?: () => boolean;
  // 矢印は MenuTrigger だけが受ける。ほかで数えると、次に閉じる操作を押されたと取り違える
  opensWithArrows?: boolean;
} = {}) => {
  const [mode, setMode] = useState<PopoverMode | null>(null);
  // 閉じるアニメーションの間も開いたときの形を保つ。途中で中身を外すとフォーカスの戻り先が消える
  const [shape, setShape] = useState<PopoverMode>("hover");
  const openAs = (m: PopoverMode) => {
    if (mode === null) {
      onOpen?.();
    }
    setMode(m);
    setShape(m);
  };
  const close = () => {
    holdHover();
    setMode(null);
    onClose?.(shape);
  };
  // RAC のトリガーは自分の押下を先に処理するので、外側の capture で押されたことを先に知る
  const pressed = useRef<"mouse" | "other" | null>(null);
  const dragging = useRef(false);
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
        holdHover();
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
    const aim = (e: globalThis.PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      if (safeRef.current !== null && cardRef.current !== null && triggerRef.current !== null) {
        safeRef.current.style.clipPath = safeTriangle(
          triggerRef.current.getBoundingClientRect(),
          cardRef.current.getBoundingClientRect(),
        );
      }
    };
    if (mode !== null) {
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
        const opens =
          (PRESS_KEYS.has(e.key) && !e.altKey) || (opensWithArrows && ARROW_KEYS.has(e.key));
        // 修飾キー付きではトリガーが開閉せず、次に閉じる操作を押されたと取り違える
        const modified = e.ctrlKey || e.metaKey || e.shiftKey;
        pressed.current = opens && !modified ? "other" : null;
      },
      onPointerDownCapture: (e: PointerEvent) => {
        // TalkBack などの操作も mouse を名乗る
        const byMouse = e.pointerType === "mouse" && !isVirtualPointerEvent(e.nativeEvent);
        pressed.current = byMouse ? "mouse" : "other";
        dragging.current = byMouse && e.button === 0;
        const release = () => {
          dragging.current = false;
          window.removeEventListener("pointerup", release);
          window.removeEventListener("pointercancel", release);
        };
        window.addEventListener("pointerup", release);
        window.addEventListener("pointercancel", release);
      },
      // タッチのスクロールでは押した扱いにならず、onOpenChange が来ない
      onPointerCancelCapture: () => {
        pressed.current = null;
      },
      // pointerenter は pointermove より先に届くので、動いて乗ったのかを位置で見分ける
      onPointerEnter: (e: PointerEvent) => {
        if (Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) >= 1) {
          dismissed = false;
        }
        pointer = { x: e.clientX, y: e.clientY };
      },
    },
    buttonProps: {
      onHoverStart: (e: HoverEvent) => {
        keep();
        // ペンは近づけただけで hover になり、続けて押しても MenuTrigger から onOpenChange が来ない
        if (e.pointerType === "mouse" && mode === null && !dismissed && canHover?.() !== false) {
          openAs("hover");
        }
      },
      onHoverEnd: () => {
        // 開いたままボタンを押すと onOpenChange が来ず、次に閉じる操作まで mouse が残る
        pressed.current = null;
        leave();
      },
      // 読み上げソフトで押したときも、開いていると MenuTrigger から onOpenChange が来ない
      onPressStart: (e: PressEvent) => {
        if (e.pointerType === "virtual" && mode === "hover") {
          pressed.current = "other";
          openAs("press");
        }
      },
    },
    // ボタンから押したまま項目へ動かして離すと、click が項目に届かない
    clickOnDragRelease: (e: PointerEvent<HTMLElement>) => {
      if (dragging.current) {
        e.currentTarget.click();
      }
    },
    panelProps,
    cardRef,
    safeRef,
  };
};
