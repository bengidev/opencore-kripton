import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("nextOnboardingStep and prevOnboardingStep transition across the 4 steps", async () => {
  const {
    ONBOARDING_STEPS,
    nextOnboardingStep,
    prevOnboardingStep,
    getProgressIndicatorIndex,
  } = await import("../src/screens/onboarding/onboardingSteps.ts");

  assert.deepEqual(ONBOARDING_STEPS, ["sign-in", "appearance", "providers", "done"]);

  assert.equal(nextOnboardingStep("sign-in"), "appearance");
  assert.equal(nextOnboardingStep("appearance"), "providers");
  assert.equal(nextOnboardingStep("providers"), "done");
  assert.equal(nextOnboardingStep("done"), "complete");

  assert.equal(prevOnboardingStep("sign-in"), "sign-in");
  assert.equal(prevOnboardingStep("appearance"), "sign-in");
  assert.equal(prevOnboardingStep("providers"), "appearance");
  assert.equal(prevOnboardingStep("done"), "providers");

  assert.equal(getProgressIndicatorIndex("sign-in"), null);
  assert.equal(getProgressIndicatorIndex("appearance"), 0);
  assert.equal(getProgressIndicatorIndex("providers"), 1);
  assert.equal(getProgressIndicatorIndex("done"), 2);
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

test("pulls.css and onboarding.css use zero raw hex colors, valid tokens, and honor reduced motion", () => {
  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  const definedTokens = new Set(tokensCss.match(/--[a-zA-Z0-9-]+/g) ?? []);

  for (const relPath of [
    "src/screens/pulls/pulls.css",
    "src/screens/onboarding/onboarding.css",
  ]) {
    const fullPath = path.join(rootDir, relPath);
    assert.equal(fs.existsSync(fullPath), true, `${relPath} must exist`);
    const css = fs.readFileSync(fullPath, "utf8");
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");

    const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    assert.deepEqual(hexMatches, [], `Found raw hex color literals in ${relPath}: ${hexMatches.join(", ")}`);

    const localDefs = new Set(
      [...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
    );
    const refs = [...stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((m) => m[1]);
    assert.ok(refs.length > 0, `${relPath} must reference OpenCore Kripton CSS variables`);

    const missing = [...new Set(refs.filter((name) => !definedTokens.has(name) && !localDefs.has(name)))];
    assert.deepEqual(missing, [], `Undefined CSS variables in ${relPath}: ${missing.join(", ")}`);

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
    "src/screens/onboarding/steps/SignInStep.tsx",
    "src/screens/onboarding/steps/AppearanceStep.tsx",
    "src/screens/onboarding/steps/ProvidersStep.tsx",
    "src/screens/onboarding/steps/DoneStep.tsx",
  ];
  const iconAttrRe = /\b(?:icon|iconRight|name)="([a-z0-9-]+)"/g;
  const seen = [];

  for (const rel of sourceFiles) {
    const full = path.join(rootDir, rel);
    assert.equal(fs.existsSync(full), true, `${rel} must exist`);
    const content = fs.readFileSync(full, "utf8");
    let match;
    while ((match = iconAttrRe.exec(content)) !== null) {
      const iconName = match[1];
      const around = content.slice(match.index, match.index + 80);
      const isRegistry = /category="registry"/.test(around);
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

  assert.ok(seen.length >= 6, `Expected at least 6 icon references, saw ${seen.length}`);
});
