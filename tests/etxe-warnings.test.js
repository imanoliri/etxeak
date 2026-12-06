import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { createGame } from "../src/simulation.js";
import { getEtxeWarningState } from "../src/households.js";

test("getEtxeWarningState distinguishes healthy, one-head, no-successor, combined, and unopened cases", () => {
  // 1. Healthy: active couple and eligible unmarried working-age male (p3 age 15)
  const healthyState = createGame(STARTING_SCENARIOS[0]);
  const healthy = getEtxeWarningState(healthyState, "etxe-1");
  assert.equal(healthy.opened, true);
  assert.equal(healthy.hasWarning, false);
  assert.equal(healthy.missingHeads, false);
  assert.equal(healthy.missingSuccessor, false);
  assert.equal(healthy.badges.length, 0);

  // 2. One-head: father dies, eligible son p3 still exists
  const oneHeadState = createGame(STARTING_SCENARIOS[0]);
  oneHeadState.people.find((p) => p.id === "p1").alive = false;
  const oneHead = getEtxeWarningState(oneHeadState, "etxe-1");
  assert.equal(oneHead.hasWarning, true);
  assert.equal(oneHead.missingHeads, true);
  assert.equal(oneHead.missingHeadsLabel, "Missing head (1/2)");
  assert.equal(oneHead.missingSuccessor, false);
  assert.equal(oneHead.badges.length, 1);
  assert.equal(oneHead.badges[0].kind, "missing-heads");

  // 3. No-successor: active couple intact, no eligible unmarried working-age male
  const noSuccessorState = createGame(STARTING_SCENARIOS[0]);
  noSuccessorState.people.find((p) => p.id === "p3").alive = false;
  const noSuccessor = getEtxeWarningState(noSuccessorState, "etxe-1");
  assert.equal(noSuccessor.hasWarning, true);
  assert.equal(noSuccessor.missingHeads, false);
  assert.equal(noSuccessor.missingSuccessor, true);
  assert.equal(noSuccessor.missingSuccessorLabel, "No eligible successor");
  assert.equal(noSuccessor.badges.length, 1);
  assert.equal(noSuccessor.badges[0].kind, "missing-successor");

  // 4. Combined: both heads missing AND no eligible successor -> shows BOTH badges
  const combinedState = createGame(STARTING_SCENARIOS[0]);
  combinedState.people.find((p) => p.id === "p1").alive = false;
  combinedState.people.find((p) => p.id === "p2").alive = false;
  combinedState.people.find((p) => p.id === "p3").alive = false;
  const combined = getEtxeWarningState(combinedState, "etxe-1");
  assert.equal(combined.hasWarning, true);
  assert.equal(combined.missingHeads, true);
  assert.equal(combined.missingHeadsLabel, "No heads (0/2)");
  assert.equal(combined.missingSuccessor, true);
  assert.equal(combined.badges.length, 2);
  assert.deepEqual(
    combined.badges.map((b) => b.kind),
    ["missing-heads", "missing-successor"]
  );

  // 5. Unopened etxe has no succession warning
  healthyState.residences.push({
    id: "etxe-2",
    name: "Etxe 2",
    coords: [43.265, -1.975],
    opened: false,
    headPersonIds: [],
    capacity: 8
  });
  const unopened = getEtxeWarningState(healthyState, "etxe-2");
  assert.equal(unopened.opened, false);
  assert.equal(unopened.hasWarning, false);
});

test("etxe map markers are enlarged separately from assets and render warning badges", () => {
  const repoRoot = process.cwd();
  const stylesCss = fs.readFileSync(path.join(repoRoot, "styles.css"), "utf8");
  const mapJs = fs.readFileSync(path.join(repoRoot, "src", "map.js"), "utf8");

  assert.match(stylesCss, /\.game-marker\[data-kind="home"\],\s*\.game-marker\.etxe-marker\s*\{[\s\S]*?width:\s*38px;\s*height:\s*38px;/);
  assert.match(stylesCss, /\.game-marker\.is-heraldic-home\s*\{[\s\S]*?width:\s*38px;\s*height:\s*38px;/);
  assert.match(stylesCss, /\.marker-stack\.is-etxe-stack \.marker-capacity[\s\S]*?position:\s*absolute;/);
  assert.match(stylesCss, /\.marker-stack\.is-heraldic-stack \.marker-capacity[\s\S]*?position:\s*absolute;/);
  assert.match(stylesCss, /\.leaflet-container\.is-placing[\s\S]*?\.leaflet-marker-icon[\s\S]*?pointer-events:\s*none\s*!important;/);
  assert.match(stylesCss, /\.marker-warning-badge\.is-missing-successor/);
  assert.match(mapJs, /getEtxeWarningState/);
  assert.match(mapJs, /marker-warnings/);
  assert.match(mapJs, /iconSize:\s*muted\s*\?\s*\[34,\s*34\]\s*:\s*\[38,\s*38\]/);
  assert.match(mapJs, /iconAnchor:\s*muted\s*\?\s*\[17,\s*17\]\s*:\s*\[19,\s*19\]/);
  assert.match(mapJs, /mapContext\.findsLayer\.clearLayers\(\)/);
  assert.match(mapJs, /mapContext\.onSelectFind/);
  assert.match(mapJs, /gold:\s*"💰"/);
});

test("browser QA fixes prevent reload TDZ crash, HUD overlap, tofu emojis, road hover/panel bugs, and out-of-view partners", () => {
  const repoRoot = process.cwd();
  const mainJs = fs.readFileSync(path.join(repoRoot, "src", "main.js"), "utf8");
  const mapJs = fs.readFileSync(path.join(repoRoot, "src", "map.js"), "utf8");
  const uiJs = fs.readFileSync(path.join(repoRoot, "src", "ui.js"), "utf8");
  const stylesCss = fs.readFileSync(path.join(repoRoot, "styles.css"), "utf8");

  const initCallIdx = mainJs.lastIndexOf("initApp();");
  const lastHandlerIdx = mainJs.lastIndexOf("Handlers =");
  assert.ok(initCallIdx > lastHandlerIdx && lastHandlerIdx !== -1, "initApp() must run after all *Handlers declarations");

  const roadBranch = uiJs.match(/if \(type === "road"\) \{[\s\S]*?return;\s*\}/)?.[0] ?? "";
  assert.match(roadBranch, /closePanel\(\)/, "Road placement must close side panel like other build modes");

  assert.match(mapJs, /showCommercePartners[\s\S]*?fitCoordsInView\(/);
  assert.match(mapJs, /showMarriagePartners[\s\S]*?fitCoordsInView\(/);
  assert.match(mapJs, /computeMarkerScaleForZoom/);
  assert.match(mapJs, /--map-marker-scale/);
  assert.match(stylesCss, /\.game-shell:has\(\.side-panel:not\(\.is-hidden\)\) \.top-hud-stack/);
  assert.match(stylesCss, /\.marker-stack[\s\S]*?scale\(var\(--map-marker-scale,\s*1\)\)/);
  assert.match(uiJs, /getResourceLabel\(resource\).*state\.stores\[resource\]/);

  for (const name of fs.readdirSync(path.join(repoRoot, "src"))) {
    if (!name.endsWith(".js")) continue;
    const text = fs.readFileSync(path.join(repoRoot, "src", name), "utf8");
    assert.equal(/[🪵🪨🪙]/.test(text), false, `${name} must not contain Windows tofu emojis`);
  }
});
