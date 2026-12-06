import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { PORT_SITES } from "../src/geography.js";
import { HERRI_CAPACITY, HERRI_HOUSEHOLD_CAP, HERRI_RADIUS_KM, canResidenceWorkCoords, getUnifiedWorkResidences } from "../src/settlements.js";
import { advanceSeason, createGame, movePerson, setOccupation, startProject } from "../src/simulation.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";

test("Era 2 Herriak and Ports gate on 1200+ and a Herri unifies rural etxeak within 3.0 km", () => {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: false });
  state.stores.wood = 60;
  state.stores.stone = 60;

  // Era 0/1: herri and port rejected
  assert.equal(startProject(state, "herri", [43.266, -1.970]).ok, false);
  state.date.year = 1140;
  assert.equal(startProject(state, "herri", [43.266, -1.970]).ok, false);

  // Era 2 (1200+): found a Herri and add a second etxe 2.4 km away (outside 1.5 km Etxe-1 radius, inside 3.0 km Herri radius)
  state.date.year = 1200;
  const proj = startProject(state, "herri", [43.268, -1.964]);
  assert.equal(proj.ok, true);
  proj.project.workRequired = 1;
  setOccupation(state, "p3", "Builder");
  advanceSeason(state, { advanceNeighbors: false });

  const herri = state.residences.find((r) => r.tier === "herri");
  assert.ok(herri);
  assert.equal(herri.capacity, HERRI_CAPACITY);
  assert.equal(herri.householdCap, HERRI_HOUSEHOLD_CAP);
  assert.equal(herri.influenceRadiusKm, HERRI_RADIUS_KM);

  // Etxe-2 sits ~2.3 km from Etxe-1 (within 3.0 km of Herri)
  state.residences.push({
    id: "etxe-2",
    name: "Remote Valley Etxe",
    coords: [43.280, -1.954],
    foundedYear: 1200,
    opened: true,
    openedYear: 1200,
    headPersonIds: [],
    capacity: 8,
    heraldry: null
  });
  // Mine sits ~1.1 km from Etxe-2 (too far from Etxe-1 alone, reachable via Herri unification!)
  state.assets.push({
    id: "a-remote-mine",
    type: "mine",
    name: "Unified Quarry",
    coords: [43.285, -1.948],
    residenceId: "etxe-2",
    state: {}
  });

  const unified = getUnifiedWorkResidences(state, state.residences[0]);
  assert.ok(unified.some((r) => r.id === "etxe-2"));
  assert.equal(canResidenceWorkCoords(state, state.residences[0], [43.285, -1.948]), true);

  // Worker living in Etxe-1 works the quarry near Etxe-2 via Herri unification
  setOccupation(state, "p1", "Miner");
  const stoneBefore = state.stores.stone;
  advanceSeason(state, { advanceNeighbors: false });
  assert.equal(state.stores.stone, stoneBefore + 2);

  // Workers can also move directly into the Herri rural housing
  assert.equal(movePerson(state, "p4", herri.id), true);
  assert.equal(state.people.find((p) => p.id === "p4").residenceId, herri.id);

  // Port unlocks in Era 2 (1200+)
  state.residences[0].coords = [...PORT_SITES[0].center];
  const portProj = startProject(state, "port", PORT_SITES[0].center);
  assert.equal(portProj.ok, true);

  const reloaded = parseAndValidateSave(serializeSave(state));
  assert.equal(reloaded.ok, true);
  assert.equal(reloaded.state.residences.find((r) => r.id === herri.id).tier, "herri");
});
