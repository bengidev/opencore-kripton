import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  Avatar,
  Badge,
  Button,
  ContextMenu,
  Icon,
  IconButton,
  Input,
  Modal,
  Popover,
  ResizableSplit,
  ScrollArea,
  SegmentedControl,
  Select,
  Switch,
  TabPanel,
  Tabs,
  Textarea,
  Toast,
  ToastViewport,
  Tooltip,
} from "../src/ds";

describe("src/ds primitives SSR markup & contracts", () => {
  it("Icon renders mask-image for monochrome UI/registry icons and img for color file/mcp icons", () => {
    const uiHtml = renderToStaticMarkup(<Icon name="search" size={18} color="var(--accent)" />);
    expect(uiHtml).toContain("zr-icon--mask");
    expect(uiHtml).toContain("/kripton-assets/icons/ui/search.svg");
    expect(uiHtml).not.toContain("//kripton-assets");
    expect(uiHtml).not.toContain("icons//");
    expect(uiHtml).toContain("18px");

    const fileHtml = renderToStaticMarkup(
      <Icon name="angular-component" category="files" theme="dark" size={16} />,
    );
    expect(fileHtml).toContain("<img");
    expect(fileHtml).toContain("/kripton-assets/icons/files/dark/files/angular-component.svg");

    const mcpHtml = renderToStaticMarkup(<Icon name="mcp/linear" size={20} label="Linear" />);
    expect(mcpHtml).toContain("<img");
    expect(mcpHtml).toContain("/kripton-assets/icons/mcp/linear.svg");
    expect(mcpHtml).toContain('alt="Linear"');
  });

  it("Switch emits role=switch and aria-checked", () => {
    const offHtml = renderToStaticMarkup(
      <Switch checked={false} onChange={() => {}} label="Frosted glass" />,
    );
    expect(offHtml).toContain('role="switch"');
    expect(offHtml).toContain('aria-checked="false"');
    expect(offHtml).toContain("Frosted glass");

    const onHtml = renderToStaticMarkup(
      <Switch checked={true} onChange={() => {}} label="Frosted glass" disabled />,
    );
    expect(onHtml).toContain('aria-checked="true"');
    expect(onHtml).toContain("disabled");
  });

  it("SegmentedControl marks active option aria-pressed=true", () => {
    const html = renderToStaticMarkup(
      <SegmentedControl
        value="dark"
        onChange={() => {}}
        ariaLabel="Theme mode"
        options={[
          { value: "system", label: "System" },
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark", icon: "settings" },
        ]}
      />,
    );
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Theme mode"');
    expect(html).toMatch(/aria-pressed="true"[^>]*>[\s\S]*?Dark/);
    expect((html.match(/aria-pressed="false"/g) ?? []).length).toBe(2);
    expect((html.match(/aria-pressed="true"/g) ?? []).length).toBe(1);
  });

  it("Tabs emits role=tablist, role=tab, and aria-selected", () => {
    const html = renderToStaticMarkup(
      <>
        <Tabs
          value="files"
          onChange={() => {}}
          ariaLabel="Workspace panels"
          items={[
            { value: "chat", label: "Chat" },
            { value: "files", label: "Files", icon: "folder-with-files" },
            { value: "diff", label: "Diff", disabled: true },
          ]}
        />
        <TabPanel value="files" activeValue="files">
          File tree content
        </TabPanel>
        <TabPanel value="chat" activeValue="files">
          Hidden chat content
        </TabPanel>
      </>,
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('role="tab"');
    expect(html).toContain('aria-selected="true"');
    expect((html.match(/aria-selected="false"/g) ?? []).length).toBe(2);
    expect(html).toContain('role="tabpanel"');
    expect(html).toContain("File tree content");
    expect(html).not.toContain("Hidden chat content");
  });

  it("Modal renders null when open=false and role=dialog when open=true", () => {
    const closedHtml = renderToStaticMarkup(
      <Modal open={false} onClose={() => {}}>
        Secret
      </Modal>,
    );
    expect(closedHtml).toBe("");

    const openHtml = renderToStaticMarkup(
      <Modal open={true} onClose={() => {}} width={520} height={360} title="Settings">
        Dialog body
      </Modal>,
    );
    expect(openHtml).toContain('role="dialog"');
    expect(openHtml).toContain('aria-modal="true"');
    expect(openHtml).toContain("width:520px");
    expect(openHtml).toContain("height:360px");
    expect(openHtml).toContain("Settings");
    expect(openHtml).toContain("Dialog body");
  });

  it("ContextMenu renders null when closed and role=menu with items when open", () => {
    expect(
      renderToStaticMarkup(
        <ContextMenu open={false} x={10} y={20} items={[]} onClose={() => {}} />,
      ),
    ).toBe("");

    const openHtml = renderToStaticMarkup(
      <ContextMenu
        open={true}
        x={40}
        y={80}
        onClose={() => {}}
        items={[
          { id: "h", type: "heading", label: "Actions" },
          { id: "open", label: "Open", icon: "action-play", shortcut: "↵" },
          { id: "sep", type: "separator", label: "" },
          { id: "del", label: "Delete", danger: true },
        ]}
      />,
    );
    expect(openHtml).toContain('role="menu"');
    expect(openHtml).toContain('role="menuitem"');
    expect(openHtml).toContain('role="separator"');
    expect(openHtml).toContain('data-danger="true"');
    expect(openHtml).toContain("40px");
    expect(openHtml).toContain("80px");
  });

  it("ResizableSplit clamps rendered width and exposes separator ARIA bounds", () => {
    const html = renderToStaticMarkup(
      <ResizableSplit side="left" width={999} min={242} max={400} onResize={() => {}}>
        Sidebar
      </ResizableSplit>,
    );
    expect(html).toContain("width:400px");
    expect(html).toContain('role="separator"');
    expect(html).toContain('aria-valuemin="242"');
    expect(html).toContain('aria-valuemax="400"');
    expect(html).toContain('aria-valuenow="400"');
  });

  it("remaining primitives render accessible semantic markup", () => {
    expect(
      renderToStaticMarkup(
        <Button variant="primary" icon="check">
          Save
        </Button>,
      ),
    ).toContain("zr-btn--primary");

    expect(
      renderToStaticMarkup(
        <IconButton icon="settings" label="Open settings" active={true} />,
      ),
    ).toContain('aria-label="Open settings"');

    expect(
      renderToStaticMarkup(
        <Select
          value="en"
          onChange={() => {}}
          options={[
            { value: "en", label: "English" },
            { value: "zh-Hans", label: "简体中文" },
          ]}
        />,
      ),
    ).toContain('aria-haspopup="listbox"');

    expect(
      renderToStaticMarkup(
        <Popover open={true} onOpenChange={() => {}} trigger={<button>Open</button>}>
          Popover body
        </Popover>,
      ),
    ).toContain("Popover body");

    expect(
      renderToStaticMarkup(
        <ToastViewport>
          <Toast title="Saved" tone="success" description="Settings written" />
        </ToastViewport>,
      ),
    ).toContain('role="status"');

    expect(
      renderToStaticMarkup(
        <Tooltip content="Helpful tip" defaultOpen>
          <span>Hover me</span>
        </Tooltip>,
      ),
    ).toContain('role="tooltip"');

    expect(renderToStaticMarkup(<Avatar name="OpenCore Kripton" status="working" />)).toContain(
      "OK",
    );

    expect(renderToStaticMarkup(<Badge tone="accent">Beta</Badge>)).toContain("zr-badge--accent");

    expect(renderToStaticMarkup(<Input placeholder="Search..." error />)).toContain(
      'aria-invalid="true"',
    );

    expect(renderToStaticMarkup(<Textarea placeholder="Prompt..." monospace error />)).toContain(
      'aria-invalid="true"',
    );

    expect(
      renderToStaticMarkup(<ScrollArea orientation="vertical">Scrollable</ScrollArea>),
    ).toContain("zr-scroll--vertical");

    // UI polish contracts: instant modal, loading spinner, accessible active descendant
    const instantModalHtml = renderToStaticMarkup(
      <Modal open={true} instant={true} onClose={() => {}} ariaLabel="Instant modal">
        Fast
      </Modal>,
    );
    expect(instantModalHtml).toContain('data-instant="true"');

    const loadingBtnHtml = renderToStaticMarkup(
      <Button loading={true} icon="search">
        Saving
      </Button>,
    );
    expect(loadingBtnHtml).toContain("zr-btn__spinner");
    expect(loadingBtnHtml).toContain('aria-busy="true"');

    const collapsedSplitHtml = renderToStaticMarkup(
      <ResizableSplit side="left" width={272} min={242} max={400} onResize={() => {}} collapsed={true}>
        <div>Sidebar</div>
      </ResizableSplit>,
    );
    expect(collapsedSplitHtml).toContain('data-collapsed="true"');
    expect(collapsedSplitHtml).toContain("width:0px");
    expect(collapsedSplitHtml).toContain('aria-hidden="true"');
    expect(collapsedSplitHtml).toContain('tabindex="-1"');
  });
});
