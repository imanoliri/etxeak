import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { MONUMENT_SITES } from "../src/geography.js";
import { advanceSeason, createGame, setOccupation, startProject } from "../src/simulation.js";
import { GIFT_ANNUAL_CAP, recordInboundGiftOffset, sendGiftToFamily } from "../src/renown.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";

test("Era 4 diplomatic gifts enforce 3/yr cap, diminishing returns, and anti-ping-pong net-outflow guard without favor ledgers", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  state.date.year = 1350;
  state.stores.gold = 60;
  const partner1 = JSON.parse(JSON.stringify(STARTING_SCENARIOS[1]));
  const partner2 = JSON.parse(JSON.stringify(STARTING_SCENARIOS[2]));

  // Diminishing returns to same partner: +4, +2, +1 (3 total = cap)
  const g1 = sendGiftToFamily(state, partner1);
  assert.equal(g1.ok, true);
  assert.equal(g1.renownGained, 4);

  const g2 = sendGiftToFamily(state, partner1);
  assert.equal(g2.ok, true);
  assert.equal(g2.renownGained, 2);

  const g3 = sendGiftToFamily(state, partner1);
  assert.equal(g3.ok, true);
  assert.equal(g3.renownGained, 1);
  assert.equal(state.stores.renown, 7);

  // 4th gift in same year blocked by global cap (3/yr)
  const capped = sendGiftToFamily(state, partner2);
  assert.equal(capped.ok, false);
  assert.match(capped.message, /limit reached/i);

  // Advance to 1351 -> cap resets; simulate ping-pong inbound gift from partner2
  state.date.year = 1351;
  recordInboundGiftOffset(state, partner2.id, 12);
  const pingPong = sendGiftToFamily(state, partner2);
  assert.equal(pingPong.ok, false);
  assert.equal(pingPong.netOutflowBlocked, true);
  assert.equal(pingPong.renownGained, 0);

  // No favor ledger fields created on state
  assert.equal("favors" in state, false);
  assert.equal(GIFT_ANNUAL_CAP, 3);
});

test("MONUMENT_SITES provides 5 strictly historical 12th-16th c. monuments (excluding 1950 Cristo), grants completion burst and Churchman annual Renown", () => {
  assert.equal(MONUMENT_SITES.length, 5);
  assert.equal(
    MONUMENT_SITES.some((site) => /cristo|sagrado coraz/i.test(site.name)),
    false,
    "Modern 1950 Monte Urgull monument must be excluded"
  );
  assert.ok(MONUMENT_SITES.every((site) => /(12|14|16)th c\./.test(site.century)));

  const state = createGame(STARTING_SCENARIOS[0]);
  state.date.year = 1350;
  state.stores.stone = 50;
  state.stores.wood = 40;
  state.stores.gold = 40;
  state.stores.food = 150;
  state.residences[0].coords = [...MONUMENT_SITES[0].center]; // Castillo de la Mota

  const proj = startProject(state, "monument", MONUMENT_SITES[0].center);
  assert.equal(proj.ok, true);
  proj.project.workRequired = 1;
  setOccupation(state, "p3", "Builder");

  advanceSeason(state, { advanceNeighbors: false }); // completes in Spring 1350
  const built = state.assets.find((a) => a.type === "monument");
  assert.ok(built);
  assert.equal(state.stores.renown, MONUMENT_SITES[0].burstRenown);

  // Assign a Churchman to tend the monument -> +annualRenown on Winter rollover
  setOccupation(state, "p3", "Churchman");
  advanceSeason(state, { advanceNeighbors: false }); // Summer
  advanceSeason(state, { advanceNeighbors: false }); // Autumn
  advanceSeason(state, { advanceNeighbors: false }); // Winter rollover 1350 -> 1351
  assert.equal(
    state.stores.renown,
    MONUMENT_SITES[0].burstRenown + MONUMENT_SITES[0].annualRenown
  );

  // Save/load preserves monument and renown state deterministically
  const saved = parseAndValidateSave(serializeSave(state));
  assert.equal(saved.ok, true);
  assert.equal(saved.state.stores.renown, state.stores.renown);
  assert.equal(saved.state.renown.lastMonumentRenownYear, 1350);
});
