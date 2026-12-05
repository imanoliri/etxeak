import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame, setOccupation, startProject } from "../src/simulation.js";
import { serializeSave } from "../src/save.js";
import {
  AUTOSAVE_STORAGE_KEY,
  clearAutosave,
  inspectAutosave,
  loadAutosave,
  saveAutosave
} from "../src/autosave.js";

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    }
  };
}

test("autosave persists full game state and restores deterministically across reload", () => {
  const storage = createMemoryStorage();
  const state = createGame(STARTING_SCENARIOS[0]);
  const worker = state.people.find((p) => p.alive && p.age >= 12);
  setOccupation(state, worker.id, "Miner");
  startProject(state, "field", [43.266, -1.973]);
  advanceSeason(state);
  advanceSeason(state);

  const saved = saveAutosave(state, storage, { exportedAt: "2026-12-05T21:00:00Z" });
  assert.equal(saved.ok, true);
  assert.equal(saved.summary.familyName, state.familyName);

  const restored = loadAutosave(storage);
  assert.equal(restored.ok, true);
  assert.equal(restored.state.scenarioId, state.scenarioId);
  assert.deepEqual(restored.state.date, state.date);
  assert.equal(restored.state.rngState, state.rngState);
  assert.equal(restored.state.projects.length, state.projects.length);
  assert.equal(restored.state.neighbors.length, state.neighbors.length);
  assert.equal(
    restored.state.people.find((p) => p.id === worker.id).occupation,
    "Miner"
  );

  const nextOriginal = advanceSeason(state);
  const nextRestored = advanceSeason(restored.state);
  assert.deepEqual(nextRestored.resourceDeltas, nextOriginal.resourceDeltas);
  assert.equal(restored.state.rngState, state.rngState);
});

test("exit to menu keeps autosave intact while New game clears it cleanly", () => {
  const storage = createMemoryStorage();
  const state = createGame(STARTING_SCENARIOS[1]);
  advanceSeason(state);
  assert.equal(saveAutosave(state, storage).ok, true);

  const infoBeforeExit = inspectAutosave(storage);
  assert.equal(infoBeforeExit.hasSave, true);
  assert.match(infoBeforeExit.label, /Oiarbide Aranburu/);

  const cleared = clearAutosave(storage);
  assert.equal(cleared.ok, true);
  const infoAfterNewGame = inspectAutosave(storage);
  assert.equal(infoAfterNewGame.hasSave, false);
});

test("failed storage write and corrupt autosave fail honestly without crashing or claiming saved", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const fullStorage = {
    getItem() {
      return null;
    },
    setItem() {
      throw new Error("QuotaExceededError");
    }
  };

  const writeRes = saveAutosave(state, fullStorage);
  assert.equal(writeRes.ok, false);
  assert.equal(writeRes.writeFailed, true);
  assert.match(writeRes.message, /failed/i);
  assert.match(writeRes.message, /Export save/i);

  const unavailableRes = saveAutosave(state, null);
  assert.equal(unavailableRes.ok, false);
  assert.equal(unavailableRes.unavailable, true);

  const corruptStorage = createMemoryStorage({
    [AUTOSAVE_STORAGE_KEY]: "{not-valid-json"
  });
  const corruptLoad = loadAutosave(corruptStorage);
  assert.equal(corruptLoad.ok, false);
  assert.equal(corruptLoad.corrupt, true);
  assert.match(corruptLoad.message, /could not be restored/i);

  // Manual JSON export remains independent and valid even when storage fails
  const manualJson = serializeSave(state);
  assert.match(manualJson, /"etxeak-save"/);
});

test("UI integrates paused restore, Exit to menu, and New game confirmation", () => {
  const repoRoot = process.cwd();
  const mainJs = fs.readFileSync(path.join(repoRoot, "src", "main.js"), "utf8");
  const uiJs = fs.readFileSync(path.join(repoRoot, "src", "ui.js"), "utf8");

  assert.match(mainJs, /loadAutosave\(\)/);
  assert.match(mainJs, /pause:\s*true/);
  assert.match(mainJs, /handleExitToMenu/);
  assert.match(mainJs, /handleNewGameFromPanel/);
  assert.match(mainJs, /window\.confirm/);
  assert.match(uiJs, /panel-exit-menu/);
  assert.match(uiJs, /panel-new-game/);
  assert.match(uiJs, /setup-resume-button/);
});
