import { FIT_POLICY_CONSTANTS } from "../theme/generated/tokens.ts";

export interface PanelState {
  open: boolean;
  at: number;
  width?: number;
}

export interface LayoutFitInput {
  viewport: number;
  sidebar: PanelState;
  right: PanelState;
  files: PanelState;
  expanded: boolean;
  sidebarWidth: number;
  filesMin?: number;
}

export interface LayoutFitResult {
  sidebar: boolean;
  right: boolean;
  files: boolean;
  sidebarLimit: number;
  narrowTakeover: boolean;
  minimumWidth: number;
}

type ColumnName = "sidebar" | "right" | "files";

interface OpenColumn {
  name: ColumnName;
  priority: number;
  at: number;
}

export function computeLayoutFit(input: LayoutFitInput): LayoutFitResult {
  const {
    sidebar,
    right,
    files,
    expanded,
    sidebarWidth,
    filesMin = FIT_POLICY_CONSTANTS.filesMin,
  } = input;

  const chatMin = FIT_POLICY_CONSTANTS.chatPanelMin;
  const sidebarMin = FIT_POLICY_CONSTANTS.sidebarMin;
  const rightMin = FIT_POLICY_CONSTANTS.rightPaneMin;
  const filesFloor = Math.max(0, filesMin);
  const clampedViewport = Math.max(input.viewport, 0);

  let sidebarOpen = sidebar.open;
  let rightOpen = right.open;
  let filesOpen = files.open;

  const narrowTakeover = expanded && rightOpen && clampedViewport < chatMin + rightMin;
  if (narrowTakeover) {
    sidebarOpen = false;
    filesOpen = false;
  }

  const getChatFloor = (): number => (rightOpen && narrowTakeover ? 0 : chatMin);

  const getMinimum = (): number =>
    getChatFloor() +
    (sidebarOpen ? sidebarMin : 0) +
    (rightOpen ? rightMin : 0) +
    (filesOpen ? filesFloor : 0);

  while (true) {
    const minimumWidth = getMinimum();
    if (minimumWidth <= clampedViewport) {
      const chatFloor = getChatFloor();
      const availableForSidebar =
        clampedViewport -
        chatFloor -
        (rightOpen ? rightMin : 0) -
        (filesOpen ? filesFloor : 0);
      const sidebarLimit = sidebarOpen
        ? Math.max(0, Math.min(availableForSidebar, Math.max(0, sidebarWidth)))
        : 0;

      return {
        sidebar: sidebarOpen,
        right: rightOpen,
        files: filesOpen,
        sidebarLimit,
        narrowTakeover,
        minimumWidth,
      };
    }

    const openColumns: OpenColumn[] = [];
    if (sidebarOpen) {
      openColumns.push({ name: "sidebar", priority: 0, at: sidebar.at });
    }
    if (filesOpen) {
      openColumns.push({ name: "files", priority: 0, at: files.at });
    }
    if (rightOpen) {
      openColumns.push({ name: "right", priority: expanded ? 1 : 0, at: right.at });
    }

    if (openColumns.length === 0) {
      return {
        sidebar: false,
        right: false,
        files: false,
        sidebarLimit: 0,
        narrowTakeover,
        minimumWidth,
      };
    }

    openColumns.sort((a, b) => a.priority - b.priority || a.at - b.at);
    const victim = openColumns[0].name;
    if (victim === "sidebar") sidebarOpen = false;
    else if (victim === "files") filesOpen = false;
    else rightOpen = false;
  }
}

export function computeContentSplit(
  available: number,
  pageFloor: number = FIT_POLICY_CONSTANTS.chatPanelMin,
): number {
  const rightMin = FIT_POLICY_CONSTANTS.rightPaneMin;
  return Math.min(Math.max(available / 2, rightMin), Math.max(available - pageFloor, rightMin));
}

export function computePanelRoom(
  viewport: number,
  sidebar: number,
  tree: number,
  pageFloor: number = FIT_POLICY_CONSTANTS.chatPanelMin,
): number {
  const rightMin = FIT_POLICY_CONSTANTS.rightPaneMin;
  return Math.max(0, viewport - sidebar - tree - pageFloor, rightMin - tree);
}
