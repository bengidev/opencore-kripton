import React from "react";
import { cx } from "./helpers";

export type ScrollOrientation = "vertical" | "horizontal" | "both";

export interface ScrollAreaProps extends React.HTMLAttributes<HTMLDivElement> {
  orientation?: ScrollOrientation;
}

export const ScrollArea = React.forwardRef<HTMLDivElement, ScrollAreaProps>(function ScrollArea(
  { orientation = "vertical", className, children, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={cx("zr-scroll", `zr-scroll--${orientation}`, className)}
      {...rest}
    >
      {children}
    </div>
  );
});
