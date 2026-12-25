import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { HELP_BY_ID, HELP_TOPICS, filterHelpTopics } from "../src/help-content.js";
import {
  SHORTCUT_ACTIONS,
  defaultShortcutBindings,
  loadShortcutPrefs,
  remapShortcutBinding,
  saveShortcutPrefs,
  shouldIgnoreShortcutEvent
} from "../src/shortcuts.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v))
  };
}

test("HELP_TOPICS explain what each mechanic does, why it matters, and next steps, and filter cleanly", () => {
  assert.ok(HELP_TOPICS.length >= 9);
  for (const topic of HELP_TOPICS) {
    assert.ok(topic.whatItDoes.length > 20, `${topic.id} missing whatItDoes`);
    assert.ok(topic.whyItMatters.length > 20, `${topic.id} missing whyItMatters`);
    assert.ok(topic.nextStep.length > 15, `${topic.id} missing nextStep`);
    assert.equal(HELP_BY_ID[topic.id], topic);
  }

  const roadHits = filterHelpTopics("reselect", "Basics");
  assert.equal(roadHits.length, 1);
  assert.equal(roadHits[0].id, "two-point-roads");

  const hiriHits = filterHelpTopics("port charter", "Eras & Sea");
  assert.equal(hiriHits.length, 1);
  assert.equal(hiriHits[0].id, "eras-settlements");
});

test("Shortcuts defaults work across QWERTY/QWERTZ, remap cleanly, and block typing/modifiers", () => {
  const storage = createMemoryStorage();
  const initial = loadShortcutPrefs(storage);
  assert.equal(initial.singleKeyEnabled, true);
  assert.equal(initial.bindings.nextYear, "n");
  assert.equal(initial.bindings.nextSeason, ".");
  assert.equal(initial.bindings.openShortcuts, "?");
  assert.equal(SHORTCUT_ACTIONS.find((a) => a.id === "nextYear")?.allowRepeat, false);
  assert.equal(SHORTCUT_ACTIONS.find((a) => a.id === "nextSeason")?.allowRepeat, false);

  // Remap 'nextSeason' to 'k' -> saves & reloads cleanly
  const remapOk = remapShortcutBinding(initial, "nextSeason", "K");
  assert.equal(remapOk.ok, true);
  assert.equal(remapOk.key, "k");
  saveShortcutPrefs(remapOk.prefs, storage);
  assert.equal(loadShortcutPrefs(storage).bindings.nextSeason, "k");

  // Reject reserved/modifier keys
  assert.equal(remapShortcutBinding(initial, "nextSeason", "Escape").ok, false);
  assert.equal(remapShortcutBinding(initial, "nextSeason", "x", { ctrlKey: true }).ok, false);

  // Typing guard blocks inputs/textareas/selects/contenteditable and modifier combos
  assert.equal(shouldIgnoreShortcutEvent({ target: { tagName: "INPUT" } }), true);
  assert.equal(shouldIgnoreShortcutEvent({ target: { tagName: "TEXTAREA" } }), true);
  assert.equal(shouldIgnoreShortcutEvent({ target: { tagName: "SELECT" } }), true);
  assert.equal(shouldIgnoreShortcutEvent({ target: { isContentEditable: true } }), true);
  assert.equal(shouldIgnoreShortcutEvent({ ctrlKey: true, target: { tagName: "BODY" } }), true);
  assert.equal(shouldIgnoreShortcutEvent({ metaKey: true, target: { tagName: "BODY" } }), true);
  assert.equal(shouldIgnoreShortcutEvent({ target: { tagName: "BODY" } }), false);

  // Reset defaults preserves '.' for nextSeason
  assert.equal(defaultShortcutBindings().nextSeason, ".");
});

test("Map-First production index.html and styles.css wire audio, help, shortcuts, urgent rail, and calm feedback", () => {
  const repoRoot = process.cwd();
  const html = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(repoRoot, "styles.css"), "utf8");

  assert.match(html, /id="audio-button"/);
  assert.match(html, /id="guide-button"/);
  assert.match(html, /id="shortcuts-button"/);
  assert.match(html, /id="urgent-rail"/);
  assert.match(html, /id="urgent-summary-toggle"/);
  assert.match(html, /id="road-button"/);
  assert.match(html, /id="toggle-chain-placement"/);
  assert.match(css, /\.top-hud-stack \.resource-bar[\s\S]*?background:\s*rgba\(248,\s*246,\s*239/);
  assert.match(css, /\.bottom-hud-area \.season-feedback/);
  assert.match(css, /body\s*\{[\s\S]*?user-select:\s*none;/);
  assert.match(css, /input\[type="text"\][\s\S]*?user-select:\s*text;/);
});
