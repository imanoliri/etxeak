import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame } from "../src/simulation.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import { loadAutosave, saveAutosave, AUTOSAVE_STORAGE_KEY } from "../src/autosave.js";
import { isResidenceConnectedToCoords } from "../src/roads.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

test("#118: compact autosave is substantially smaller, stays compatible, and preserves full state parity", () => {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: true });
  for (let i = 0; i < 8; i += 1) advanceSeason(state);

  const exportedAt = "2026-12-25T14:00:00.000Z";
  const pretty = serializeSave(state, { exportedAt, pretty: true });
  const compact = serializeSave(state, { exportedAt, pretty: false });

  assert.ok(compact.length < pretty.length * 0.65, "Compact autosave should save >35% bytes vs pretty JSON");
  assert.deepEqual(JSON.parse(compact), JSON.parse(pretty));

  const parsedCompact = parseAndValidateSave(compact);
  const parsedPretty = parseAndValidateSave(pretty);
  assert.equal(parsedCompact.ok, true);
  assert.equal(parsedPretty.ok, true);
  assert.deepEqual(parsedCompact.state, parsedPretty.state);

  const storage = createMemoryStorage();
  assert.equal(saveAutosave(state, storage, { exportedAt }).ok, true);
  const storedRaw = storage.getItem(AUTOSAVE_STORAGE_KEY);
  assert.equal(storedRaw, compact);
  const loaded = loadAutosave(storage);
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.state, parsedPretty.state);
});

test("#118: road graph cache invalidates cleanly when roads are added or removed", () => {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  const res = state.residences[0];
  const target = [res.coords[0] + 0.04, res.coords[1]];

  assert.equal(isResidenceConnectedToCoords(state, res, target, 1.5), false);

  state.roads.push({
    id: "r-1",
    from: [...res.coords],
    to: [res.coords[0] + 0.02, res.coords[1]]
  });
  assert.equal(isResidenceConnectedToCoords(state, res, target, 1.5), false);

  state.roads.push({
    id: "r-2",
    from: [res.coords[0] + 0.02, res.coords[1]],
    to: [...target]
  });
  assert.equal(isResidenceConnectedToCoords(state, res, target, 1.5), true);

  state.roads.pop();
  assert.equal(isResidenceConnectedToCoords(state, res, target, 1.5), false);
});

test("#118: map render signatures stay stable for unchanged entities and change on visual updates", async () => {
  const prevWindow = globalThis.window;
  globalThis.window = { L: { latLngBounds: () => ({}) } };
  try {
    const { buildMapRenderSignature } = await import("../src/map.js");
    const sigA = buildMapRenderSignature("asset", { coords: [43.26, -1.97], type: "mine", paused: false });
    const sigB = buildMapRenderSignature("asset", { coords: [43.26, -1.97], type: "mine", paused: false });
    const sigC = buildMapRenderSignature("asset", { coords: [43.26, -1.97], type: "mine", paused: true });
    assert.equal(sigA, sigB);
    assert.notEqual(sigA, sigC);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test("#118: 20-season simulation with neighbors remains strictly deterministic", () => {
  const sA = createGame(STARTING_SCENARIOS[0], { includeNeighbors: true });
  const sB = createGame(STARTING_SCENARIOS[0], { includeNeighbors: true });
  for (let i = 0; i < 20; i += 1) {
    advanceSeason(sA);
    advanceSeason(sB);
  }
  assert.deepEqual(sA, sB);
});
