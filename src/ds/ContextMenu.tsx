import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { cx, registerEscapeHandler } from "./helpers";

export interface ContextMenuItem {
  id: string;
  label: string;
  icon?: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  type?: "item" | "separator" | "heading";
  onSelect?: () => void;
}

export interface ContextMenuProps {
  open: boolean;
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  ariaLabel?: string;
  className?: string;
}

const VIEWPORT_MARGIN = 8;

export function ContextMenu({
  open,
  x,
  y,
  items,
  onClose,
  ariaLabel = "Context menu",
  className,
}: ContextMenuProps): React.JSX.Element | null {
  const menuRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [coords, setCoords] = useState<{ left: number; top: number; origin: string }>({
    left: x,
    top: y,
    origin: "top left",
  });

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const node = menuRef.current;
    if (!node) {
      setCoords({ left: x, top: y, origin: "top left" });
      return;
    }
    const rect = node.getBoundingClientRect();
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - rect.width - VIEWPORT_MARGIN);
    const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - rect.height - VIEWPORT_MARGIN);
    const clampedLeft = Math.max(VIEWPORT_MARGIN, Math.min(x, maxLeft));
    const clampedTop = Math.max(VIEWPORT_MARGIN, Math.min(y, maxTop));
    const originX = clampedLeft < x ? "right" : "left";
    const originY = clampedTop < y ? "bottom" : "top";
    setCoords({ left: clampedLeft, top: clampedTop, origin: `${originY} ${originX}` });
  }, [open, x, y, items.length]);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onCloseRef.current();
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (!menuRef.current) return;
      const buttons = Array.from(
        menuRef.current.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)'),
      );
      if (buttons.length === 0) return;

      const currentIdx = buttons.indexOf(document.activeElement as HTMLButtonElement);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        buttons[(currentIdx + 1) % buttons.length]?.focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        const prevIdx = currentIdx <= 0 ? buttons.length - 1 : currentIdx - 1;
        buttons[prevIdx]?.focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        buttons[0]?.focus();
      } else if (event.key === "End") {
        event.preventDefault();
        buttons[buttons.length - 1]?.focus();
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    const unregisterEscape = registerEscapeHandler(() => onCloseRef.current());
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
      unregisterEscape();
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const menuNode = (
    <div
      ref={menuRef}
      role="menu"
      aria-label={ariaLabel}
      className={cx("zr-menu", className)}
      style={{
        left: `${coords.left}px`,
        top: `${coords.top}px`,
        transformOrigin: coords.origin,
      }}
    >
      {items.map((item) => {
        if (item.type === "separator") {
          return <div key={item.id} role="separator" className="zr-menu__separator" />;
        }
        if (item.type === "heading") {
          return (
            <div key={item.id} role="presentation" className="zr-menu__heading">
              {item.label}
            </div>
          );
        }
        return (
          <button
            key={item.id}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            data-danger={item.danger ? "true" : undefined}
            className="zr-menu__item"
            onClick={() => {
              if (!item.disabled) {
                item.onSelect?.();
                onClose();
              }
            }}
          >
            <span className="zr-menu__item-main">
              {item.icon ? (
                <span className="zr-menu__glyph" aria-hidden="true">
                  <Icon name={item.icon} size={15} />
                </span>
              ) : null}
              <span>{item.label}</span>
            </span>
            {item.shortcut ? <span className="zr-menu__shortcut">{item.shortcut}</span> : null}
          </button>
        );
      })}
    </div>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(menuNode, document.body);
  }
  return menuNode;
}
