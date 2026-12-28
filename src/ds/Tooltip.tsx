import React, { useEffect, useId, useRef, useState } from "react";
import { cx, registerEscapeHandler } from "./helpers";

export type TooltipSide = "top" | "bottom" | "left" | "right";

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: TooltipSide;
  delayMs?: number;
  disabled?: boolean;
  defaultOpen?: boolean;
  className?: string;
}

const TOOLTIP_WARMUP_MS = 400;
let lastTooltipClosedAt = 0;

export function Tooltip({
  content,
  children,
  side = "top",
  delayMs = 350,
  disabled = false,
  defaultOpen = false,
  className,
}: TooltipProps): React.JSX.Element {
  const [open, setOpen] = useState(defaultOpen);
  const [instant, setInstant] = useState(false);
  const timerRef = useRef<number | null>(null);
  const tooltipId = useId();

  const clearTimer = () => {
    if (timerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  useEffect(() => {
    if (!open || disabled) return;
    return registerEscapeHandler(() => {
      lastTooltipClosedAt = Date.now();
      setOpen(false);
    });
  }, [open, disabled]);

  const show = () => {
    if (disabled) return;
    clearTimer();
    const isWarm = Date.now() - lastTooltipClosedAt < TOOLTIP_WARMUP_MS;
    if (delayMs <= 0 || isWarm) {
      setInstant(isWarm);
      setOpen(true);
      return;
    }
    setInstant(false);
    if (typeof window !== "undefined") {
      timerRef.current = window.setTimeout(() => setOpen(true), delayMs);
    }
  };

  const hide = () => {
    clearTimer();
    if (open) {
      lastTooltipClosedAt = Date.now();
    }
    setOpen(false);
  };

  return (
    <span
      className={cx("zr-tooltip-wrap", className)}
      aria-describedby={open && !disabled ? tooltipId : undefined}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
    >
      {children}
      {open && !disabled ? (
        <span
          id={tooltipId}
          role="tooltip"
          data-instant={instant ? "true" : undefined}
          className={cx("zr-tooltip", `zr-tooltip--${side}`)}
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
