import React, { useEffect, useRef } from "react";
import { cx, registerEscapeHandler } from "./helpers";

export interface PopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
  offset?: number;
  role?: React.AriaRole;
  ariaLabel?: string;
  className?: string;
  contentClassName?: string;
}

export function Popover({
  open,
  onOpenChange,
  trigger,
  children,
  side = "bottom",
  align = "start",
  offset = 6,
  role = "dialog",
  ariaLabel,
  className,
  contentClassName,
}: PopoverProps): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onOpenChangeRef.current(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    const unregisterEscape = registerEscapeHandler(() => onOpenChangeRef.current(false));
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      unregisterEscape();
    };
  }, [open]);

  const offsetStyle: React.CSSProperties =
    side === "bottom" ? { marginTop: `${offset}px` } : { marginBottom: `${offset}px` };

  return (
    <div ref={containerRef} className={cx("zr-popover", className)}>
      {trigger}
      {open ? (
        <div
          role={role}
          aria-label={ariaLabel}
          data-side={side}
          data-align={align}
          style={offsetStyle}
          className={cx(
            "zr-popover__panel",
            `zr-popover__panel--${side}`,
            `zr-popover__panel--${align}`,
            contentClassName,
          )}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
