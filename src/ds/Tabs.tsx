import React, { useRef } from "react";
import { Icon } from "./Icon";
import { cx } from "./helpers";

export interface TabItem<T extends string> {
  value: T;
  label: string;
  icon?: string;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  items: Array<TabItem<T>>;
  variant?: "pill" | "underline";
  ariaLabel?: string;
  className?: string;
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  variant = "pill",
  ariaLabel,
  className,
}: TabsProps<T>): React.JSX.Element {
  const tabRefs = useRef<Map<T, HTMLButtonElement>>(new Map());

  const moveFocus = (currentValue: T, delta: 1 | -1 | "first" | "last") => {
    const enabled = items.filter((item) => !item.disabled);
    if (enabled.length === 0) return;

    let target: TabItem<T> | undefined;
    if (delta === "first") {
      target = enabled[0];
    } else if (delta === "last") {
      target = enabled[enabled.length - 1];
    } else {
      const idx = enabled.findIndex((item) => item.value === currentValue);
      const nextIdx = (idx + delta + enabled.length) % enabled.length;
      target = enabled[nextIdx];
    }
    if (target) {
      onChange(target.value);
      tabRefs.current.get(target.value)?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cx("zr-tabs", `zr-tabs--${variant}`, className)}
    >
      {items.map((item) => {
        const isSelected = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              if (el) {
                tabRefs.current.set(item.value, el);
              } else {
                tabRefs.current.delete(item.value);
              }
            }}
            type="button"
            role="tab"
            aria-selected={isSelected}
            tabIndex={isSelected ? 0 : -1}
            disabled={item.disabled}
            className="zr-tab"
            onClick={() => {
              if (!item.disabled && item.value !== value) {
                onChange(item.value);
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight") {
                event.preventDefault();
                moveFocus(item.value, 1);
              } else if (event.key === "ArrowLeft") {
                event.preventDefault();
                moveFocus(item.value, -1);
              } else if (event.key === "Home") {
                event.preventDefault();
                moveFocus(item.value, "first");
              } else if (event.key === "End") {
                event.preventDefault();
                moveFocus(item.value, "last");
              }
            }}
          >
            {item.icon ? <Icon name={item.icon} size={14} /> : null}
            <span>{item.label}</span>
            {item.badge}
          </button>
        );
      })}
    </div>
  );
}

export interface TabPanelProps {
  value: string;
  activeValue: string;
  children: React.ReactNode;
  className?: string;
}

export function TabPanel({
  value,
  activeValue,
  children,
  className,
}: TabPanelProps): React.JSX.Element | null {
  if (value !== activeValue) {
    return null;
  }
  return (
    <div role="tabpanel" tabIndex={0} className={cx("zr-tab-panel", className)}>
      {children}
    </div>
  );
}
