import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame } from "../src/simulation.js";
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
