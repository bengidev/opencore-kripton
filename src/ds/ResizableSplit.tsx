import React, { useEffect, useRef, useState } from "react";
import { clampSplitWidth, computeResizedWidth, cx } from "./helpers";

export interface ResizableSplitProps {
  side: "left" | "right";
  width: number;
  min: number;
  max: number;
  onResize: (next: number) => void;
  children: React.ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
  collapsed?: boolean;
  className?: string;
}

export function ResizableSplit({
  side,
  width,
  min,
  max,
  onResize,
  children,
  ariaLabel = "Resize panel",
  disabled = false,
  collapsed = false,
  className,
}: ResizableSplitProps): React.JSX.Element {
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const cleanupDragRef = useRef<((skipState?: boolean) => void) | null>(null);
  const clamped = clampSplitWidth(width, min, max);
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const handleDisabled = disabled || collapsed;

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.(true);
    };
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (handleDisabled) return;
    event.preventDefault();
    cleanupDragRef.current?.(true);
    const target = event.currentTarget;
    const pointerId = event.pointerId;
    try {
      target.setPointerCapture?.(pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }
    dragRef.current = { startX: event.clientX, startWidth: clamped };
    setDragging(true);

    const handleMove = (moveEvent: PointerEvent) => {
      if (!dragRef.current) return;
      const deltaX = moveEvent.clientX - dragRef.current.startX;
      onResize(computeResizedWidth(side, dragRef.current.startWidth, deltaX, lo, hi));
    };

    const cleanup = (skipState = false) => {
      dragRef.current = null;
      try {
        if (target.hasPointerCapture?.(pointerId)) {
          target.releasePointerCapture?.(pointerId);
        }
      } catch {
        // Ignore if capture was already released
      }
      if (!skipState) {
        setDragging(false);
      }
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);
      if (cleanupDragRef.current === cleanup) {
        cleanupDragRef.current = null;
      }
    };

    const handleUp = () => cleanup(false);

    cleanupDragRef.current = cleanup;
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (handleDisabled) return;
    const step = event.shiftKey ? 48 : 16;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      onResize(computeResizedWidth(side, clamped, -step, lo, hi));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      onResize(computeResizedWidth(side, clamped, step, lo, hi));
    } else if (event.key === "Home") {
      event.preventDefault();
      onResize(lo);
    } else if (event.key === "End") {
      event.preventDefault();
      onResize(hi);
    }
  };

  const splitStyle = {
    width: collapsed ? "0px" : `${clamped}px`,
    "--zr-split-w": `${clamped}px`,
  } as React.CSSProperties;

  return (
    <div
      className={cx("zr-split", `zr-split--${side}`, className)}
      style={splitStyle}
      data-collapsed={collapsed ? "true" : "false"}
      aria-hidden={collapsed || undefined}
    >
      <div
        className="zr-split__viewport"
        {...(collapsed ? { inert: true } : {})}
      >
        <div className="zr-split__content">{children}</div>
      </div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={ariaLabel}
        aria-valuemin={lo}
        aria-valuemax={hi}
        aria-valuenow={clamped}
        aria-hidden={collapsed || undefined}
        tabIndex={handleDisabled ? -1 : 0}
        data-disabled={handleDisabled ? "true" : undefined}
        data-dragging={dragging ? "true" : undefined}
        className="zr-split__handle"
        onPointerDown={handlePointerDown}
        onKeyDown={handleKeyDown}
      />
    </div>
  );
}
