import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ASSETS_DIR = path.join(ROOT, 'public', 'kripton-assets');
const MANIFEST_PATH = path.join(ASSETS_DIR, 'manifest.json');
const CONTRACTS_PATH = path.join(ROOT, 'src', 'theme', 'tokens', 'contracts.json');

const EXPECTED_SCENES = [
  'violet-dusk',
  'aurora',
  'blossom',
  'lighthouse',
  'canyon',
  'lotus',
  'icebergs',
  'wheat',
  'volcano',
  'terraces',
  'surf',
  'saturnine',
  'rooftops',
  'station',
];

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

test('manifest.json exists and lists all 14 card scenes, icons, art, locales, and excludedNotices', () => {
  assert.equal(fs.existsSync(MANIFEST_PATH), true, 'manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));

  assert.equal(manifest.version, '0.1.0');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'manifest.icons must be non-empty');
  assert.ok(Array.isArray(manifest.art) && manifest.art.length > 0, 'manifest.art must be non-empty');
  assert.ok(Array.isArray(manifest.locales) && manifest.locales.length >= 2, 'manifest.locales must list locales');
  assert.ok(Array.isArray(manifest.excludedNotices), 'manifest.excludedNotices must be an array');
  assert.ok(manifest.cards && typeof manifest.cards === 'object', 'manifest.cards must be an object');

  for (const scene of EXPECTED_SCENES) {
    assert.ok(
      Array.isArray(manifest.cards[scene]) && manifest.cards[scene].length > 0,
      `manifest.cards must include non-empty file list for scene "${scene}"`,
    );
  }
});

test('locales exist and parse as valid JSON', () => {
  for (const locale of ['en.json', 'zh-Hans.json']) {
    const localePath = path.join(ASSETS_DIR, 'locales', locale);
    assert.equal(fs.existsSync(localePath), true, `locales/${locale} must exist`);
    const parsed = JSON.parse(fs.readFileSync(localePath, 'utf8'));
    assert.equal(typeof parsed, 'object');
    assert.notEqual(parsed, null);
  }
});

test('zero forbidden files (.luau, fixtures, stubs, binaries, package-manifest) exist under public/kripton-assets/', () => {
  assert.equal(fs.existsSync(ASSETS_DIR), true, 'public/kripton-assets must exist');
  const files = walkFiles(ASSETS_DIR);
  assert.ok(files.length > 0, 'public/kripton-assets must not be empty');

  const forbiddenMatchers = [
    (name) => name.endsWith('.luau'),
    (name) => name.includes('_fixture'),
    (name) => name.includes('_stub'),
    (name) => name.startsWith('files_snapshot'),
    (name) => name === 'Assets.car',
    (name) => name === 'package-manifest.json',
  ];

  for (const filePath of files) {
    const base = path.basename(filePath);
    for (const matches of forbiddenMatchers) {
      assert.equal(matches(base), false, `Forbidden file found in public/kripton-assets: ${filePath}`);
    }
  }
});

test('src/theme/tokens/contracts.json contains accents, dock constants, rpcNamespaces, sharedKeys, builtins, and settingsSections', () => {
  assert.equal(fs.existsSync(CONTRACTS_PATH), true, 'contracts.json must exist');
  const contracts = JSON.parse(fs.readFileSync(CONTRACTS_PATH, 'utf8'));

  assert.ok(Array.isArray(contracts.accents), 'accents must be an array');
  assert.ok(
    contracts.accents.length === 8 || contracts.accents.length === 7,
    `accents should have 7 or 8 entries, got ${contracts.accents.length}`,
  );
  for (const accent of contracts.accents) {
    assert.equal(typeof accent.id, 'string');
    assert.equal(typeof accent.dark, 'string');
    assert.equal(typeof accent.light, 'string');
  }

  assert.ok(contracts.dock && typeof contracts.dock === 'object', 'dock must be an object');
  assert.equal(typeof contracts.dock.GAP, 'number', 'dock.GAP must be numeric');
  assert.equal(typeof contracts.dock.SIDES, 'number', 'dock.SIDES must be numeric');

  assert.ok(contracts.rpcNamespaces && typeof contracts.rpcNamespaces === 'object', 'rpcNamespaces must be an object');
  const nsCount = Object.keys(contracts.rpcNamespaces).length;
  assert.ok(nsCount >= 28, `rpcNamespaces must have >= 28 namespaces, got ${nsCount}`);

  assert.ok(Array.isArray(contracts.sharedKeys) && contracts.sharedKeys.length >= 90, 'sharedKeys must have >= 90 keys');
  assert.ok(contracts.builtins && typeof contracts.builtins === 'object', 'builtins must be an object');
  assert.equal(Object.keys(contracts.builtins).length, 3, 'builtins must contain 3 builtin plugin manifests');
  assert.ok(
    Array.isArray(contracts.settingsSections) && contracts.settingsSections.length >= 20,
    'settingsSections must have >= 20 section names',
  );
});
