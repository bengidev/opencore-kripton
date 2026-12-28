import React, { useEffect, useId, useRef } from "react";
import { IconButton } from "./IconButton";
import { cx, registerEscapeHandler } from "./helpers";

export type ModalSize = "sm" | "md" | "lg" | "sheet";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  width?: number;
  height?: number;
  size?: ModalSize;
  title?: React.ReactNode;
  description?: React.ReactNode;
  footer?: React.ReactNode;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  instant?: boolean;
  ariaLabel?: string;
  className?: string;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  onClose,
  width,
  height,
  size = "md",
  title,
  description,
  footer,
  closeOnBackdrop = true,
  closeOnEscape = true,
  instant = false,
  ariaLabel,
  className,
  children,
}: ModalProps): React.JSX.Element | null {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || !closeOnEscape) return;
    return registerEscapeHandler(() => onCloseRef.current());
  }, [open, closeOnEscape]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dialog = dialogRef.current;
    if (dialog && !dialog.contains(document.activeElement)) {
      dialog.focus({ preventScroll: true });
    }

    const handleTrap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusables.length === 0) {
        event.preventDefault();
        dialogRef.current.focus({ preventScroll: true });
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || active === dialogRef.current || !dialogRef.current.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !dialogRef.current.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleTrap);
    return () => {
      document.removeEventListener("keydown", handleTrap);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const dimensionStyle: React.CSSProperties = {};
  if (width !== undefined) {
    dimensionStyle.width = `${width}px`;
  }
  if (height !== undefined) {
    dimensionStyle.height = `${height}px`;
  }

  return (
    <div
      className="zr-modal-backdrop"
      data-instant={instant ? "true" : undefined}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : ariaLabel}
        aria-describedby={description ? descId : undefined}
        data-instant={instant ? "true" : undefined}
        className={cx("zr-modal", width === undefined && `zr-modal--${size}`, className)}
        style={dimensionStyle}
      >
        {title || description ? (
          <div className="zr-modal__header">
            <div className="zr-modal__titles">
              {title ? (
                <h2 id={titleId} className="zr-modal__title">
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p id={descId} className="zr-modal__desc">
                  {description}
                </p>
              ) : null}
            </div>
            <IconButton icon="close-thin" label="Close dialog" size="sm" onClick={onClose} />
          </div>
        ) : null}
        <div className="zr-modal__body">{children}</div>
        {footer ? <div className="zr-modal__footer">{footer}</div> : null}
      </div>
    </div>
  );
}
