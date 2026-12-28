export type PreviewUrlKind = "local-demo" | "external" | "blocked";

export interface PreviewUrlClassification {
  kind: PreviewUrlKind;
  normalized: string;
}

export interface LocalDemoEntry {
  url: string;
  label: string;
  title: string;
}

export const DEFAULT_LOCAL_DEMO_URL = "local://preview/welcome";

export const LOCAL_DEMO_PAGES: readonly LocalDemoEntry[] = [
  {
    url: "local://preview/welcome",
    label: "Welcome",
    title: "Local Preview · Welcome",
  },
  {
    url: "local://preview/components",
    label: "Components",
    title: "Local Preview · Components",
  },
];

const BLOCKED_SCHEME_RE =
  /^(javascript|data|vbscript|file|blob|filesystem|chrome|chrome-extension|about|ftp):/i;

const EXPLICIT_SCHEME_RE = /^[a-z][a-z0-9+.-]*:/i;
const LOCALHOST_RE = /^(localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i;
const LOCAL_PREVIEW_RE =
  /^local:\/\/preview(?:\/([a-zA-Z0-9._~/-]*))?(?:\?([a-zA-Z0-9._~=&%-]*))?$/i;

function stripControlChars(value: string): string {
  return value.trim().replace(/[\u0000-\u001f\u007f]/g, "");
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function classifyPreviewUrl(raw: string): PreviewUrlClassification {
  if (typeof raw !== "string") {
    return { kind: "blocked", normalized: "" };
  }

  const compact = stripControlChars(raw);
  if (!compact) {
    return { kind: "blocked", normalized: "" };
  }

  const schemeProbe = compact.replace(/\s+/g, "").toLowerCase();
  if (BLOCKED_SCHEME_RE.test(schemeProbe)) {
    return { kind: "blocked", normalized: compact };
  }

  if (schemeProbe.startsWith("local://")) {
    if (compact.includes("\\") || compact.includes("..")) {
      return { kind: "blocked", normalized: compact };
    }
    const match = compact.match(LOCAL_PREVIEW_RE);
    if (!match) {
      return { kind: "blocked", normalized: compact };
    }
    const rawPath = (match[1] ?? "").replace(/\/+/g, "/").replace(/^\/+|\/+$/g, "");
    const safePath = rawPath || "welcome";
    const query = match[2] ? `?${match[2]}` : "";
    return {
      kind: "local-demo",
      normalized: `local://preview/${safePath}${query}`,
    };
  }

  if (/^https?:\/\//i.test(compact)) {
    try {
      const parsed = new URL(compact);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return { kind: "blocked", normalized: compact };
      }
      const hasBareOrigin =
        parsed.pathname === "/" &&
        !parsed.search &&
        !parsed.hash &&
        !compact.endsWith("/");
      const normalized = hasBareOrigin ? parsed.origin : parsed.href;
      return { kind: "external", normalized };
    } catch {
      return { kind: "blocked", normalized: compact };
    }
  }

  if (EXPLICIT_SCHEME_RE.test(schemeProbe) && !LOCALHOST_RE.test(compact)) {
    return { kind: "blocked", normalized: compact };
  }

  if (LOCALHOST_RE.test(compact)) {
    try {
      const parsed = new URL(`http://${compact}`);
      const hasBareOrigin =
        parsed.pathname === "/" &&
        !parsed.search &&
        !parsed.hash &&
        !compact.endsWith("/");
      return {
        kind: "external",
        normalized: hasBareOrigin ? parsed.origin : parsed.href,
      };
    } catch {
      return { kind: "blocked", normalized: compact };
    }
  }

  return { kind: "blocked", normalized: compact };
}

export function buildLocalDemoSrcDoc(
  normalizedUrl: string,
  theme?: "dark" | "light",
): string {
  const pathPart = normalizedUrl
    .replace(/^local:\/\/preview\/?/i, "")
    .split("?")[0]
    .toLowerCase();

  const lightPalette = `
    color-scheme: light;
    --bg: #f5f5f7;
    --card: #ffffff;
    --edge: rgba(0, 0, 0, 0.1);
    --fg: #18181b;
    --muted: rgba(24, 24, 27, 0.64);
    --accent: #7a55c4;`;
  const darkPalette = `
    color-scheme: dark;
    --bg: #151417;
    --card: #1d1c21;
    --edge: rgba(255, 255, 255, 0.1);
    --fg: #ededef;
    --muted: rgba(237, 237, 239, 0.64);
    --accent: #9277b0;`;
  const rootThemeCss =
    theme === "light"
      ? `:root {${lightPalette}\n  }`
      : theme === "dark"
        ? `:root {${darkPalette}\n  }`
        : `:root {\n    color-scheme: dark light;${darkPalette.replace(/^\s*color-scheme: dark;\n/, "")}\n  }\n  @media (prefers-color-scheme: light) {\n    :root {${lightPalette.replace(/^\s*color-scheme: light;\n/, "")}\n    }\n  }`;

  if (pathPart === "components") {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Local Preview · Components</title>
<style>
  ${rootThemeCss}
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 20px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    background: var(--bg);
    color: var(--fg);
  }
  h1 { margin: 0 0 6px; font-size: 15px; font-weight: 600; }
  p { margin: 0 0 16px; font-size: 12px; color: var(--muted); }
  .grid { display: grid; gap: 10px; }
  .card {
    padding: 12px;
    border-radius: 10px;
    background: var(--card);
    border: 1px solid var(--edge);
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .pill {
    font-size: 11px;
    padding: 3px 8px;
    border-radius: 999px;
    border: 1px solid var(--accent);
    color: var(--fg);
  }
  .toggle-input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }
  .toggle-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    padding: 5px 12px;
    border-radius: 7px;
    border: 1px solid var(--edge);
    background: var(--card);
    color: var(--fg);
    cursor: pointer;
    user-select: none;
  }
  .toggle-btn .state-on { display: none; }
  .toggle-input:checked + .toggle-btn {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .toggle-input:checked + .toggle-btn .state-off { display: none; }
  .toggle-input:checked + .toggle-btn .state-on { display: inline; }
  .toggle-input:focus-visible + .toggle-btn {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
</head>
<body>
  <h1>Sandboxed Component Demo</h1>
  <p>Declarative pure-CSS demo running inside an isolated srcDoc iframe with zero inline scripts.</p>
  <div class="grid">
    <div class="card"><span>Status pill</span><span class="pill">Ready</span></div>
    <div class="card">
      <span>Interactive toggle</span>
      <span>
        <input id="demo-toggle" class="toggle-input" type="checkbox" />
        <label for="demo-toggle" class="toggle-btn">
          <span class="state-off">Off</span>
          <span class="state-on">On</span>
        </label>
      </span>
    </div>
  </div>
</body>
</html>`;
  }

  const safeLabel = escapeHtml(pathPart || "welcome");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Local Preview · Welcome</title>
<style>
  ${rootThemeCss}
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 20px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    background: var(--bg);
    color: var(--fg);
  }
  .hero {
    padding: 18px;
    border-radius: 12px;
    background: var(--card);
    border: 1px solid var(--edge);
  }
  .badge {
    display: inline-block;
    margin-bottom: 10px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 500;
    border: 1px solid var(--accent);
    color: var(--fg);
  }
  h1 { margin: 0 0 8px; font-size: 16px; font-weight: 600; }
  p { margin: 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 11px;
    padding: 1px 4px;
    border-radius: 4px;
    border: 1px solid var(--edge);
  }
</style>
</head>
<body>
  <section class="hero">
    <span class="badge">local://preview/${safeLabel}</span>
    <h1>Sandboxed Local Preview</h1>
    <p>This demo renders strictly inside <code>&lt;iframe sandbox="allow-scripts"&gt;</code> via <code>srcDoc</code>. External <code>http://</code> and <code>https://</code> sites are never framed directly and open in your system browser instead.</p>
  </section>
</body>
</html>`;
}
