import React, { useMemo } from "react";
import type { DiffHunk, DiffLine } from "../../bridge/types";
import { buildDiffHunks, inferLanguageFromPath } from "../../bridge/workspaceStore";
import { Icon, ScrollArea, SegmentedControl } from "../../ds";
import { resolveFileIconName } from "../../screens/panel/FilesPane";
import { tokenizeLine } from "../../screens/panel/syntaxHighlight";
import { buildSplitDiffRows, countDiffStats } from "./gitUtils";

export interface DiffViewerProps {
  path: string;
  lines: DiffLine[];
  mode: "inline" | "split";
  onModeChange: (m: "inline" | "split") => void;
}

function renderTokenizedText(text: string, language: string): React.ReactNode {
  if (!text) return " ";
  const tokens = tokenizeLine(text, language);
  if (tokens.length === 0) return " ";
  return tokens.map((span, idx) => (
    <span key={idx} className={`zr-tok zr-tok--${span.kind}`}>
      {span.value}
    </span>
  ));
}

export function DiffViewer({
  path,
  lines,
  mode,
  onModeChange,
}: DiffViewerProps): React.JSX.Element {
  const safeLines = Array.isArray(lines) ? lines : [];
  const language = useMemo(
    () => (path ? inferLanguageFromPath(path) : undefined) ?? "text",
    [path],
  );
  const stats = useMemo(() => countDiffStats(safeLines), [safeLines]);

  const hunks = useMemo<DiffHunk[]>(() => {
    if (safeLines.length === 0) return [];
    const computed = buildDiffHunks(safeLines, 3);
    if (computed.length > 0) return computed;
    return [
      {
        oldStart: 1,
        oldCount: safeLines.length,
        newStart: 1,
        newCount: safeLines.length,
        header: `@@ -1,${safeLines.length} +1,${safeLines.length} @@`,
        lines: safeLines,
      },
    ];
  }, [safeLines]);

  const fileName = path ? path.split("/").pop() ?? path : "";

  return (
    <section
      className="zr-diff"
      aria-label={path ? `Diff for ${path}` : "Diff viewer"}
      data-diff-mode={mode}
      data-empty={safeLines.length === 0 ? "true" : "false"}
    >
      <header className="zr-diff__header">
        <div className="zr-diff__file">
          {fileName ? (
            <Icon
              name={resolveFileIconName(fileName)}
              category="files"
              kind="file"
              size={14}
            />
          ) : (
            <Icon name="file-diff" size={14} />
          )}
          <span className="zr-diff__path" title={path || undefined}>
            {path || "No file selected"}
          </span>
          {safeLines.length > 0 ? (
            <span className="zr-diff__stats" aria-label="Diff summary">
              <span className="zr-diff__stat-add kripton-syntax-inserted">+{stats.additions}</span>
              <span className="zr-diff__stat-del kripton-syntax-deleted">-{stats.deletions}</span>
            </span>
          ) : null}
        </div>

        <SegmentedControl<"inline" | "split">
          size="sm"
          ariaLabel="Diff view mode"
          value={mode}
          onChange={onModeChange}
          options={[
            { value: "inline", label: "Inline", icon: "list" },
            { value: "split", label: "Split", icon: "split-columns" },
          ]}
        />
      </header>

      {safeLines.length === 0 ? (
        <div className="zr-diff__empty">
          <div className="zr-diff__empty-icon">
            <Icon name="file-diff" size={18} />
          </div>
          <p className="zr-diff__empty-title">No changes</p>
          <p className="zr-diff__empty-desc">
            {path
              ? `${path} matches HEAD.`
              : "Select a modified or untracked file to inspect its diff."}
          </p>
        </div>
      ) : (
        <ScrollArea orientation="both" className="zr-diff__scroll">
          <div className="zr-diff__body" data-language={language}>
            {hunks.map((hunk, hunkIdx) => {
              if (mode === "split") {
                const splitRows = buildSplitDiffRows(hunk.lines ?? []);
                return (
                  <div key={`${hunk.header}-${hunkIdx}`} className="zr-diff__hunk-group">
                    <div className="zr-diff__hunk">{hunk.header}</div>
                    {splitRows.map((row, rowIdx) => {
                      const leftKind = row.left?.kind ?? "empty";
                      const rightKind = row.right?.kind ?? "empty";
                      const leftClass =
                        leftKind === "del"
                          ? "zr-diff__split-cell zr-diff__split-cell--del kripton-syntax-deleted"
                          : leftKind === "empty"
                            ? "zr-diff__split-cell zr-diff__split-cell--empty"
                            : "zr-diff__split-cell zr-diff__split-cell--context";
                      const rightClass =
                        rightKind === "add"
                          ? "zr-diff__split-cell zr-diff__split-cell--add kripton-syntax-inserted"
                          : rightKind === "empty"
                            ? "zr-diff__split-cell zr-diff__split-cell--empty"
                            : "zr-diff__split-cell zr-diff__split-cell--context";

                      return (
                        <div key={rowIdx} className="zr-diff__split-row">
                          <div className={leftClass}>
                            <span className="zr-diff__lnum" aria-hidden="true">
                              {row.left?.oldLine ?? ""}
                            </span>
                            <span
                              className={
                                leftKind === "del"
                                  ? "zr-diff__marker kripton-syntax-deleted"
                                  : "zr-diff__marker"
                              }
                            >
                              {leftKind === "del" ? "-" : " "}
                            </span>
                            <span className="zr-diff__code">
                              {row.left ? renderTokenizedText(row.left.text, language) : " "}
                            </span>
                          </div>

                          <div className={rightClass}>
                            <span className="zr-diff__lnum" aria-hidden="true">
                              {row.right?.newLine ?? ""}
                            </span>
                            <span
                              className={
                                rightKind === "add"
                                  ? "zr-diff__marker kripton-syntax-inserted"
                                  : "zr-diff__marker"
                              }
                            >
                              {rightKind === "add" ? "+" : " "}
                            </span>
                            <span className="zr-diff__code">
                              {row.right ? renderTokenizedText(row.right.text, language) : " "}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              }

              return (
                <div key={`${hunk.header}-${hunkIdx}`} className="zr-diff__hunk-group">
                  <div className="zr-diff__hunk">{hunk.header}</div>
                  {(hunk.lines ?? []).map((line, lineIdx) => {
                    const kindClass =
                      line.kind === "add"
                        ? "zr-diff__line--add kripton-syntax-inserted"
                        : line.kind === "del"
                          ? "zr-diff__line--del kripton-syntax-deleted"
                          : "zr-diff__line--context";
                    const markerClass =
                      line.kind === "add"
                        ? "zr-diff__marker kripton-syntax-inserted"
                        : line.kind === "del"
                          ? "zr-diff__marker kripton-syntax-deleted"
                          : "zr-diff__marker";
                    const marker = line.kind === "add" ? "+" : line.kind === "del" ? "-" : " ";

                    return (
                      <div key={lineIdx} className={`zr-diff__line ${kindClass}`}>
                        <span className="zr-diff__lnum" aria-hidden="true">
                          {line.oldLine ?? ""}
                        </span>
                        <span className="zr-diff__lnum" aria-hidden="true">
                          {line.newLine ?? ""}
                        </span>
                        <span className={markerClass}>{marker}</span>
                        <span className="zr-diff__code">
                          {renderTokenizedText(line.text, language)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </ScrollArea>
      )}
    </section>
  );
}
