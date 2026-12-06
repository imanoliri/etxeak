import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame, setOccupation } from "../src/simulation.js";
import { tradeWithFamily } from "../src/commerce.js";
import {
  announceInvasion,
  computeDefenderLossFraction,
  mobilizeMilitia,
  requestNeighborDefenseAid
} from "../src/invasions.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";

test("Era 3-4 invasions expose nonlinear Lanchester squared casualties (1:1 heavy mutual vs 2:1 light defender losses)", () => {
  const lossAt1to1 = computeDefenderLossFraction(4, 4);
  const lossAt2to1 = computeDefenderLossFraction(8, 4);
  const lossOutnumbered = computeDefenderLossFraction(2, 4);

  assert.ok(lossAt1to1 >= 0.45 && lossAt1to1 <= 0.55, `Expected ~50% loss at 1:1, got ${lossAt1to1}`);
  assert.ok(lossAt2to1 <= 0.15, `Expected <= 15% defender loss at 2:1, got ${lossAt2to1}`);
  assert.ok(lossOutnumbered > lossAt1to1);
});

test("Outside invasions require Era 3+, announce visible headcount & 3-season countdown, apply persistent-person losses, and accept neighbor aid", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  assert.equal(announceInvasion(state, { attackerCount: 4 }).ok, false);

  state.date.year = 1265;
  state.stores.food = 150;
  state.stores.gold = 30;
  const partner = JSON.parse(JSON.stringify(STARTING_SCENARIOS[1]));

  // Add non-head working-age adults for militia & Soldiers
  for (let i = 0; i < 6; i += 1) {
    state.people.push({
      id: `mil-${i}`,
      givenName: `Mikel${i}`,
      surname: "Irizar",
      sex: "M",
      age: 24,
      alive: true,
      residenceId: "etxe-1",
      occupation: "Farmer",
      role: "member"
    });
  }

  // Establish 1 trade year so neighbor aid is unlocked
  state.commerce.tradeYearsByPartner[partner.id] = 1;

  const ann = announceInvasion(state, { attackerCount: 4, leadSeasons: 3 });
  assert.equal(ann.ok, true);
  assert.equal(state.invasions.active.attackerCount, 4);
  assert.equal(state.invasions.active.seasonsRemaining, 3);

  // Mobilize militia (+6 Soldiers + optional +2 neighbor aid = 8 defenders = 2:1 ratio)
  const mustered = mobilizeMilitia(state);
  assert.equal(mustered.ok, true);
  assert.ok(mustered.mobilizedCount >= 6);
  assert.equal(requestNeighborDefenseAid(state, partner).ok, true);

  // Save/load preserves active invasion countdown and mobilized militia
  const reloaded = parseAndValidateSave(serializeSave(state)).state;
  assert.equal(reloaded.invasions.active.seasonsRemaining, 3);
  assert.equal(reloaded.invasions.active.neighborAidCount, 2);

  // Advance 3 seasons (allowRandomInvasion: false to test deterministic countdown)
  advanceSeason(reloaded, { advanceNeighbors: false, allowRandomInvasion: false });
  assert.equal(reloaded.invasions.active.seasonsRemaining, 2);
  advanceSeason(reloaded, { advanceNeighbors: false, allowRandomInvasion: false });
  assert.equal(reloaded.invasions.active.seasonsRemaining, 1);

  const clashSummary = advanceSeason(reloaded, { advanceNeighbors: false, allowRandomInvasion: false });
  assert.ok(clashSummary.invasionBattle);
  assert.equal(clashSummary.invasionBattle.victorious, true);
  assert.equal(clashSummary.invasionBattle.attackerCasualties, 4);
  assert.ok(clashSummary.invasionBattle.defenderCasualties <= 2);

  // Surviving mobilized militia demobilized back from Soldier cleanly
  assert.equal(reloaded.invasions.active, null);
  assert.equal(reloaded.invasions.mobilizedPersonIds.length, 0);
  const deadPeople = reloaded.people.filter((p) => !p.alive && p.deathCause === "battle");
  assert.equal(deadPeople.length, clashSummary.invasionBattle.defenderCasualties);
});
