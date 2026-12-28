import React from "react";
import { useTheme } from "../theme/ThemeProvider";
import {
  cx,
  isColorIcon,
  resolveIconPath,
  type IconCategory,
  type IconKind,
  type IconTheme,
} from "./helpers";

export interface IconProps {
  name: string;
  size?: number;
  className?: string;
  color?: string;
  category?: IconCategory;
  theme?: IconTheme;
  kind?: IconKind;
  label?: string;
  mode?: "mask" | "img";
  style?: React.CSSProperties;
}

export function Icon({
  name,
  size = 16,
  className,
  color,
  category,
  theme,
  kind,
  label,
  mode,
  style,
}: IconProps): React.JSX.Element {
  const { resolvedTheme } = useTheme();
  const src = resolveIconPath(name, {
    category,
    theme: theme ?? resolvedTheme,
    kind,
  });
  const renderAsImg = mode === "img" || (mode !== "mask" && isColorIcon(src));

  if (renderAsImg) {
    return (
      <img
        src={src}
        width={size}
        height={size}
        alt={label ?? ""}
        aria-hidden={label ? undefined : true}
        draggable={false}
        data-icon={name}
        data-icon-src={src}
        className={cx("zr-icon", "zr-icon--img", className)}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          ...style,
        }}
      />
    );
  }

  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-icon={name}
      data-icon-src={src}
      className={cx("zr-icon", "zr-icon--mask", className)}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        color,
        backgroundColor: color ?? "currentColor",
        WebkitMaskImage: `url("${src}")`,
        maskImage: `url("${src}")`,
        ...style,
      }}
    />
  );
}
