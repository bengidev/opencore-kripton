import React, { useEffect, useId, useRef, useState } from "react";
import { Icon } from "./Icon";
import { cx, registerEscapeHandler } from "./helpers";

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  description?: string;
  icon?: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: Array<SelectOption<T>>;
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  size?: "sm" | "md";
  className?: string;
}

export function Select<T extends string = string>({
  value,
  onChange,
  options,
  placeholder = "Select…",
  disabled = false,
  ariaLabel,
  id,
  size = "md",
  className,
}: SelectProps<T>): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const selected = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    const unregisterEscape = registerEscapeHandler(() => setOpen(false));
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      unregisterEscape();
    };
  }, [open]);

  const moveHighlight = (delta: 1 | -1) => {
    const enabledIndices = options
      .map((opt, idx) => (opt.disabled ? -1 : idx))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) return;

    const currentPos = enabledIndices.indexOf(highlightIndex);
    const nextPos =
      currentPos === -1
        ? delta === 1
          ? 0
          : enabledIndices.length - 1
        : (currentPos + delta + enabledIndices.length) % enabledIndices.length;
    setHighlightIndex(enabledIndices[nextPos]);
  };

  const toggleOpen = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        const idx = options.findIndex((opt) => opt.value === value && !opt.disabled);
        setHighlightIndex(idx);
      }
      return next;
    });
  };

  const commit = (option: SelectOption<T>) => {
    if (option.disabled) return;
    onChange(option.value);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={cx("zr-select", className)}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && highlightIndex >= 0 ? `${listId}-opt-${highlightIndex}` : undefined}
        className={cx("zr-select__trigger", size === "sm" && "zr-select__trigger--sm")}
        onClick={toggleOpen}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            if (!open) {
              setOpen(true);
            }
            moveHighlight(1);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) {
              setOpen(true);
            }
            moveHighlight(-1);
          } else if (event.key === "Enter" && open && highlightIndex >= 0) {
            event.preventDefault();
            const target = options[highlightIndex];
            if (target) commit(target);
          }
        }}
      >
        <span className={cx("zr-select__value", !selected && "zr-select__placeholder")}>
          {selected?.icon ? <Icon name={selected.icon} size={14} /> : null}
          <span>{selected ? selected.label : placeholder}</span>
        </span>
        <Icon name="alt-arrow-down" size={14} className="zr-select__chevron" />
      </button>
      {open ? (
        <ul id={listId} role="listbox" aria-label={ariaLabel} className="zr-select__list">
          {options.map((option, idx) => {
            const isSelected = option.value === value;
            return (
              <li
                key={option.value}
                id={`${listId}-opt-${idx}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={option.disabled || undefined}
                data-highlighted={idx === highlightIndex ? "true" : undefined}
                className="zr-select__option"
                onMouseEnter={() => {
                  if (!option.disabled) setHighlightIndex(idx);
                }}
                onClick={() => commit(option)}
              >
                <span className="zr-select__option-main">
                  {option.icon ? <Icon name={option.icon} size={14} /> : null}
                  <span className="zr-select__option-text">
                    <span>{option.label}</span>
                    {option.description ? (
                      <span className="zr-select__option-desc">{option.description}</span>
                    ) : null}
                  </span>
                </span>
                {isSelected ? <Icon name="check" size={14} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
