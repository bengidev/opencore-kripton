import React from "react";
import { Icon } from "./Icon";
import { cx } from "./helpers";

export type InputSize = "sm" | "md" | "lg";

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  size?: InputSize;
  error?: boolean;
  icon?: string;
  trailing?: React.ReactNode;
  monospace?: boolean;
  wrapperClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    size = "md",
    error = false,
    icon,
    trailing,
    monospace = false,
    disabled,
    className,
    wrapperClassName,
    ...rest
  },
  ref,
) {
  return (
    <div
      className={cx(
        "zr-input-wrap",
        error && "zr-input-wrap--error",
        disabled && "zr-input-wrap--disabled",
        wrapperClassName,
      )}
    >
      {icon ? <Icon name={icon} size={size === "sm" ? 13 : 15} className="zr-input-wrap__icon" /> : null}
      <input
        ref={ref}
        disabled={disabled}
        aria-invalid={error || undefined}
        className={cx(
          "zr-input",
          size !== "md" && `zr-input--${size}`,
          monospace && "zr-input--mono",
          className,
        )}
        {...rest}
      />
      {trailing ? <span className="zr-input-wrap__trailing">{trailing}</span> : null}
    </div>
  );
});
