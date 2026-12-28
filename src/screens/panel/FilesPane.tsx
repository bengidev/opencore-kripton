import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import type { GitStatusEntry, VirtualFileNode } from "../../bridge/types";
import { inferLanguageFromPath, validateVirtualPath } from "../../bridge/workspaceStore";
import {
  Badge,
  Button,
  ContextMenu,
  Icon,
  IconButton,
  Input,
  Modal,
  ScrollArea,
  SegmentedControl,
  Textarea,
  type ContextMenuItem,
} from "../../ds";
import { tokenizeLine } from "./syntaxHighlight";

export interface FilesPaneProps {
  onOpenDiff?: (path: string) => void;
  initialSelectedPath?: string | null;
  defaultMode?: "read" | "edit";
}

interface TreeEntry {
  path: string;
  name: string;
  kind: "folder" | "file";
  language?: string;
  depth: number;
  children?: TreeEntry[];
}

interface GitSharedSlice {
  entries?: GitStatusEntry[];
}

const EMPTY_EVENTS: ReadonlyArray<Record<string, unknown>> = [];
const EMPTY_GIT: GitSharedSlice = { entries: [] };

const FOLDER_ICON_MAP: Record<string, string> = {
  app: "folder-app",
  assets: "folder-assets",
  config: "folder-config",
  core: "folder-core",
  helpers: "folder-helpers",
  hooks: "folder-hooks",
  i18n: "folder-i18n",
  layout: "folder-layout",
  models: "folder-models",
  modules: "folder-modules",
  services: "folder-services",
  shared: "folder-shared",
  "src-tauri": "folder-tauri",
  tauri: "folder-tauri",
  utils: "folder-utils",
};

export function resolveFileIconName(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower === "package.json") return "npm";
  if (lower.startsWith("tsconfig") && lower.endsWith(".json")) return "tsconfig";
  if (lower.startsWith("vite.config.")) return "vite";
  if (lower.startsWith("vitest.config.")) return "vitest";
  if (lower.startsWith(".git")) return "git";
  if (lower.endsWith(".test.ts") || lower.endsWith(".spec.ts")) return "ts-test";
  if (lower.endsWith(".d.ts")) return "ts-types";
  if (lower.endsWith(".tsx")) return "react-ts";
  if (lower.endsWith(".ts") || lower.endsWith(".mts") || lower.endsWith(".cts")) return "ts";
  if (lower.endsWith(".test.js") || lower.endsWith(".spec.js")) return "js-test";
  if (lower.endsWith(".jsx")) return "react";
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "js";
  if (lower.endsWith(".json")) return "brackets-yellow";
  if (lower.endsWith(".scss") || lower.endsWith(".sass")) return "sass";
  if (lower.endsWith(".css")) return "code-purple";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "code-blue";
  if (lower.endsWith(".mdx")) return "mdx";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".rs")) return "rust";
  if (lower.endsWith(".toml")) return "gear";
  if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
  if (lower.endsWith(".svg")) return "svg";
  if (lower.endsWith(".sh") || lower.endsWith(".bash") || lower.endsWith(".zsh")) return "shell";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".txt")) return "text";
  return "document";
}

export function resolveFolderIconName(folderName: string): string {
  const lower = folderName.toLowerCase();
  return FOLDER_ICON_MAP[lower] ?? "folder";
}

function buildNestedTree(nodes: VirtualFileNode[]): TreeEntry[] {
  const folderMap = new Map<string, TreeEntry>();
  const roots: TreeEntry[] = [];

  const ensureFolder = (folderPath: string): TreeEntry => {
    const existing = folderMap.get(folderPath);
    if (existing) return existing;

    const parts = folderPath.split("/");
    const name = parts[parts.length - 1] ?? folderPath;
    const entry: TreeEntry = {
      path: folderPath,
      name,
      kind: "folder",
      depth: parts.length - 1,
      children: [],
    };
    folderMap.set(folderPath, entry);

    if (parts.length > 1) {
      const parent = ensureFolder(parts.slice(0, -1).join("/"));
      parent.children?.push(entry);
    } else {
      roots.push(entry);
    }
    return entry;
  };

  for (const node of nodes) {
    if (node.kind === "folder") {
      ensureFolder(node.path);
    }
  }

  for (const node of nodes) {
    if (node.kind !== "file") continue;
    const parts = node.path.split("/");
    const entry: TreeEntry = {
      path: node.path,
      name: node.name,
      kind: "file",
      language: node.language ?? inferLanguageFromPath(node.path),
      depth: parts.length - 1,
    };
    if (parts.length > 1) {
      const parent = ensureFolder(parts.slice(0, -1).join("/"));
      parent.children?.push(entry);
    } else {
      roots.push(entry);
    }
  }

  const sortEntries = (entries: TreeEntry[]) => {
    entries.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const entry of entries) {
      if (entry.children) sortEntries(entry.children);
    }
  };

  sortEntries(roots);
  return roots;
}

function flattenVisibleTree(
  entries: TreeEntry[],
  collapsedFolders: ReadonlySet<string>,
  forceExpand: boolean,
): TreeEntry[] {
  const out: TreeEntry[] = [];
  const visit = (list: TreeEntry[]) => {
    for (const entry of list) {
      out.push(entry);
      if (entry.kind === "folder" && entry.children) {
        if (forceExpand || !collapsedFolders.has(entry.path)) {
          visit(entry.children);
        }
      }
    }
  };
  visit(entries);
  return out;
}

function statusLetter(status: GitStatusEntry["status"]): string {
  switch (status) {
    case "added":
      return "A";
    case "untracked":
      return "U";
    case "deleted":
      return "D";
    case "renamed":
      return "R";
    case "modified":
    default:
      return "M";
  }
}

function statusTone(status: GitStatusEntry["status"]): "warning" | "success" | "danger" | "neutral" {
  if (status === "added" || status === "untracked") return "success";
  if (status === "deleted") return "danger";
  if (status === "modified" || status === "renamed") return "warning";
  return "neutral";
}

export function FilesPane({
  onOpenDiff,
  initialSelectedPath = null,
  defaultMode = "read",
}: FilesPaneProps): React.JSX.Element {
  const bridge = useBridge();
  const filesEvents = useShared<ReadonlyArray<Record<string, unknown>>>("files.events", EMPTY_EVENTS);
  const filesGit = useShared<GitSharedSlice>("files.git", EMPTY_GIT);

  const [query, setQuery] = useState("");
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(() => new Set());
  const [selectedPath, setSelectedPath] = useState<string | null>(initialSelectedPath);
  const [mode, setMode] = useState<"read" | "edit">(defaultMode);
  const [draft, setDraft] = useState("");

  // Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createPath, setCreatePath] = useState("");
  const [createContent, setCreateContent] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);

  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const [renamePath, setRenamePath] = useState("");
  const [renameError, setRenameError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const [contextMenu, setContextMenu] = useState<{
    open: boolean;
    x: number;
    y: number;
    path: string;
  }>({ open: false, x: 0, y: 0, path: "" });

  const allNodes = useMemo<VirtualFileNode[]>(() => {
    try {
      const list = bridge.callSync<VirtualFileNode[]>("files.list");
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }, [bridge, filesEvents, filesGit]);

  const fileNodes = useMemo(
    () => allNodes.filter((n) => n.kind === "file"),
    [allNodes],
  );

  const filePathSet = useMemo(
    () => new Set(fileNodes.map((n) => n.path)),
    [fileNodes],
  );

  const gitStatusMap = useMemo(() => {
    const map = new Map<string, GitStatusEntry>();
    for (const entry of filesGit.entries ?? []) {
      map.set(entry.path, entry);
    }
    return map;
  }, [filesGit]);

  const activePath = useMemo<string | null>(() => {
    if (selectedPath && filePathSet.has(selectedPath)) return selectedPath;
    if (initialSelectedPath && filePathSet.has(initialSelectedPath)) return initialSelectedPath;
    return fileNodes[0]?.path ?? null;
  }, [selectedPath, initialSelectedPath, filePathSet, fileNodes]);

  const savedFile = useMemo<{ path: string; content: string; language?: string } | null>(() => {
    if (!activePath) return null;
    try {
      const read = bridge.callSync<{ path: string; content: string; language?: string } | null>(
        "files.read",
        { path: activePath },
      );
      if (read) return read;
    } catch {
      // Fallback to list snapshot
    }
    const found = fileNodes.find((n) => n.path === activePath);
    if (!found) return null;
    return {
      path: found.path,
      content: found.content ?? "",
      language: found.language ?? inferLanguageFromPath(found.path),
    };
  }, [bridge, activePath, fileNodes, filesEvents, filesGit]);

  const savedContent = savedFile?.content ?? "";
  const activeLanguage = savedFile?.language ?? (activePath ? inferLanguageFromPath(activePath) : undefined) ?? "text";

  useEffect(() => {
    setDraft(savedContent);
  }, [activePath, savedContent]);

  const isDirty = activePath !== null && draft !== savedContent;

  const trimmedQuery = query.trim().toLowerCase();
  const filteredNodes = useMemo(() => {
    if (!trimmedQuery) return allNodes;
    const matchingFiles = fileNodes.filter((n) => n.path.toLowerCase().includes(trimmedQuery));
    const neededFolders = new Set<string>();
    for (const file of matchingFiles) {
      const parts = file.path.split("/");
      for (let i = 1; i < parts.length; i += 1) {
        neededFolders.add(parts.slice(0, i).join("/"));
      }
    }
    const folders: VirtualFileNode[] = Array.from(neededFolders)
      .sort()
      .map((p) => ({ path: p, name: p.split("/").pop() ?? p, kind: "folder" }));
    return [...folders, ...matchingFiles];
  }, [allNodes, fileNodes, trimmedQuery]);

  const visibleRows = useMemo(
    () =>
      flattenVisibleTree(
        buildNestedTree(filteredNodes),
        collapsedFolders,
        trimmedQuery.length > 0,
      ),
    [filteredNodes, collapsedFolders, trimmedQuery],
  );

  const toggleFolder = useCallback((folderPath: string) => {
    setCollapsedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  }, []);

  const handleSave = useCallback(() => {
    if (!activePath || draft === savedContent) return;
    bridge.callSync("files.write", { path: activePath, content: draft });
  }, [bridge, activePath, draft, savedContent]);

  const openCreateModal = useCallback(() => {
    setCreatePath("");
    setCreateContent("");
    setCreateError(null);
    setCreateOpen(true);
  }, []);

  const submitCreate = useCallback(
    (event?: React.FormEvent) => {
      event?.preventDefault();
      const check = validateVirtualPath(createPath);
      if (!check.ok) {
        setCreateError(check.error);
        return;
      }
      if (filePathSet.has(check.normalized)) {
        setCreateError(`File '${check.normalized}' already exists.`);
        return;
      }
      bridge.callSync("files.create", { path: check.normalized, content: createContent });
      setCreateOpen(false);
      setSelectedPath(check.normalized);
      setMode("edit");
    },
    [bridge, createPath, createContent, filePathSet],
  );

  const openRenameModal = useCallback((targetPath: string) => {
    setRenameTarget(targetPath);
    setRenamePath(targetPath);
    setRenameError(null);
  }, []);

  const submitRename = useCallback(
    (event?: React.FormEvent) => {
      event?.preventDefault();
      if (!renameTarget) return;
      const check = validateVirtualPath(renamePath);
      if (!check.ok) {
        setRenameError(check.error);
        return;
      }
      if (check.normalized !== renameTarget && filePathSet.has(check.normalized)) {
        setRenameError(`File '${check.normalized}' already exists.`);
        return;
      }
      if (check.normalized !== renameTarget) {
        bridge.callSync("files.move", { from: renameTarget, to: check.normalized });
        if (activePath === renameTarget) {
          setSelectedPath(check.normalized);
        }
      }
      setRenameTarget(null);
    },
    [bridge, renameTarget, renamePath, filePathSet, activePath],
  );

  const confirmDelete = useCallback(() => {
    if (!deleteTarget) return;
    bridge.callSync("files.delete", { path: deleteTarget });
    if (activePath === deleteTarget) {
      setSelectedPath(null);
    }
    setDeleteTarget(null);
  }, [bridge, deleteTarget, activePath]);

  const codeLines = useMemo(() => {
    if (!savedFile) return [];
    const lines = savedContent.split(/\r?\n/);
    return lines.map((text) => tokenizeLine(text, activeLanguage));
  }, [savedFile, savedContent, activeLanguage]);

  const activeGitEntry = activePath ? gitStatusMap.get(activePath) : undefined;

  const menuItems = useMemo<ContextMenuItem[]>(() => {
    const target = contextMenu.path;
    if (!target) return [];
    const items: ContextMenuItem[] = [
      {
        id: "open-read",
        label: "Open",
        icon: "eye",
        onSelect: () => {
          setSelectedPath(target);
          setMode("read");
        },
      },
      {
        id: "rename",
        label: "Rename",
        icon: "pen",
        onSelect: () => openRenameModal(target),
      },
    ];
    if (onOpenDiff) {
      items.push({
        id: "diff",
        label: "View diff",
        icon: "file-diff",
        onSelect: () => onOpenDiff(target),
      });
    }
    items.push(
      { id: "sep", type: "separator", label: "" },
      {
        id: "delete",
        label: "Delete",
        icon: "trash-bin-minimalistic",
        danger: true,
        onSelect: () => setDeleteTarget(target),
      },
    );
    return items;
  }, [contextMenu.path, onOpenDiff, openRenameModal]);

  const renderModals = () => (
    <>
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New file"
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={() => submitCreate()}>
              Create
            </Button>
          </>
        }
      >
        <form className="zr-files__modal-form" onSubmit={submitCreate}>
          <div className="zr-files__field">
            <label className="zr-files__label" htmlFor="zr-create-file-path">
              Virtual path
            </label>
            <Input
              id="zr-create-file-path"
              size="sm"
              monospace
              placeholder="src/components/Widget.tsx"
              value={createPath}
              error={Boolean(createError)}
              onChange={(event) => {
                setCreatePath(event.target.value);
                if (createError) setCreateError(null);
              }}
              autoFocus
            />
            {createError ? (
              <p className="zr-files__error" role="alert">
                {createError}
              </p>
            ) : null}
          </div>
          <div className="zr-files__field">
            <label className="zr-files__label" htmlFor="zr-create-file-content">
              Initial content (optional)
            </label>
            <Textarea
              id="zr-create-file-content"
              monospace
              rows={4}
              placeholder="// Optional starting contents"
              value={createContent}
              onChange={(event) => setCreateContent(event.target.value)}
            />
          </div>
        </form>
      </Modal>

      <Modal
        open={renameTarget !== null}
        onClose={() => setRenameTarget(null)}
        title="Rename file"
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" onClick={() => submitRename()}>
              Rename
            </Button>
          </>
        }
      >
        <form className="zr-files__modal-form" onSubmit={submitRename}>
          <div className="zr-files__field">
            <label className="zr-files__label" htmlFor="zr-rename-file-path">
              New virtual path
            </label>
            <Input
              id="zr-rename-file-path"
              size="sm"
              monospace
              value={renamePath}
              error={Boolean(renameError)}
              onChange={(event) => {
                setRenamePath(event.target.value);
                if (renameError) setRenameError(null);
              }}
              autoFocus
            />
            {renameError ? (
              <p className="zr-files__error" role="alert">
                {renameError}
              </p>
            ) : null}
          </div>
        </form>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete file"
        size="sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" size="sm" onClick={confirmDelete}>
              Delete
            </Button>
          </>
        }
      >
        <p className="zr-files__confirm-text">
          Remove <code>{deleteTarget}</code> from the local virtual workspace?
        </p>
      </Modal>
    </>
  );

  if (fileNodes.length === 0) {
    return (
      <div className="zr-files" data-empty="true">
        <div className="zr-files__empty">
          <div className="zr-files__empty-icon">
            <Icon name="folder" size={18} />
          </div>
          <h3 className="zr-files__empty-title">No files in workspace</h3>
          <p className="zr-files__empty-desc">
            Create a file to start editing, or open with <code>?demo=1</code> to preview sample files.
          </p>
          <Button variant="primary" size="sm" icon="document-add" onClick={openCreateModal}>
            New file
          </Button>
        </div>
        {renderModals()}
      </div>
    );
  }

  return (
    <div className="zr-files" data-empty="false">
      <div className="zr-files__explorer" aria-label="Files explorer">
        <div className="zr-files__toolbar">
          <Input
            size="sm"
            icon="search"
            placeholder="Filter files..."
            aria-label="Filter files"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            wrapperClassName="zr-files__search"
          />
          <div className="zr-files__toolbar-actions">
            <IconButton
              icon="document-add"
              label="New file"
              size="sm"
              onClick={openCreateModal}
            />
            <IconButton
              icon="pen"
              label="Rename file"
              size="sm"
              disabled={!activePath}
              onClick={() => {
                if (activePath) openRenameModal(activePath);
              }}
            />
            <IconButton
              icon="trash-bin-minimalistic"
              label="Delete file"
              size="sm"
              disabled={!activePath}
              onClick={() => {
                if (activePath) setDeleteTarget(activePath);
              }}
            />
          </div>
        </div>

        <ScrollArea className="zr-files__tree">
          {visibleRows.length === 0 ? (
            <div className="zr-files__no-match">No matching files</div>
          ) : (
            <ul className="zr-files__tree-list" role="tree" aria-label="Workspace files">
              {visibleRows.map((entry) => {
                const indentPx = 8 + entry.depth * 14;
                if (entry.kind === "folder") {
                  const isExpanded = trimmedQuery.length > 0 || !collapsedFolders.has(entry.path);
                  return (
                    <li
                      key={entry.path}
                      role="treeitem"
                      aria-level={entry.depth + 1}
                      aria-expanded={isExpanded}
                    >
                      <button
                        type="button"
                        className="zr-files__row"
                        style={{ paddingLeft: `${indentPx}px` }}
                        onClick={() => toggleFolder(entry.path)}
                      >
                        <span className="zr-files__chevron" aria-hidden="true">
                          <Icon
                            name={isExpanded ? "alt-arrow-down" : "alt-arrow-right"}
                            size={12}
                          />
                        </span>
                        <Icon
                          name={resolveFolderIconName(entry.name)}
                          category="files"
                          kind="folder"
                          size={14}
                        />
                        <span className="zr-files__row-name">{entry.name}</span>
                      </button>
                    </li>
                  );
                }

                const selected = entry.path === activePath;
                const gitEntry = gitStatusMap.get(entry.path);
                return (
                  <li
                    key={entry.path}
                    role="treeitem"
                    aria-level={entry.depth + 1}
                    aria-selected={selected}
                  >
                    <button
                      type="button"
                      className="zr-files__row"
                      data-selected={selected ? "true" : undefined}
                      data-path={entry.path}
                      style={{ paddingLeft: `${indentPx + 14}px` }}
                      onClick={() => setSelectedPath(entry.path)}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        setSelectedPath(entry.path);
                        setContextMenu({
                          open: true,
                          x: event.clientX,
                          y: event.clientY,
                          path: entry.path,
                        });
                      }}
                    >
                      <Icon
                        name={resolveFileIconName(entry.name)}
                        category="files"
                        kind="file"
                        size={14}
                      />
                      <span className="zr-files__row-name">{entry.name}</span>
                      {gitEntry ? (
                        <span
                          className={`zr-files__git-mark zr-files__git-mark--${gitEntry.status}`}
                          aria-label={gitEntry.status}
                        >
                          {statusLetter(gitEntry.status)}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </ScrollArea>
      </div>

      <div className="zr-files__viewer">
        {activePath && savedFile ? (
          <>
            <div className="zr-files__viewer-header">
              <div className="zr-files__viewer-title">
                <Icon
                  name={resolveFileIconName(activePath.split("/").pop() ?? activePath)}
                  category="files"
                  kind="file"
                  size={14}
                />
                <span className="zr-files__viewer-path" title={activePath}>
                  {activePath}
                </span>
                {isDirty ? (
                  <span className="zr-files__dirty-dot" aria-label="Unsaved changes" />
                ) : null}
                {activeGitEntry ? (
                  <Badge tone={statusTone(activeGitEntry.status)}>
                    {activeGitEntry.status}
                  </Badge>
                ) : null}
              </div>

              <div className="zr-files__viewer-controls">
                {onOpenDiff ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="file-diff"
                    onClick={() => onOpenDiff(activePath)}
                  >
                    Diff
                  </Button>
                ) : null}
                <SegmentedControl<"read" | "edit">
                  size="sm"
                  ariaLabel="File view mode"
                  value={mode}
                  onChange={setMode}
                  options={[
                    { value: "read", label: "Read", icon: "eye" },
                    { value: "edit", label: "Edit", icon: "pen" },
                  ]}
                />
              </div>
            </div>

            {mode === "read" ? (
              <ScrollArea orientation="both" className="zr-files__code-scroll">
                <div
                  className="zr-files__code"
                  role="region"
                  aria-label={activePath}
                  data-language={activeLanguage}
                >
                  {codeLines.map((spans, lineIndex) => (
                    <div key={lineIndex} className="zr-files__code-line">
                      <span className="zr-files__line-num" aria-hidden="true">
                        {lineIndex + 1}
                      </span>
                      <span className="zr-files__line-text">
                        {spans.length === 0
                          ? " "
                          : spans.map((span, spanIndex) => (
                              <span key={spanIndex} className={`zr-tok zr-tok--${span.kind}`}>
                                {span.value}
                              </span>
                            ))}
                      </span>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            ) : (
              <div className="zr-files__editor">
                <Textarea
                  monospace
                  resize="none"
                  aria-label={`Edit ${activePath}`}
                  className="zr-files__textarea"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
                      event.preventDefault();
                      handleSave();
                    }
                  }}
                />
                <div className="zr-files__editor-bar">
                  <span className="zr-files__editor-status">
                    {isDirty ? "Unsaved changes" : "Saved to local workspace"}
                  </span>
                  <div className="zr-files__editor-actions">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!isDirty}
                      onClick={() => setDraft(savedContent)}
                    >
                      Revert
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!isDirty}
                      onClick={handleSave}
                    >
                      Save
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </>
        ) : null}
      </div>

      <ContextMenu
        open={contextMenu.open}
        x={contextMenu.x}
        y={contextMenu.y}
        items={menuItems}
        ariaLabel="File actions"
        onClose={() => setContextMenu((prev) => ({ ...prev, open: false }))}
      />

      {renderModals()}
    </div>
  );
}
