import { act, fireEvent, render, screen } from "@testing-library/react";
import { Button, Menu, MenuItem, MenuTrigger, Popover } from "react-aria-components";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useHoverPopover } from "./use-hover-popover";

const Harness = ({ name, onSelect }: { name: string; onSelect?: () => void }) => {
  const {
    isOpen,
    shape,
    close,
    onOpenChange,
    triggerProps,
    buttonProps,
    clickOnDragRelease,
    panelProps,
    cardRef,
  } = useHoverPopover({ opensWithArrows: true });
  return (
    <MenuTrigger isOpen={isOpen} onOpenChange={onOpenChange}>
      <span {...triggerProps}>
        <Button {...buttonProps}>{name}</Button>
      </span>
      <Popover key={shape} ref={cardRef} isNonModal={shape === "hover"}>
        {shape === "press" ? (
          <Menu data-testid="press">
            <MenuItem>item</MenuItem>
          </Menu>
        ) : (
          <div data-testid="hover" role="menu" {...panelProps}>
            <button
              role="menuitem"
              type="button"
              onClick={() => {
                close();
                onSelect?.();
              }}
              onPointerUp={clickOnDragRelease}
            >
              item
            </button>
          </div>
        )}
      </Popover>
    </MenuTrigger>
  );
};

const at = (x: number, pointerType = "mouse") => ({
  pointerType,
  clientX: x,
  clientY: 0,
  button: 0,
  width: 1,
  height: 1,
});
const button = (name: string) => screen.getByRole("button", { name, hidden: true });
const menu = (name: "hover" | "press") => screen.queryByTestId(name);

const settle = () => {
  act(() => {
    vi.advanceTimersByTime(1000);
  });
};

describe(useHoverPopover, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 前のテストで閉じたことによるホバーの停止を解く
    fireEvent.pointerMove(window);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps the menu open after a pen hovers, taps and leaves", () => {
    render(<Harness name="a" />);
    fireEvent.pointerEnter(button("a"), at(10, "pen"));
    fireEvent.pointerDown(button("a"), at(10, "pen"));
    fireEvent.pointerUp(button("a"), at(10, "pen"));
    fireEvent.click(button("a"), { ...at(10, "pen"), detail: 1 });
    fireEvent.pointerLeave(button("a"), at(99, "pen"));
    settle();

    expect(menu("press")).toBeInTheDocument();
  });

  it("moves focus into the menu when a screen reader presses the hovered button", () => {
    render(<Harness name="a" />);
    fireEvent.pointerEnter(button("a"), at(10));

    expect(menu("hover")).toBeInTheDocument();

    fireEvent.click(button("a"), { detail: 0 });
    settle();

    expect(menu("press")?.contains(document.activeElement)).toBe(true);
  });

  it("closes on scroll after a shortcut that does not open the menu", () => {
    render(<Harness name="a" />);
    fireEvent.pointerEnter(button("a"), at(10));
    act(() => {
      button("a").focus();
    });
    fireEvent.keyDown(button("a"), { key: "ArrowDown", ctrlKey: true });
    fireEvent.scroll(document.body);

    expect(menu("press")).not.toBeInTheDocument();
    expect(menu("hover")).not.toBeInTheDocument();
  });

  it("opens the next button only when the pointer moved onto it after a dismissal", () => {
    render(
      <>
        <Harness name="a" />
        <Harness name="b" />
      </>,
    );
    fireEvent.pointerEnter(button("a"), at(10));
    fireEvent.pointerMove(button("a"), at(20));
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.pointerEnter(button("b"), at(20));

    expect(menu("hover")).not.toBeInTheDocument();

    fireEvent.pointerLeave(button("b"), at(20));
    fireEvent.pointerEnter(button("b"), at(30));

    expect(menu("hover")).toBeInTheDocument();
  });

  it("selects an item once, whether dragged onto from the button or clicked", () => {
    const onSelect = vi.fn<() => void>();
    render(<Harness name="a" onSelect={onSelect} />);
    fireEvent.pointerEnter(button("a"), at(10));
    fireEvent.pointerDown(button("a"), at(10));
    fireEvent.pointerUp(screen.getByRole("menuitem"), at(10));

    expect(onSelect).toHaveBeenCalledOnce();

    fireEvent.pointerLeave(button("a"), at(50));
    settle();
    fireEvent.pointerEnter(button("a"), at(30));
    const item = screen.getByRole("menuitem");
    fireEvent.pointerDown(item, at(10));
    fireEvent.pointerUp(item, at(10));
    fireEvent.click(item);

    expect(onSelect).toHaveBeenCalledTimes(2);
  });
});
