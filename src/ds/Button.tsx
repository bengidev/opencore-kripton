import React from "react";
import { Icon } from "./Icon";
import { cx } from "./helpers";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: string;
  iconRight?: string;
  loading?: boolean;
  fullWidth?: boolean;
}

const ICON_SIZE: Record<ButtonSize, number> = {
  sm: 14,
  md: 15,
  lg: 16,
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = "secondary",
    size = "md",
    icon,
    iconRight,
    loading = false,
    fullWidth = false,
    disabled,
    type = "button",
    className,
    children,
    ...rest
  },
  ref,
) {
  const iconPx = ICON_SIZE[size];
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "zr-btn",
        `zr-btn--${variant}`,
        size !== "md" && `zr-btn--${size}`,
        fullWidth && "zr-btn--full",
        className,
      )}
      {...rest}
    >
      {loading ? (
        <span className="zr-btn__spinner" aria-hidden="true" />
      ) : icon ? (
        <Icon name={icon} size={iconPx} />
      ) : null}
      {children}
      {iconRight ? <Icon name={iconRight} size={iconPx} /> : null}
    </button>
  );
});
