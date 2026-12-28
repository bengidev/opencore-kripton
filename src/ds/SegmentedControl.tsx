import React from "react";
import { Icon } from "./Icon";
import { cx } from "./helpers";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: Array<SegmentedOption<T>>;
  size?: "sm" | "md";
  fullWidth?: boolean;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = "md",
  fullWidth = false,
  ariaLabel,
  disabled = false,
  className,
}: SegmentedControlProps<T>): React.JSX.Element {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cx(
        "zr-segmented",
        size === "sm" && "zr-segmented--sm",
        fullWidth && "zr-segmented--full",
        className,
      )}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        const isDisabled = disabled || option.disabled;
        return (
          <button
            key={option.value}
            type="button"
            disabled={isDisabled}
            aria-pressed={isActive}
            data-active={isActive ? "true" : "false"}
            className="zr-segmented__item"
            onClick={() => {
              if (!isDisabled && option.value !== value) {
                onChange(option.value);
              }
            }}
          >
            {option.icon ? <Icon name={option.icon} size={size === "sm" ? 13 : 14} /> : null}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
