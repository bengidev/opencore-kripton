import React from "react";
import { Icon } from "./Icon";
import { cx } from "./helpers";

export type IconButtonSize = "sm" | "md" | "lg";
export type IconButtonVariant = "ghost" | "secondary" | "destructive";

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  icon: string;
  label: string;
  size?: IconButtonSize;
  variant?: IconButtonVariant;
  active?: boolean;
  iconColor?: string;
}

const GLYPH_SIZE: Record<IconButtonSize, number> = {
  sm: 14,
  md: 16,
  lg: 16,
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      icon,
      label,
      size = "md",
      variant = "ghost",
      active,
      iconColor,
      type = "button",
      title,
      className,
      ...rest
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        aria-pressed={active !== undefined ? active : undefined}
        title={title ?? label}
        className={cx(
          "zr-icon-btn",
          `zr-icon-btn--${size}`,
          variant !== "ghost" && `zr-icon-btn--${variant}`,
          active && "zr-icon-btn--active",
          className,
        )}
        {...rest}
      >
        <Icon name={icon} size={GLYPH_SIZE[size]} color={iconColor} />
      </button>
    );
  },
);
