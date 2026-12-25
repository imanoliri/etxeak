import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import {
  advanceSeason,
  advanceYear,
  createGame,
  extractYearHighlights,
  getCurrentSeason
} from "../src/simulation.js";
import { loadAutosave, saveAutosave } from "../src/autosave.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

function canonicalState(state) {
  return JSON.stringify(state);
}

test("#120: advanceYear from Spring matches 4 sequential advanceSeason calls identically", () => {
  const stateA = createGame(STARTING_SCENARIOS[0], { includeNeighbors: true });
  const stateB = structuredClone(stateA);

  assert.equal(getCurrentSeason(stateA), "Spring");
  const startYear = stateA.date.year;

  const yearSummary = advanceYear(stateA);
  for (let i = 0; i < 4; i += 1) {
    advanceSeason(stateB);
  }

  assert.equal(yearSummary.seasonsResolved, 4);
  assert.equal(yearSummary.completedFullYear, true);
  assert.equal(yearSummary.stoppedEarly, false);
  assert.equal(stateA.date.year, startYear + 1);
  assert.equal(getCurrentSeason(stateA), "Spring");
  assert.equal(canonicalState(stateA), canonicalState(stateB));
});

test("#120: advanceYear from a non-Spring season (Autumn) crosses Winter rollover identically to 4 seasons", () => {
  const stateA = createGame(STARTING_SCENARIOS[0], { includeNeighbors: true });
  advanceSeason(stateA); // Summer
  advanceSeason(stateA); // Autumn
  const stateB = structuredClone(stateA);

  assert.equal(getCurrentSeason(stateA), "Autumn");
  const startYear = stateA.date.year;

  const yearSummary = advanceYear(stateA);
  for (let i = 0; i < 4; i += 1) {
    advanceSeason(stateB);
  }

  assert.equal(yearSummary.seasonsResolved, 4);
  assert.equal(yearSummary.completedFullYear, true);
  assert.equal(stateA.date.year, startYear + 1);
  assert.equal(getCurrentSeason(stateA), "Autumn");
  assert.equal(canonicalState(stateA), canonicalState(stateB));
});

test("#120: advanceYear stops early on mandatory victory interruption without skipping or running extra seasons", () => {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  state.date.year = 1352;
  state.date.seasonIndex = 0;
  // Set up an Americas expedition returning on season 2
  state.maritime = {
    ships: [{ id: "ship-1", classId: "nao", name: "Santa Maria", status: "at_sea", expeditionId: "exp-1" }],
    expeditions: [
      {
        id: "exp-1",
        routeId: "americas",
        shipId: "ship-1",
        label: "Voyage to the Americas",
        remainingSeasons: 2,
        totalSeasons: 6
      }
    ],
    completedByRoute: {},
    victoryAchieved: false,
    victoryYear: null,
    keepPlaying: false
  };

  const result = advanceYear(state);
  assert.equal(result.stoppedEarly, true);
  assert.equal(result.victoryTriggered, true);
  assert.equal(result.stopReason, "victory");
  assert.equal(result.seasonsResolved, 2);
  assert.equal(result.completedFullYear, false);
  assert.equal(result.endDate.season, "Autumn");
  assert.equal(result.endDate.year, 1352);
  assert.ok(result.highlights.some((h) => /Stopped at Autumn 1352/i.test(h)));
});

test("#120: advanceYear stops early on newly announced invasion and does not stop for routine notices", () => {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  state.date.year = 1265;
  state.date.seasonIndex = 3; // Winter -> next season is Spring 1266 (triggers check)
  state.invasions = {
    active: null,
    history: [],
    nextCheckYear: 1266,
    era3SeasonsElapsed: 10,
    mobilizedPersonIds: []
  };

  const result = advanceYear(state);
  assert.equal(result.stoppedEarly, true);
  assert.equal(result.stopReason, "invasion");
  assert.equal(result.seasonsResolved, 1);
  assert.ok(state.invasions.active);
  assert.ok(result.highlights.some((h) => /Stopped at Spring 1266/i.test(h)));

  // Routine notices should never stop advanceYear
  const calm = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  calm.stores.food = 200;
  const beforeChronicle = calm.chronicle.events.length;
  const calmResult = advanceYear(calm);
  assert.equal(calmResult.stoppedEarly, false);
  assert.equal(calmResult.seasonsResolved, 4);
  // Zero duplicate Chronicle entries injected by highlight extraction
  const texts = calm.chronicle.events.slice(beforeChronicle).map((e) => e.text);
  assert.equal(new Set(texts).size, texts.length);
});

test("#120: empty routine year yields empty highlights and autosave/resume preserves post-year state", () => {
  const quiet = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  quiet.stores.food = 500;
  const emptyHighlights = extractYearHighlights(quiet, {
    startDate: { year: 1100, seasonIndex: 0, season: "Spring" },
    endDate: { year: 1101, seasonIndex: 0, season: "Spring" },
    summaries: [{ messages: ["Lower field: +6 food.", "Household consumption: -4 food."] }],
    chronicleStartIndex: quiet.chronicle.events.length
  });
  assert.deepEqual(emptyHighlights, []);

  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  state.stores.food = 500;
  state.people.forEach((p) => {
    if (p.age >= 12) p.occupation = "Farmer";
  });
  const yearResult = advanceYear(state);
  assert.equal(yearResult.seasonsResolved, 4);

  const storage = createMemoryStorage();
  assert.equal(saveAutosave(state, storage).ok, true);
  const loaded = loadAutosave(storage);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.state.date.year, state.date.year);
  assert.equal(loaded.state.date.seasonIndex, state.date.seasonIndex);
  assert.equal(canonicalState(loaded.state), canonicalState(state));
});
