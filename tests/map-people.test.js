import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame, setOccupation } from "../src/simulation.js";
import { BABY_MAX_AGE, getMapPeoplePlacements } from "../src/map-people.js";

function findScenario(id) {
  const scenario = STARTING_SCENARIOS.find((entry) => entry.id === id);
  assert.ok(scenario, `Missing scenario ${id}`);
  return scenario;
}

test("every living person appears on the map with accurate baby/child/idle classification before season work", () => {
  const state = createGame(findScenario("irizar-etxezarreta"));
  state.people[0].alive = false;
  state.people.push({
    id: "test-baby",
    givenName: "Ume",
    surname: "Test",
    sex: "F",
    age: 1,
    alive: true,
    residenceId: state.residences[0].id,
    occupation: "Unassigned",
    parentIds: [],
    spouseId: null,
    headOfResidenceId: null
  });

  const placements = getMapPeoplePlacements(state, null);
  const livingCount = state.people.filter((person) => person.alive).length;
  assert.equal(placements.length, livingCount);

  const deceasedEntry = placements.find((entry) => entry.person.id === state.people[0].id);
  assert.equal(deceasedEntry, undefined);

  const babyPlacement = placements.find((entry) => entry.person.id === "test-baby");
  assert.equal(babyPlacement.kind, "baby");
  assert.equal(babyPlacement.anchorType, "etxe");

  for (const entry of placements) {
    if (entry.person.age < BABY_MAX_AGE) {
      assert.equal(entry.kind, "baby");
      assert.equal(entry.anchorType, "etxe");
    } else if (entry.person.age < 12) {
      assert.equal(entry.kind, "child");
      assert.equal(entry.anchorType, "etxe");
    } else {
      assert.equal(entry.kind, "idle");
      assert.equal(entry.anchorType, "etxe");
    }
  }
});

test("workers move to worked sites after a season resolves while idle/unassigned adults and kids gather around their etxe", () => {
  const state = createGame(findScenario("irizar-etxezarreta"));
  const summary = advanceSeason(state);
  const placements = getMapPeoplePlacements(state, summary);

  const activeWorkerIds = new Set(
    (summary.activities ?? []).flatMap((activity) => activity.workerIds ?? [])
  );
  assert.ok(activeWorkerIds.size > 0, "expected active workers in Spring summary");

  for (const entry of placements) {
    if (activeWorkerIds.has(entry.person.id)) {
      assert.equal(entry.kind, "worker");
      assert.ok(entry.anchorType === "asset" || entry.anchorType === "project");
    } else {
      assert.equal(entry.anchorType, "etxe");
    }
  }

  const workedEntry = placements.find((entry) => entry.kind === "worker");
  assert.ok(setOccupation(state, workedEntry.person.id, "Unassigned"));

  const updatedPlacements = getMapPeoplePlacements(state, summary);
  const reassigned = updatedPlacements.find((entry) => entry.person.id === workedEntry.person.id);
  assert.equal(reassigned.kind, "idle");
  assert.equal(reassigned.anchorType, "etxe");
});

test("people gathered at the same etxe or worked site have distinct non-overlapping coordinates", () => {
  const state = createGame(findScenario("irizar-etxezarreta"));
  const etxeCoords = state.residences[0].coords.join(",");
  const placements = getMapPeoplePlacements(state, null);

  const seenCoords = new Set();
  for (const entry of placements) {
    const coordKey = entry.coords.join(",");
    assert.notEqual(coordKey, etxeCoords, "person marker should sit outside the etxe center icon");
    assert.ok(!seenCoords.has(coordKey), `duplicate person coordinate ${coordKey}`);
    seenCoords.add(coordKey);
  }
});
