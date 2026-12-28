import React, { useEffect } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { IconButton } from "./IconButton";
import { cx } from "./helpers";

export type ToastTone = "neutral" | "accent" | "info" | "success" | "warning" | "danger";

export interface ToastProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  tone?: ToastTone;
  icon?: string;
  action?: { label: string; onClick: () => void };
  onDismiss?: () => void;
  durationMs?: number;
  className?: string;
}

const DEFAULT_ICON: Partial<Record<ToastTone, string>> = {
  info: "info-circle",
  success: "check-circle",
  warning: "danger-triangle",
  danger: "danger-triangle",
};

export function Toast({
  title,
  description,
  tone = "neutral",
  icon,
  action,
  onDismiss,
  durationMs,
  className,
}: ToastProps): React.JSX.Element {
  useEffect(() => {
    if (!durationMs || durationMs <= 0 || !onDismiss) return;
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [durationMs, onDismiss]);

  const resolvedIcon = icon ?? DEFAULT_ICON[tone];

  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cx("zr-toast", `zr-toast--${tone}`, className)}
    >
      {resolvedIcon ? (
        <Icon name={resolvedIcon} size={16} className="zr-toast__icon" />
      ) : null}
      <div className="zr-toast__body">
        <div className="zr-toast__title">{title}</div>
        {description ? <div className="zr-toast__desc">{description}</div> : null}
      </div>
      {action || onDismiss ? (
        <div className="zr-toast__actions">
          {action ? (
            <Button variant="ghost" size="sm" onClick={action.onClick}>
              {action.label}
            </Button>
          ) : null}
          {onDismiss ? (
            <IconButton icon="close-thin" label="Dismiss notification" size="sm" onClick={onDismiss} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export interface ToastViewportProps {
  children: React.ReactNode;
  className?: string;
}

export function ToastViewport({ children, className }: ToastViewportProps): React.JSX.Element {
  return (
    <div
      role="region"
      aria-label="Notifications"
      aria-live="polite"
      className={cx("zr-toast-viewport", className)}
    >
      {children}
    </div>
  );
}
