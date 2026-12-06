import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { createGame } from "../src/simulation.js";
import {
  formatNoHeirSummary,
  getEtxeWarningState,
  getFamilyHeirWarningState,
  getUpcomingMaleHeirs
} from "../src/households.js";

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

  // 3. No-successor: active couple intact, no eligible unmarried working-age male (2 boys coming: p5 age 9 -> 3y, p7 age 3 -> 9y)
  const noSuccessorState = createGame(STARTING_SCENARIOS[0]);
  noSuccessorState.people.find((p) => p.id === "p3").alive = false;
  const noSuccessor = getEtxeWarningState(noSuccessorState, "etxe-1");
  assert.equal(noSuccessor.hasWarning, true);
  assert.equal(noSuccessor.missingHeads, false);
  assert.equal(noSuccessor.missingSuccessor, true);
  assert.equal(noSuccessor.missingSuccessorLabel, "No heir · next in 3y, 9y (2 total)");
  assert.equal(
    noSuccessor.missingSuccessorDetail,
    "No heir available. First two coming in 3 & 9 years (2 coming in total)."
  );
  assert.equal(noSuccessor.upcomingHeirsCount, 2);
  assert.deepEqual(noSuccessor.upcomingFirstTwoYears, [3, 9]);
  assert.equal(noSuccessor.badges.length, 1);
  assert.equal(noSuccessor.badges[0].kind, "missing-successor");
  assert.equal(noSuccessor.badges[0].tone, "maturing");

  // 3b. 1 upcoming boy, 4 upcoming boys, and 0 upcoming boys
  noSuccessorState.people.find((p) => p.id === "p7").alive = false;
  const oneUpcoming = getEtxeWarningState(noSuccessorState, "etxe-1");
  assert.equal(oneUpcoming.missingSuccessorLabel, "No heir · next in 3y (1 total)");
  assert.equal(
    oneUpcoming.missingSuccessorDetail,
    "No heir available. Next one coming in 3 years (1 coming in total)."
  );

  noSuccessorState.people.find((p) => p.id === "p5").alive = false;
  const zeroUpcoming = getEtxeWarningState(noSuccessorState, "etxe-1");
  assert.equal(zeroUpcoming.missingSuccessorLabel, "No heir available (0 coming)");
  assert.equal(zeroUpcoming.missingSuccessorDetail, "No heir available. None coming of age yet.");
  assert.equal(zeroUpcoming.badges[0].tone, "critical");

  const fourBoysState = createGame(STARTING_SCENARIOS[0]);
  fourBoysState.people = fourBoysState.people.filter((p) => p.role === "head");
  [11, 8, 5, 2].forEach((age, idx) => {
    fourBoysState.people.push({
      id: `boy-${idx}`,
      givenName: `Mutil${idx}`,
      surname: "Irizar",
      surnames: ["Irizar"],
      sex: "M",
      age,
      role: "child",
      residenceId: "etxe-1",
      occupation: "Child",
      alive: true
    });
  });
  const fourUpcoming = getUpcomingMaleHeirs(fourBoysState, "etxe-1");
  assert.equal(fourUpcoming.total, 4);
  assert.deepEqual(fourUpcoming.firstTwoYears, [1, 4]);
  assert.equal(formatNoHeirSummary(fourUpcoming, { compact: true }), "No heir · next in 1y, 4y (4 total)");
  assert.equal(
    formatNoHeirSummary(fourUpcoming),
    "No heir available. First two coming in 1 & 4 years (4 coming in total)."
  );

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

  // 6. Family-wide heir warning checks
  assert.equal(getFamilyHeirWarningState(healthyState).hasWarning, false);

  const familyTwoState = createGame(STARTING_SCENARIOS[0]);
  familyTwoState.people.find((p) => p.id === "p3").alive = false;
  const familyTwoBoys = getFamilyHeirWarningState(familyTwoState);
  assert.equal(familyTwoBoys.hasWarning, true);
  assert.equal(familyTwoBoys.tone, "maturing");
  assert.equal(
    familyTwoBoys.detail,
    "No heir available. First two coming in 3 & 9 years (2 coming in total)."
  );
  assert.equal(familyTwoBoys.upcomingHeirsCount, 2);
  assert.equal(familyTwoBoys.upcomingHeirs[0].age, 9);
  assert.equal(familyTwoBoys.upcomingHeirs[0].residenceName, "Irizar Etxezarreta");
  assert.equal(familyTwoBoys.upcomingHeirs[1].age, 3);
  assert.equal(familyTwoBoys.upcomingHeirs[1].residenceName, "Irizar Etxezarreta");

  const familyFourBoys = getFamilyHeirWarningState(fourBoysState);
  assert.equal(familyFourBoys.hasWarning, true);
  assert.equal(familyFourBoys.tone, "maturing");
  assert.equal(familyFourBoys.upcomingHeirsCount, 4);

  const familyZeroBoys = getFamilyHeirWarningState(noSuccessorState);
  assert.equal(familyZeroBoys.hasWarning, true);
  assert.equal(familyZeroBoys.tone, "critical");
  assert.equal(familyZeroBoys.detail, "No heir available. None coming of age yet.");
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

  const indexHtml = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8");
  assert.match(
    indexHtml,
    /<section id="resource-bar"[\s\S]*?<button id="heir-warning-banner"/,
    "index.html must place #heir-warning-banner directly under #resource-bar"
  );
  assert.match(
    mapJs,
    /badge\.kind === "missing-heads"/,
    "map.js must filter etxe map marker badges strictly to per-etxe missing-heads"
  );
  assert.match(uiJs, /function renderHeirWarningBanner|export function renderHeirWarningBanner/);
  assert.match(uiJs, /export function openHeirStatusPanel[\s\S]*?Age \$\{boy\.age\}[\s\S]*?Etxe:/);

  for (const name of fs.readdirSync(path.join(repoRoot, "src"))) {
    if (!name.endsWith(".js")) continue;
    const text = fs.readFileSync(path.join(repoRoot, "src", name), "utf8");
    assert.equal(/[🪵🪨🪙]/.test(text), false, `${name} must not contain Windows tofu emojis`);
  }
});
