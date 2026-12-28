import React from "react";
import { Icon } from "./Icon";
import { cx } from "./helpers";

export type BadgeTone = "neutral" | "accent" | "info" | "success" | "warning" | "danger";

export interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  variant?: "soft" | "outline";
  size?: "sm" | "md";
  icon?: string;
  dot?: boolean;
  className?: string;
}

export function Badge({
  children,
  tone = "neutral",
  variant = "soft",
  size = "md",
  icon,
  dot = false,
  className,
}: BadgeProps): React.JSX.Element {
  return (
    <span
      className={cx(
        "zr-badge",
        `zr-badge--${tone}`,
        variant === "outline" && "zr-badge--outline",
        size === "sm" && "zr-badge--sm",
        className,
      )}
    >
      {dot ? <span className="zr-badge__dot" aria-hidden="true" /> : null}
      {icon ? <Icon name={icon} size={12} /> : null}
      <span>{children}</span>
    </span>
  );
}
