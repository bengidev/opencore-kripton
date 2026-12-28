# OpenCore Kripton

Local-first AI coding workspace built with **Tauri**, **React**, **TypeScript**, and a token-driven design system.

## Features

- **Workspace Shell**: Responsive 3-column layout with overlay titlebar, resizable sidebar & right panel, command palette (`⌘K` / `Ctrl+K`), and smooth interruptible Settings toggle (`⌘,` / `Ctrl+,`).
- **Chat & Composer**: Streaming assistant responses, composer glide transitions, `@` mentions, dictation waveform UI, and lane switching.
- **Appearance & Living Textures**: Dark, light, and system themes, frosted/opaque window modes, 8 accent presets, 14 pointer-tracking parallax wallpaper scenes, and 10 animated material-matched texture effects (`Clean`, `Grain`, `Dither`, `Halftone`, `Smoke`, `Ribbed Glass`, `Silk`, `Pixel`, `Liquid Metal`, `Thread`).
- **Workspace Panel**: Collapsible file explorer with syntax highlighting, Git diff & history graph, pull request detail panel, local terminal simulator, and sandboxed browser preview.
- **Settings & Extensibility**: Searchable 26-section settings shell, local ACP provider directory, MCP servers, plugin manager with consent modal, prompt templates, and theme manager.

## Development

```bash
pnpm install
pnpm tokens        # compile design tokens from src/theme/tokens/
pnpm dev           # start Vite dev server
pnpm tauri dev     # run Tauri desktop app
```

## Verification

```bash
pnpm test          # Node unit & contract tests
pnpm test:ui       # Vitest SSR/UI component tests
pnpm tsc --noEmit  # TypeScript check
pnpm build         # Production bundle
```
