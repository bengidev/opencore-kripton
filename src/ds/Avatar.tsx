import React from "react";
import { cx, getAvatarInitials } from "./helpers";

export type AvatarSize = number | "sm" | "md" | "lg";
export type AvatarStatus = "online" | "working" | "waiting" | "failed" | "offline";

export interface AvatarProps {
  name?: string;
  src?: string;
  alt?: string;
  size?: AvatarSize;
  status?: AvatarStatus;
  rounded?: "full" | "md";
  className?: string;
}

const PRESET_PX: Record<"sm" | "md" | "lg", number> = {
  sm: 24,
  md: 32,
  lg: 40,
};

export function Avatar({
  name = "",
  src,
  alt,
  size = "md",
  status,
  rounded = "full",
  className,
}: AvatarProps): React.JSX.Element {
  const px = typeof size === "number" ? size : PRESET_PX[size];
  const fontSize = Math.max(10, Math.round(px * 0.38));

  return (
    <span
      role={src ? undefined : "img"}
      aria-label={src ? undefined : alt ?? name}
      className={cx("zr-avatar", rounded === "md" && "zr-avatar--md-radius", className)}
      style={{
        width: `${px}px`,
        height: `${px}px`,
        fontSize: `${fontSize}px`,
      }}
    >
      {src ? (
        <img src={src} alt={alt ?? name} className="zr-avatar__img" draggable={false} />
      ) : (
        getAvatarInitials(name)
      )}
      {status ? (
        <span
          className={cx("zr-avatar__status", `zr-avatar__status--${status}`)}
          data-status={status}
          aria-hidden="true"
        />
      ) : null}
    </span>
  );
}
