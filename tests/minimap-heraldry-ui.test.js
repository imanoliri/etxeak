import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { createGame } from "../src/simulation.js";
import { resolvePartnerHeraldry, isValidHeraldry } from "../src/heraldry.js";
import {
  computeMinimapBounds,
  projectCoordsToMinimap,
  renderMinimapSvg,
  unprojectMinimapPoint
} from "../src/minimap.js";

test("resolvePartnerHeraldry resolves live neighbor arms and static fallback cleanly", () => {
  const scenario = STARTING_SCENARIOS[1];
  const staticArms = resolvePartnerHeraldry(scenario);
  assert.equal(isValidHeraldry(staticArms), true);

  const neighbor = createGame(scenario);
  const neighborPartner = {
    id: neighbor.scenarioId,
    familyName: neighbor.familyName,
    residences: neighbor.residences
  };
  const liveArms = resolvePartnerHeraldry(neighborPartner);
  assert.equal(isValidHeraldry(liveArms), true);
  assert.deepEqual(liveArms, neighbor.residences[0].heraldry);
});

test("minimap bounds, projection round-trip, focus beacon, and new-etxe build radii render cleanly", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const focusRes = state.residences[0];
  const bounds = computeMinimapBounds(state, {
    scope: "family",
    focusCoords: focusRes.coords,
    partnerCoords: STARTING_SCENARIOS[1].center
  });
  assert.ok(bounds.north > bounds.south);
  assert.ok(bounds.east > bounds.west);

  const projected = projectCoordsToMinimap(focusRes.coords, bounds, 184, 116);
  const roundTrip = unprojectMinimapPoint(projected.x, projected.y, bounds, 184, 116);
  assert.ok(Math.abs(roundTrip[0] - focusRes.coords[0]) < 0.002);
  assert.ok(Math.abs(roundTrip[1] - focusRes.coords[1]) < 0.002);

  // Inheritance / focus mode shows focus crosshair and highlighted partner dot
  const inheritSvg = renderMinimapSvg(state, {
    width: 280,
    height: 112,
    focusResidenceId: focusRes.id,
    focusLabel: focusRes.name,
    selectedPartnerId: STARTING_SCENARIOS[1].id,
    partnerScenarios: STARTING_SCENARIOS,
    viewportBounds: {
      south: focusRes.coords[0] - 0.02,
      north: focusRes.coords[0] + 0.02,
      west: focusRes.coords[1] - 0.03,
      east: focusRes.coords[1] + 0.03
    }
  });
  assert.match(inheritSvg, /data-minimap-focus="true"/);
  assert.match(inheritSvg, /class="minimap-partner is-selected"/);
  assert.match(inheritSvg, /class="minimap-viewport"/);

  // Creating a new etxe shows 1.5 km buildable range ellipses and candidate dot
  const buildSvg = renderMinimapSvg(state, {
    width: 184,
    height: 116,
    placementMode: "etxe",
    placementHoverCoords: [focusRes.coords[0] + 0.004, focusRes.coords[1] + 0.004]
  });
  assert.match(buildSvg, /data-minimap-build-ring="true"/);
  assert.match(buildSvg, /data-minimap-candidate="true"/);
});

test("commerce, marriage, proposals, camera offset, and HUD minimap are wired across ui/map/main/index", () => {
  const repoRoot = process.cwd();
  const uiJs = fs.readFileSync(path.join(repoRoot, "src/ui.js"), "utf8");
  const mapJs = fs.readFileSync(path.join(repoRoot, "src/map.js"), "utf8");
  const mainJs = fs.readFileSync(path.join(repoRoot, "src/main.js"), "utf8");
  const html = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(repoRoot, "styles.css"), "utf8");

  assert.match(uiJs, /partner-crest-header/);
  assert.match(uiJs, /wife-option-with-shield/);
  assert.match(uiJs, /marriage-shields-row/);
  assert.match(uiJs, /proposal-shields-row/);
  assert.match(uiJs, /export function initHudMinimap/);
  assert.match(uiJs, /export function renderHudMinimap/);

  assert.match(mapJs, /export function focusResidenceWithPanelOffset/);
  assert.match(mapJs, /export function highlightFocusTarget/);
  assert.match(mapJs, /commerce-shield-marker/);

  assert.match(mainJs, /focusResidenceWithPanelOffset/);
  assert.match(mainJs, /syncHudMinimap/);
  assert.match(html, /id="minimap-widget"/);
  assert.match(html, /id="minimap-canvas"/);
  assert.match(css, /@media \(max-width:\s*760px\)[\s\S]*?\.minimap-widget[\s\S]*?bottom:\s*max\(126px/);
  assert.match(css, /\.side-panel[\s\S]*?max-height:\s*45dvh;/);
});
