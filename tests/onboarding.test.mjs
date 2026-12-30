import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const enDict = JSON.parse(
  fs.readFileSync(path.join(rootDir, "public/kripton-assets/locales/en.json"), "utf8"),
);
const zhDict = JSON.parse(
  fs.readFileSync(path.join(rootDir, "public/kripton-assets/locales/zh-Hans.json"), "utf8"),
);

function collectCssFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectCssFiles(fullPath));
    } else if (entry.name.endsWith(".css")) {
      out.push(fullPath);
    }
  }
  return out;
}

test("onboarding navigation walks welcome to done and back, with appearance as a side branch", async () => {
  const { ONBOARDING_STEPS, nextOnboardingStep, prevOnboardingStep } =
    await import("../src/screens/onboarding/onboardingSteps.ts");

  assert.deepEqual(ONBOARDING_STEPS, [
    "welcome",
    "providers",
    "tour",
    "sign-in",
    "done",
    "appearance",
  ]);

  assert.equal(nextOnboardingStep("welcome"), "providers");
  assert.equal(nextOnboardingStep("providers"), "tour");
  assert.equal(nextOnboardingStep("tour"), "sign-in");
  assert.equal(nextOnboardingStep("sign-in"), "done");
  assert.equal(nextOnboardingStep("done"), "complete");
  assert.equal(nextOnboardingStep("appearance"), "done");

  assert.equal(prevOnboardingStep("welcome"), "welcome");
  assert.equal(prevOnboardingStep("providers"), "welcome");
  assert.equal(prevOnboardingStep("tour"), "providers");
  assert.equal(prevOnboardingStep("sign-in"), "tour");
  assert.equal(prevOnboardingStep("done"), "sign-in");
  assert.equal(prevOnboardingStep("appearance"), "done");
});

test("onboarding done copy interpolates names and plural enabled agents in en and zh-Hans", async () => {
  const { createTranslator } = await import("../src/i18n/core.ts");
  const dicts = { en: enDict, "zh-Hans": zhDict };
  const tEn = createTranslator("en", dicts, "kripton");
  const tZh = createTranslator("zh-Hans", dicts, "kripton");

  assert.equal(tEn("onboarding.done.as", { name: "Graham" }), "Continue as Graham?");
  assert.equal(tEn("onboarding.done.agents", { n: 1 }), "1 enabled agent");
  assert.equal(tEn("onboarding.done.agents", { n: 4 }), "4 enabled agents");

  const zhContinue = tZh("onboarding.done.as", { name: "Graham" });
  assert.notEqual(zhContinue, "onboarding.done.as");
  assert.notEqual(zhContinue, tEn("onboarding.done.as", { name: "Graham" }));
  assert.match(zhContinue, /Graham/);
  assert.doesNotMatch(zhContinue, /\{name\}/);

  const zhAgents = tZh("onboarding.done.agents", { n: 4 });
  assert.notEqual(zhAgents, "onboarding.done.agents");
  assert.match(zhAgents, /4/);
});

test("filterPullRequests filters by active project and tab role", async () => {
  const { filterPullRequests } = await import("../src/screens/pulls/pullsState.ts");

  const pulls = [
    {
      number: 42,
      title: "Authored PR",
      repo: "beng/opencore-kripton",
      projectId: "proj-kripton",
      author: "beng",
      role: "authored",
      state: "open",
      checks: "passing",
      additions: 10,
      deletions: 2,
      branch: "feat/a",
      baseBranch: "main",
      updatedAt: 200,
      url: "https://github.com/beng/opencore-kripton/pull/42",
      summary: "Summary",
    },
    {
      number: 43,
      title: "Reviewing PR",
      repo: "beng/opencore-kripton",
      projectId: "proj-kripton",
      author: "maya",
      role: "reviewing",
      state: "draft",
      checks: "pending",
      additions: 5,
      deletions: 1,
      branch: "fix/b",
      baseBranch: "main",
      updatedAt: 100,
      url: "https://github.com/beng/opencore-kripton/pull/43",
      summary: "Summary",
    },
    {
      number: 19,
      title: "Other Project PR",
      repo: "kripton/ui-kit",
      projectId: "proj-ui-kit",
      author: "maya",
      role: "reviewing",
      state: "open",
      checks: "passing",
      additions: 1,
      deletions: 1,
      branch: "feat/c",
      baseBranch: "main",
      updatedAt: 300,
      url: "https://github.com/kripton/ui-kit/pull/19",
      summary: "Summary",
    },
  ];

  assert.deepEqual(filterPullRequests(pulls, null, "all"), []);
  assert.deepEqual(
    filterPullRequests(pulls, "proj-kripton", "authored").map((p) => p.number),
    [42],
  );
  assert.deepEqual(
    filterPullRequests(pulls, "proj-kripton", "reviewing").map((p) => p.number),
    [43],
  );
  assert.deepEqual(
    filterPullRequests(pulls, "proj-kripton", "all").map((p) => p.number),
    [42, 43],
  );
});

test("pulls.css and onboarding CSS use zero raw hex colors, valid tokens, and honor reduced motion", () => {
  const tokensCss = fs.readFileSync(path.join(rootDir, "src/theme/generated/tokens.css"), "utf8");
  const definedTokens = new Set(tokensCss.match(/--[a-zA-Z0-9-]+/g) ?? []);
  const onboardingCssFiles = collectCssFiles(path.join(rootDir, "src/screens/onboarding")).map(
    (fullPath) => path.relative(rootDir, fullPath),
  );
  const cssFiles = ["src/screens/pulls/pulls.css", ...onboardingCssFiles.sort()];

  const shellRelPath = path.join("src/screens/onboarding", "onboarding.css");
  assert.ok(cssFiles.includes(shellRelPath), "shared onboarding shell CSS must exist");
  const shellCss = fs
    .readFileSync(path.join(rootDir, shellRelPath), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const sharedOnboardingDefs = new Set(
    [...shellCss.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
  );

  for (const relPath of cssFiles) {
    const fullPath = path.join(rootDir, relPath);
    assert.equal(fs.existsSync(fullPath), true, `${relPath} must exist`);
    const css = fs.readFileSync(fullPath, "utf8");
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");

    const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    assert.deepEqual(
      hexMatches,
      [],
      `Found raw hex color literals in ${relPath}: ${hexMatches.join(", ")}`,
    );

    const localDefs = new Set([...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]));
    const refs = [...stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((m) => m[1]);
    assert.ok(refs.length > 0, `${relPath} must reference OpenCore Kripton CSS variables`);

    const isOnboardingCss = relPath.startsWith(`src/screens/onboarding${path.sep}`);
    const missing = [
      ...new Set(
        refs.filter(
          (name) =>
            !definedTokens.has(name) &&
            !localDefs.has(name) &&
            !(isOnboardingCss && sharedOnboardingDefs.has(name)),
        ),
      ),
    ];
    assert.deepEqual(missing, [], `Undefined CSS variables in ${relPath}: ${missing.join(", ")}`);
  }

  for (const relPath of ["src/screens/pulls/pulls.css", "src/screens/onboarding/onboarding.css"]) {
    const css = fs.readFileSync(path.join(rootDir, relPath), "utf8");
    assert.match(
      css,
      /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/,
      `${relPath} must honor prefers-reduced-motion: reduce`,
    );
  }
});

test("all UI and registry icon names referenced in pulls and onboarding components exist in public/kripton-assets/icons", () => {
  const uiDir = path.join(rootDir, "public/kripton-assets/icons/ui");
  const registryDir = path.join(rootDir, "public/kripton-assets/icons/registry");
  const sourceFiles = [
    "src/screens/pulls/PullRequestsScreen.tsx",
    "src/screens/onboarding/OnboardingModal.tsx",
    "src/screens/onboarding/steps/WelcomeStep.tsx",
    "src/screens/onboarding/steps/ProvidersStep.tsx",
    "src/screens/onboarding/steps/TourStep.tsx",
    "src/screens/onboarding/steps/SignInStep.tsx",
    "src/screens/onboarding/steps/AppearanceStep.tsx",
    "src/screens/onboarding/steps/DoneStep.tsx",
  ];
  const componentTagRe = /<[A-Z][A-Za-z0-9]*\b[^>]*>/g;
  const attrRe = /\b(?:icon|iconRight|name)="([a-z0-9-]+)"/g;
  const seen = [];

  for (const rel of sourceFiles) {
    const full = path.join(rootDir, rel);
    assert.equal(fs.existsSync(full), true, `${rel} must exist`);
    const content = fs.readFileSync(full, "utf8");
    let tagMatch;
    while ((tagMatch = componentTagRe.exec(content)) !== null) {
      const tag = tagMatch[0];
      let attrMatch;
      attrRe.lastIndex = 0;
      while ((attrMatch = attrRe.exec(tag)) !== null) {
        const iconName = attrMatch[1];
        const isRegistry = /category="registry"/.test(tag);
        const targetDir = isRegistry ? registryDir : uiDir;
        const folderName = isRegistry ? "registry" : "ui";
        seen.push(`${rel}:${folderName}/${iconName}`);
        assert.equal(
          fs.existsSync(path.join(targetDir, `${iconName}.svg`)),
          true,
          `Icon "${iconName}" referenced in ${rel} does not exist at public/kripton-assets/icons/${folderName}/${iconName}.svg`,
        );
      }
    }
  }

  assert.ok(seen.length >= 6, `Expected at least 6 icon references, saw ${seen.length}`);
});
