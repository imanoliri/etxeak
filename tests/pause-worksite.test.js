import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  WORK_AGE,
  advanceSeason,
  createGame,
  getLocalOccupationDemand,
  getPausedSiteNoteForOccupation,
  isSitePaused,
  previewAutoOccupationDetails,
  setAssetPaused,
  setProjectPaused
} from "../src/simulation.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import { loadAutosave, saveAutosave } from "../src/autosave.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

function makeTestState({ seasonIndex = 0, stores, assets, projects = [], people } = {}) {
  const base = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  return {
    ...base,
    date: { year: 1850, seasonIndex },
    stores: stores ?? { food: 100, wood: 20, stone: 10, iron: 0, livestock: 0 },
    residences: [
      {
        id: "etxe-1",
        name: "Etxea",
        coords: [43.266, -1.976],
        foundedYear: 1848,
        capacity: 12,
        opened: true
      }
    ],
    assets,
    projects,
    roads: [],
    people
  };
}

function makeWorker(id, occupation = "Auto", age = 24) {
  return {
    id,
    givenName: `Worker${id}`,
    surname: "Laskurain",
    sex: "M",
    role: "child",
    age,
    alive: true,
    residenceId: "etxe-1",
    occupation
  };
}

test("#116: pausing stone mine redirects Auto and manual Miner to reachable iron mine and resuming restores eligibility without catch-up", () => {
  const stoneMine = { id: "mine-stone", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] };
  const ironMine = { id: "mine-iron", type: "ironMine", name: "Meategia", coords: [43.2668, -1.9758] };

  for (const role of ["Auto", "Miner"]) {
    const worker = makeWorker("w1", role);
    const state = makeTestState({
      seasonIndex: 0,
      stores: { food: 100, wood: 0, stone: 0, iron: 6, livestock: 0 },
      assets: [stoneMine, ironMine].map((a) => ({ ...a })),
      people: [worker]
    });

    // Active: low stone chooses stone mine
    assert.equal(previewAutoOccupationDetails(state).siteAssignments.get(worker.id)?.targetId, "mine-stone");

    // Pause stone mine: demand drops to 1, preview and actual season both work iron mine
    const pauseRes = setAssetPaused(state, "mine-stone", true);
    assert.equal(pauseRes.ok, true);
    assert.equal(isSitePaused(state.assets[0]), true);

    const demand = getLocalOccupationDemand(state, "etxe-1", { excludePersonId: worker.id });
    assert.equal(demand.find((d) => d.occupation === "Miner").demand, 1);
    assert.equal(previewAutoOccupationDetails(state).siteAssignments.get(worker.id)?.targetId, "mine-iron");
    assert.equal(getPausedSiteNoteForOccupation(state, "etxe-1", "Miner"), null);

    const s1 = advanceSeason(state);
    assert.equal(state.stores.stone, 0, `${role}: paused stone mine must produce 0 stone`);
    assert.equal(state.stores.iron, 8, `${role}: worker should redirect to active iron mine`);
    assert.equal(s1.activities[0]?.targetId, "mine-iron");

    // Resume stone mine: eligible again on next season, no catch-up of skipped stone (+2, not +4)
    const resumeRes = setAssetPaused(state, "mine-stone", false);
    assert.equal(resumeRes.ok, true);
    assert.equal(previewAutoOccupationDetails(state).siteAssignments.get(worker.id)?.targetId, "mine-stone");
    advanceSeason(state);
    assert.equal(state.stores.stone, 2);
    assert.equal(state.stores.iron, 8);
  }
});

test("#116: manual occupation cannot bypass a paused site when no alternative active site exists and reports explanation", () => {
  const worker = makeWorker("w-manual", "Miner");
  const state = makeTestState({
    seasonIndex: 0,
    stores: { food: 100, wood: 0, stone: 0, iron: 0, livestock: 0 },
    assets: [{ id: "mine-stone", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] }],
    people: [worker]
  });

  setAssetPaused(state, "mine-stone", true);
  const note = getPausedSiteNoteForOccupation(state, "etxe-1", "Miner");
  assert.match(note ?? "", /Work paused at Harrobia/);

  const summary = advanceSeason(state);
  assert.equal(state.stores.stone, 0);
  assert.equal(summary.activities.length, 0);
});

test("#116: pausing a non-mining site (field) skips work and preserves normal seasonal crop timing", () => {
  const farmer = makeWorker("f1", "Farmer");
  const autoWorker = makeWorker("a1", "Auto");
  const forest = { id: "forest-1", type: "forest", name: "Basoa", coords: [43.2663, -1.9761] };
  const field = {
    id: "field-1",
    type: "field",
    name: "Soroa",
    coords: [43.2665, -1.976],
    state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
  };

  // Spring pause: field is not sown, Auto worker shifts to forest
  const springState = makeTestState({
    seasonIndex: 0,
    stores: { food: 10, wood: 0, stone: 0, iron: 0, livestock: 0 },
    assets: [field, forest].map((a) => structuredClone(a)),
    people: [structuredClone(autoWorker)]
  });
  setAssetPaused(springState, "field-1", true);
  assert.equal(previewAutoOccupationDetails(springState).effectiveOccupations.get("a1"), "Forestry");
  const springSummary = advanceSeason(springState);
  assert.equal(springState.assets[0].state.sown, false);
  assert.equal(springState.stores.wood, 2);
  assert.equal(springSummary.activities.some((a) => a.targetId === "field-1"), false);

  // Autumn pause on already-sown field: not harvested, but sown/tended resets on schedule
  const autumnState = makeTestState({
    seasonIndex: 2,
    stores: { food: 20, wood: 0, stone: 0, iron: 0, livestock: 0 },
    assets: [
      {
        id: "field-1",
        type: "field",
        name: "Soroa",
        coords: [43.2665, -1.976],
        state: { sown: true, tended: true, sowingFailed: false, sowingFailureReason: null }
      }
    ],
    people: [farmer]
  });
  setAssetPaused(autumnState, "field-1", true);
  const autumnSummary = advanceSeason(autumnState);
  assert.equal(autumnSummary.activities.length, 0);
  assert.equal(autumnState.assets[0].state.sown, false);
  assert.equal(autumnState.assets[0].state.tended, false);
  // Food only decreased by consumption (no +9 harvest)
  assert.ok(autumnState.stores.food < 20);
});

test("#116: pausing an in-progress construction project halts progress without canceling, refunding, or deleting it", () => {
  const autoWorker = makeWorker("a1", "Auto");
  const state = makeTestState({
    seasonIndex: 0,
    stores: { food: 100, wood: 10, stone: 5, iron: 0, livestock: 0 },
    assets: [{ id: "forest-1", type: "forest", name: "Basoa", coords: [43.2663, -1.9761] }],
    projects: [
      {
        id: "proj-1",
        type: "field",
        name: "Clear field",
        coords: [43.2666, -1.976],
        workRequired: 2,
        progress: 1
      }
    ],
    people: [autoWorker]
  });

  const pauseRes = setProjectPaused(state, "proj-1", true);
  assert.equal(pauseRes.ok, true);
  assert.equal(previewAutoOccupationDetails(state).effectiveOccupations.get("a1"), "Forestry");

  advanceSeason(state);
  assert.equal(state.projects.length, 1);
  assert.equal(state.projects[0].progress, 1);
  assert.equal(state.stores.wood, 12); // +2 wood from Auto reassigning; no refund
  assert.equal(state.stores.stone, 5);

  // Resume construction -> finishes in the next season
  setProjectPaused(state, "proj-1", false);
  assert.equal(previewAutoOccupationDetails(state).effectiveOccupations.get("a1"), "Builder");
  advanceSeason(state);
  assert.equal(state.projects.length, 0);
  assert.equal(state.assets.some((a) => a.type === "field"), true);
});

test("#116: paused flag persists across save/load and autosave while legacy saves default to active", () => {
  const state = makeTestState({
    seasonIndex: 0,
    assets: [{ id: "mine-1", type: "mine", name: "Harrobia", coords: [43.2665, -1.976] }],
    projects: [
      {
        id: "proj-1",
        type: "field",
        name: "Clear field",
        coords: [43.2666, -1.976],
        workRequired: 3,
        progress: 1
      }
    ],
    people: [makeWorker("w1", "Auto")]
  });
  setAssetPaused(state, "mine-1", true);
  setProjectPaused(state, "proj-1", true);

  const parsed = parseAndValidateSave(serializeSave(state));
  assert.equal(parsed.ok, true);
  assert.equal(isSitePaused(parsed.state.assets[0]), true);
  assert.equal(isSitePaused(parsed.state.projects[0]), true);

  const storage = createMemoryStorage();
  assert.equal(saveAutosave(state, storage).ok, true);
  const loaded = loadAutosave(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.assets[0].paused, true);
  assert.equal(loaded.state.projects[0].paused, true);

  // Legacy save without paused property defaults to active
  const legacyPayload = JSON.parse(serializeSave(state));
  delete legacyPayload.state.assets[0].paused;
  delete legacyPayload.state.projects[0].paused;
  const legacyParsed = parseAndValidateSave(JSON.stringify(legacyPayload));
  assert.equal(legacyParsed.ok, true);
  assert.equal(isSitePaused(legacyParsed.state.assets[0]), false);
  assert.equal(isSitePaused(legacyParsed.state.projects[0]), false);

  // Invalid non-boolean paused value is rejected
  const badPayload = JSON.parse(serializeSave(state));
  badPayload.state.assets[0].paused = "yes";
  assert.equal(parseAndValidateSave(JSON.stringify(badPayload)).ok, false);
});
