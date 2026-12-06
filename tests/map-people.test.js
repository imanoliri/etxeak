import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame, setOccupation } from "../src/simulation.js";
import {
  BABY_MAX_AGE,
  ETXE_REVOLVER_RADIUS_PX,
  ETXE_REVOLVER_SLOTS,
  MARKER_FULL_SCALE_ZOOM,
  MIN_MARKER_SCALE,
  computeMarkerScaleForZoom,
  getMapPeoplePlacements
} from "../src/map-people.js";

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
  assert.deepEqual(babyPlacement.coords, state.residences[0].coords);

  for (const entry of placements) {
    assert.deepEqual(entry.coords, state.residences[0].coords);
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

test("workers attach to worked sites while idle/unassigned adults and kids gather tightly around their etxe", () => {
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
      assert.deepEqual(entry.offsetPx, [10, -17]);
    } else {
      assert.equal(entry.anchorType, "etxe");
      assert.deepEqual(entry.coords, state.residences[0].coords);
    }
  }

  const workedEntry = placements.find((entry) => entry.kind === "worker");
  assert.ok(setOccupation(state, workedEntry.person.id, "Unassigned"));

  const updatedPlacements = getMapPeoplePlacements(state, summary);
  const reassigned = updatedPlacements.find((entry) => entry.person.id === workedEntry.person.id);
  assert.equal(reassigned.kind, "idle");
  assert.equal(reassigned.anchorType, "etxe");
  assert.deepEqual(reassigned.coords, state.residences[0].coords);
});

test("eight unoccupied people congregate in a unique 8-chamber revolver circle tight around the etxe", () => {
  const state = createGame(findScenario("irizar-etxezarreta"));
  state.people.push({
    id: "p8",
    givenName: "Bortz",
    surname: "Irizar",
    sex: "F",
    age: 2,
    alive: true,
    residenceId: state.residences[0].id,
    occupation: "Unassigned",
    parentIds: [],
    spouseId: null,
    headOfResidenceId: null
  });

  const placements = getMapPeoplePlacements(state, null);
  assert.equal(placements.length, ETXE_REVOLVER_SLOTS);

  const seenOffsets = new Set();
  for (const entry of placements) {
    assert.deepEqual(entry.coords, state.residences[0].coords);
    const key = entry.offsetPx.join(",");
    assert.ok(!seenOffsets.has(key), `duplicate revolver slot offset ${key}`);
    seenOffsets.add(key);

    const dx = entry.offsetPx[0];
    const dy = entry.offsetPx[1];
    const dist = Math.hypot(dx, dy);
    assert.ok(
      dist >= ETXE_REVOLVER_RADIUS_PX - 1 && dist <= ETXE_REVOLVER_RADIUS_PX + 1.5,
      `expected ~${ETXE_REVOLVER_RADIUS_PX}px revolver radius clearing the 38px etxe marker, got ${dist}`
    );
  }
});

test("computeMarkerScaleForZoom keeps full size at zoom >= 13 and shrinks smoothly on zoom-out", () => {
  assert.equal(computeMarkerScaleForZoom(MARKER_FULL_SCALE_ZOOM), 1);
  assert.equal(computeMarkerScaleForZoom(15), 1);
  assert.equal(computeMarkerScaleForZoom(18), 1);
  assert.equal(computeMarkerScaleForZoom(NaN), 1);

  assert.equal(computeMarkerScaleForZoom(12), 0.86);
  assert.equal(computeMarkerScaleForZoom(11), 0.72);
  assert.equal(computeMarkerScaleForZoom(10), 0.58);
  assert.equal(computeMarkerScaleForZoom(9), MIN_MARKER_SCALE);
  assert.equal(computeMarkerScaleForZoom(7), MIN_MARKER_SCALE);
});
