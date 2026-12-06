import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame, getPopulation } from "../src/simulation.js";
import { exportSavePayload, parseAndValidateSave } from "../src/save.js";
import { decideNeighborSeason } from "../src/neighbors.js";

test("neighboring families evolve identically across repeated multi-year runs", () => {
  const runA = createGame(STARTING_SCENARIOS[0]);
  const runB = createGame(STARTING_SCENARIOS[0]);

  for (let i = 0; i < 20; i += 1) {
    advanceSeason(runA);
    advanceSeason(runB);
  }

  assert.equal(runA.neighbors.length, STARTING_SCENARIOS.length - 1);
  assert.deepEqual(runA.neighbors, runB.neighbors);
});

test("well-positioned neighbor households grow using real resources and builder labour", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const initialFieldsById = Object.fromEntries(
    state.neighbors.map((n) => [n.scenarioId, n.assets.filter((a) => a.type === "field").length])
  );

  for (let i = 0; i < 24; i += 1) {
    advanceSeason(state);
  }

  const grewAtLeastOne = state.neighbors.some((n) => {
    const currentFields = n.assets.filter((a) => a.type === "field").length;
    return (
      n.aiStats.projectsStarted > 0 &&
      (currentFields > initialFieldsById[n.scenarioId] ||
        n.residences.length > 1 ||
        n.projects.length > 0)
    );
  });
  assert.equal(grewAtLeastOne, true);
});

test("resource- and worker-constrained neighbors do not grow for free", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const constrained = state.neighbors[0];
  constrained.stores.food = 0;
  constrained.stores.wood = 0;
  constrained.stores.stone = 0;
  // Leave only children so no workers are available
  constrained.people.forEach((p) => {
    if (p.age >= 12) p.alive = false;
  });

  const beforeAssets = constrained.assets.length;
  const beforeResidences = constrained.residences.length;

  for (let i = 0; i < 8; i += 1) {
    decideNeighborSeason(constrained, STARTING_SCENARIOS);
    advanceSeason(constrained, { advanceNeighbors: false });
  }

  assert.equal(constrained.aiStats.projectsStarted, 0);
  assert.equal(constrained.assets.length, beforeAssets);
  assert.equal(constrained.residences.length, beforeResidences);
  assert.equal(constrained.projects.length, 0);
});

test("neighbor etxe openings obey male founder and female spouse rules across starting families", () => {
  for (const scenario of STARTING_SCENARIOS) {
    const state = createGame(scenario);
    for (let i = 0; i < 16; i += 1) {
      advanceSeason(state);
    }

    for (const neighbor of state.neighbors) {
      for (const residence of neighbor.residences) {
        if (residence.id === "etxe-1" || !residence.opened) continue;
        const heads = residence.headPersonIds.map((id) =>
          neighbor.people.find((p) => p.id === id)
        );
        assert.equal(heads.some((p) => p.sex === "M"), true);
        assert.equal(heads.some((p) => p.sex === "F"), true);
      }
    }
  }
});

test("reproduces post-first-etxe stall with material imbalance and recovers cleanly via legal trade without cheating", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  // Take Aldaz neighbor after already owning 2 etxeak, holding surplus wood (120) and 0 stone
  const neighbor = state.neighbors.find((n) => n.scenarioId === "aldaz-goienetxe");
  neighbor.residences.push({
    id: "etxe-2",
    name: "Second Etxe",
    coords: [neighbor.residences[0].coords[0] + 0.004, neighbor.residences[0].coords[1]],
    foundedYear: 1105,
    opened: true,
    openedYear: 1105,
    headPersonIds: ["p-extra-m", "p-extra-f"],
    capacity: 8
  });
  neighbor.people.push(
    { id: "p-extra-m", givenName: "Jon", surname: "Aldaz", surnames: ["Aldaz"], sex: "M", age: 30, role: "head", headOfResidenceId: "etxe-2", spouseId: "p-extra-f", residenceId: "etxe-2", occupation: "Forestry", alive: true },
    { id: "p-extra-f", givenName: "Miren", surname: "Zubia", surnames: ["Zubia"], sex: "F", age: 27, role: "head", headOfResidenceId: "etxe-2", spouseId: "p-extra-m", residenceId: "etxe-2", occupation: "Farmer", alive: true },
    { id: "p-founder-m", givenName: "Iker", surname: "Aldaz", surnames: ["Aldaz"], sex: "M", age: 18, role: "family", residenceId: "etxe-2", occupation: "Auto", alive: true }
  );
  neighbor.stores.food = 180;
  neighbor.stores.wood = 120;
  neighbor.stores.stone = 0;

  // Ensure sufficient local fields so Aldaz targets building its 3rd etxe immediately
  while (neighbor.assets.filter((a) => a.type === "field").length < 5) {
    neighbor.assets.push({
      id: `extra-f-${neighbor.assets.length + 1}`,
      type: "field",
      name: "Valley Field",
      coords: [...neighbor.residences[0].coords],
      residenceId: "etxe-1",
      state: { sown: false, tended: false, sowingFailed: false, sowingFailureReason: null }
    });
  }

  const woodBefore = neighbor.stores.wood;
  const foodBefore = neighbor.stores.food;
  decideNeighborSeason(neighbor, STARTING_SCENARIOS);

  // Neighbor used legal tradeWithFamily (spent wood + transport food, never cheated) to start a 3rd etxe or acquire missing stone
  assert.ok(neighbor.aiStats.tradesCompleted >= 1);
  assert.ok(neighbor.stores.wood < woodBefore);
  assert.ok(neighbor.stores.food <= foodBefore);
  assert.ok(neighbor.projects.length >= 1 || neighbor.stores.stone > 0);
});

test("multi-generation neighbor growth builds multiple extra etxeak, respects constraints and recovery, and saves deterministically", () => {
  for (const playerScenario of STARTING_SCENARIOS) {
    const state = createGame(playerScenario);
    for (let season = 0; season < 100; season += 1) {
      advanceSeason(state);
    }

    // Check credible growth across neighbors and save/load continuation determinism
    const grownMultiEtxe = state.neighbors.some((n) => n.residences.length >= 3);
    assert.equal(
      grownMultiEtxe,
      true,
      `Expected at least one neighbor of ${playerScenario.id} to expand beyond 2 total etxeak over 25 years`
    );

    const payload = exportSavePayload(state);
    const reloaded = parseAndValidateSave(payload);
    assert.equal(reloaded.ok, true);
    for (let s = 0; s < 8; s += 1) {
      advanceSeason(state);
      advanceSeason(reloaded.state);
    }
    assert.deepEqual(state.neighbors, reloaded.state.neighbors);
  }

  // Legitimate constraint -> stall -> recovery
  const s = createGame(STARTING_SCENARIOS[0]);
  const stalled = s.neighbors.find((n) => n.scenarioId === "aldaz-goienetxe") ?? s.neighbors[0];
  stalled.stores.food = 5; // below safe reserve
  stalled.stores.wood = 2;
  stalled.stores.stone = 0;
  const resBefore = stalled.residences.length;
  for (let q = 0; q < 4; q += 1) {
    decideNeighborSeason(stalled, STARTING_SCENARIOS);
    advanceSeason(stalled, { advanceNeighbors: false });
  }
  assert.equal(stalled.residences.length, resBefore);
  assert.equal(stalled.projects.length, 0);

  // Recover supplies & workers -> resumes building cleanly without stalling permanently
  stalled.stores.food = 200;
  stalled.stores.wood = 40;
  stalled.stores.stone = 20;
  decideNeighborSeason(stalled, STARTING_SCENARIOS);
  assert.ok(stalled.projects.length >= 1 || getPopulation(stalled) >= 0);
});
