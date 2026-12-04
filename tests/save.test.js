import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame, setOccupation, startProject } from "../src/simulation.js";
import {
  SAVE_FORMAT,
  SAVE_SCHEMA_VERSION,
  buildSaveFilename,
  exportSavePayload,
  parseAndValidateSave,
  serializeSave
} from "../src/save.js";

test("export and load preserve full state, active project, IDs, RNG, and identical future continuation", () => {
  const original = createGame(STARTING_SCENARIOS[1]); // Oiarbide Aranburu
  original.stores.wood = 40;
  original.stores.stone = 20;

  // Play for several seasons first
  for (let i = 0; i < 6; i += 1) {
    advanceSeason(original);
  }

  // Start an active construction project and assign a Builder before exporting
  const worker = original.people.find((p) => p.alive && p.age >= 12 && !p.headOfResidenceId);
  assert.ok(worker);
  assert.equal(setOccupation(original, worker.id, "Builder"), true);
  const projectResult = startProject(original, "field", [43.297, -1.86]);
  assert.equal(projectResult.ok, true);

  // Advance one more season so the project has partial progress
  advanceSeason(original);
  assert.equal(original.projects.length, 1);
  assert.ok(original.projects[0].progress >= 1);

  const json = serializeSave(original, { exportedAt: "2026-12-04T15:00:00Z" });
  const loaded = parseAndValidateSave(json);
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.state, original);

  // Continue both states for 8 more seasons and assert bit-for-bit deterministic match
  for (let i = 0; i < 8; i += 1) {
    advanceSeason(original);
    advanceSeason(loaded.state);
  }
  assert.deepEqual(loaded.state, original);
  assert.match(buildSaveFilename(original), /^etxeak-oiarbide-aranburu-y\d+-s[1-4]\.json$/);
});

test("invalid, malformed, and unsupported save files are rejected with clear messages", () => {
  const badJson = parseAndValidateSave("{not valid json");
  assert.equal(badJson.ok, false);
  assert.match(badJson.message, /valid JSON/i);

  const wrongFormat = parseAndValidateSave(JSON.stringify({ format: "other-game", schemaVersion: 1, state: {} }));
  assert.equal(wrongFormat.ok, false);
  assert.match(wrongFormat.message, /unsupported file format/i);

  const state = createGame(STARTING_SCENARIOS[0]);
  const futureVersion = exportSavePayload(state);
  futureVersion.schemaVersion = SAVE_SCHEMA_VERSION + 99;
  const unsupportedVer = parseAndValidateSave(JSON.stringify(futureVersion));
  assert.equal(unsupportedVer.ok, false);
  assert.match(unsupportedVer.message, /unsupported save version/i);

  const brokenRef = exportSavePayload(state);
  brokenRef.format = SAVE_FORMAT;
  brokenRef.state.people[0].residenceId = "nonexistent-etxe";
  const brokenRes = parseAndValidateSave(JSON.stringify(brokenRef));
  assert.equal(brokenRes.ok, false);
  assert.match(brokenRes.message, /unknown residence/i);
});
