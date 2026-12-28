import React, { useId } from "react";
import { cx } from "./helpers";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  name?: string;
  ariaLabel?: string;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
  name,
  ariaLabel,
  className,
}: SwitchProps): React.JSX.Element {
  const generatedId = useId();
  const controlId = id ?? generatedId;

  return (
    <div className={cx("zr-switch-row", disabled && "zr-switch-row--disabled", className)}>
      <button
        id={controlId}
        name={name}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label ? undefined : ariaLabel}
        disabled={disabled}
        className="zr-switch"
        onClick={() => {
          if (!disabled) {
            onChange(!checked);
          }
        }}
      >
        <span className="zr-switch__knob" aria-hidden="true" />
      </button>
      {label || description ? (
        <label htmlFor={controlId} className="zr-switch__text">
          {label ? <span className="zr-switch__label">{label}</span> : null}
          {description ? <span className="zr-switch__desc">{description}</span> : null}
        </label>
      ) : null}
    </div>
  );
}
