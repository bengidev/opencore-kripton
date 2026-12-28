import React from "react";
import { cx } from "./helpers";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
  monospace?: boolean;
  resize?: "none" | "vertical" | "both";
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { error = false, monospace = false, resize = "vertical", className, style, ...rest },
  ref,
) {
  return (
    <textarea
      ref={ref}
      aria-invalid={error || undefined}
      className={cx(
        "zr-textarea",
        error && "zr-textarea--error",
        monospace && "zr-textarea--mono",
        className,
      )}
      style={{ resize, ...style }}
      {...rest}
    />
  );
});
