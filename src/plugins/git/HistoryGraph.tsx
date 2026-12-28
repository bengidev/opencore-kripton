import React, { useMemo, useState } from "react";
import type { GitCommit } from "../../bridge/types";
import { Badge, Icon, ScrollArea } from "../../ds";
import { buildHistoryGraphRows } from "./gitUtils";

export interface HistoryGraphProps {
  commits: GitCommit[];
  selectedHash?: string | null;
  onSelectCommit?: (hash: string) => void;
}

const LANE_STEP = 14;
const ROW_HEIGHT = 36;
const GRAPH_PAD_X = 10;

export function HistoryGraph({
  commits,
  selectedHash: controlledHash,
  onSelectCommit,
}: HistoryGraphProps): React.JSX.Element {
  const [internalHash, setInternalHash] = useState<string | null>(null);
  const activeHash = controlledHash !== undefined ? controlledHash : internalHash;

  const rows = useMemo(() => buildHistoryGraphRows(commits), [commits]);

  const maxLane = useMemo(
    () => rows.reduce((acc, row) => Math.max(acc, row.maxLane), 0),
    [rows],
  );

  if (rows.length === 0) {
    return (
      <div className="zr-git-history__empty" data-empty="true">
        <div className="zr-git-history__empty-icon">
          <Icon name="git-commit" size={18} />
        </div>
        <h3 className="zr-git-history__empty-title">No commits yet</h3>
        <p className="zr-git-history__empty-desc">
          Stage files and create your first commit to start the repository timeline.
        </p>
      </div>
    );
  }

  const graphWidth = GRAPH_PAD_X * 2 + (maxLane + 1) * LANE_STEP;
  const centerY = ROW_HEIGHT / 2;

  return (
    <ScrollArea className="zr-git-history">
      <ul className="zr-git-history__list" role="list" aria-label="Commit history">
        {rows.map((row, idx) => {
          const { commit, lane, parentLanes, continuingLanes } = row;
          const isSelected = commit.hash === activeHash;
          const hasPrev = idx > 0;
          const nodeX = GRAPH_PAD_X + lane * LANE_STEP + LANE_STEP / 2;
          const filesCount = commit.filesChanged?.length ?? 0;

          return (
            <li key={commit.hash} className="zr-git-history__item">
              <button
                type="button"
                className="zr-git-history__row"
                data-selected={isSelected ? "true" : undefined}
                onClick={() => {
                  const next = isSelected ? null : commit.hash;
                  setInternalHash(next);
                  if (next) onSelectCommit?.(next);
                }}
              >
                <svg
                  className="zr-git-history__graph"
                  width={graphWidth}
                  height={ROW_HEIGHT}
                  viewBox={`0 0 ${graphWidth} ${ROW_HEIGHT}`}
                  aria-hidden="true"
                >
                  {continuingLanes.map((cLane) => {
                    const cx = GRAPH_PAD_X + cLane * LANE_STEP + LANE_STEP / 2;
                    return (
                      <line
                        key={`cont-${cLane}`}
                        x1={cx}
                        y1={0}
                        x2={cx}
                        y2={ROW_HEIGHT}
                        className="zr-git-history__rail"
                      />
                    );
                  })}

                  {hasPrev ? (
                    <line
                      x1={nodeX}
                      y1={0}
                      x2={nodeX}
                      y2={centerY}
                      className="zr-git-history__rail"
                    />
                  ) : null}

                  {parentLanes.map((pLane, pIdx) => {
                    const px = GRAPH_PAD_X + pLane * LANE_STEP + LANE_STEP / 2;
                    if (pLane === lane) {
                      return (
                        <line
                          key={`p-${pIdx}`}
                          x1={nodeX}
                          y1={centerY}
                          x2={px}
                          y2={ROW_HEIGHT}
                          className="zr-git-history__rail"
                        />
                      );
                    }
                    return (
                      <path
                        key={`p-${pIdx}`}
                        d={`M ${nodeX} ${centerY} C ${nodeX} ${ROW_HEIGHT}, ${px} ${centerY}, ${px} ${ROW_HEIGHT}`}
                        className="zr-git-history__rail zr-git-history__rail--branch"
                      />
                    );
                  })}

                  <circle
                    cx={nodeX}
                    cy={centerY}
                    r={parentLanes.length > 1 ? 4.5 : 3.5}
                    className={
                      parentLanes.length > 1
                        ? "zr-git-history__node zr-git-history__node--merge"
                        : "zr-git-history__node"
                    }
                  />
                </svg>

                <div className="zr-git-history__content">
                  <div className="zr-git-history__top">
                    <span className="zr-git-history__message" title={commit.message}>
                      {commit.message}
                    </span>
                    <span className="zr-git-history__hash">{commit.shortHash}</span>
                  </div>
                  <div className="zr-git-history__meta">
                    <span>{commit.author}</span>
                    <span>{commit.date}</span>
                    {filesCount > 0 ? (
                      <Badge tone="neutral">
                        {filesCount} {filesCount === 1 ? "file" : "files"}
                      </Badge>
                    ) : null}
                  </div>
                </div>
              </button>

              {isSelected && commit.filesChanged && commit.filesChanged.length > 0 ? (
                <div className="zr-git-history__files" aria-label="Changed files in commit">
                  {commit.filesChanged.map((filePath) => (
                    <div key={filePath} className="zr-git-history__file">
                      <Icon name="document" size={12} />
                      <span>{filePath}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </ScrollArea>
  );
}
