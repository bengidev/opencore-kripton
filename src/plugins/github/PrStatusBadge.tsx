import React from "react";
import { Icon } from "../../ds";
import { cx } from "../../ds/helpers";
import {
  getPrStateIcon,
  getPrStateLabel,
  getPrTokenVar,
  type PrState,
} from "./githubUtils";

export type { PrState };

export interface PrStatusBadgeProps {
  state: PrState;
  number?: number;
  className?: string;
}

export function PrStatusBadge({
  state,
  number,
  className,
}: PrStatusBadgeProps): React.JSX.Element {
  const tokenVar = getPrTokenVar(state);
  const stateLabel = getPrStateLabel(state);
  const label = number !== undefined ? `PR #${number} (${stateLabel})` : `PR (${stateLabel})`;
  const text = number !== undefined ? `#${number}` : stateLabel;

  return (
    <span
      className={cx("zr-pr-badge", `zr-pr-badge--${state}`, className)}
      data-pr-state={state}
      data-pr-token={tokenVar}
      aria-label={label}
      title={label}
      style={{ color: `var(${tokenVar})` }}
    >
      <Icon name={getPrStateIcon(state)} size={12} />
      <span className="zr-pr-badge__text">{text}</span>
    </span>
  );
}
