import test from "node:test";
import assert from "node:assert/strict";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, createGame } from "../src/simulation.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import {
  buildChildSurnames,
  formatFullName,
  formatShortName,
  getPersonSurnames
} from "../src/names.js";

test("buildChildSurnames interleaves up to eight alternating parental surnames for sons and daughters", () => {
  const father = { givenName: "Eneko", surname: "A", surnames: ["A", "B", "C", "D", "X"] };
  const mother = { givenName: "Toda", surname: "E", surnames: ["E", "F", "G", "H", "Y"] };

  assert.deepEqual(buildChildSurnames(father, mother), [
    "A", "E", "B", "F", "C", "G", "D", "H"
  ]);

  // Multi-generation propagation keeps exact interleaved order and caps at 8
  const daughter = { givenName: "Oneka", surname: "A", surnames: buildChildSurnames(father, mother) };
  const spouse = { givenName: "Lope", surname: "Z", surnames: ["Z", "W", "V", "U"] };
  assert.deepEqual(buildChildSurnames(spouse, daughter), [
    "Z", "A", "W", "E", "V", "B", "U", "F"
  ]);
});

test("buildChildSurnames handles short/unknown entries and preserves compound surnames as single entries", () => {
  const father = {
    givenName: "Gartzea",
    surname: "San Martin",
    surnames: ["San Martin", "", "?", "Unknown", "Artola"]
  };
  const mother = {
    givenName: "Maria",
    surname: "Ormaetxea"
  };

  assert.deepEqual(getPersonSurnames(father), ["San Martin", "Artola"]);
  assert.deepEqual(buildChildSurnames(father, mother), [
    "San Martin",
    "Ormaetxea",
    "Artola"
  ]);
  assert.equal(
    formatFullName({ givenName: "Lukas", surname: "San Martin", surnames: ["San Martin", "Ormaetxea", "Artola"] }),
    "Lukas San Martin Ormaetxea Artola"
  );
  assert.equal(
    formatShortName({ givenName: "Lukas", surname: "San Martin", surnames: ["San Martin", "Ormaetxea", "Artola"] }),
    "Lukas San Martin"
  );
});

test("simulation assigns interleaved surnames to both newborn sons and daughters and preserves legacy saves", () => {
  const state = createGame(STARTING_SCENARIOS[0]);
  const father = state.people.find((p) => p.id === "p1");
  const mother = state.people.find((p) => p.id === "p2");
  father.surnames = ["Irizar", "Uranga", "Lasa", "Agirre"];
  mother.surnames = ["Etxezarreta", "Artola", "Salaberria", "Zabaleta"];

  const initialCount = state.people.length;
  for (let i = 0; i < 60 && state.people.length < initialCount + 4; i += 1) {
    advanceSeason(state, { advanceNeighbors: false });
  }

  const newborns = state.people.slice(initialCount);
  assert.ok(newborns.length >= 1, "Expected at least one birth over 60 seasons");
  for (const child of newborns) {
    assert.deepEqual(child.surnames, [
      "Irizar",
      "Etxezarreta",
      "Uranga",
      "Artola",
      "Lasa",
      "Salaberria",
      "Agirre",
      "Zabaleta"
    ]);
    assert.equal(child.surname, "Irizar");
  }

  // Round-trip save keeps surnames intact
  const json = serializeSave(state);
  const loaded = parseAndValidateSave(json);
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.state.people[initialCount].surnames, newborns[0].surnames);

  // Legacy save without surnames is NOT silently rewritten
  const legacyRaw = JSON.parse(json);
  for (const person of legacyRaw.state.people) {
    delete person.surnames;
  }
  const legacyLoaded = parseAndValidateSave(JSON.stringify(legacyRaw));
  assert.equal(legacyLoaded.ok, true);
  assert.equal(legacyLoaded.state.people[0].surnames, undefined);
  assert.equal(legacyLoaded.state.people[0].surname, state.people[0].surname);
});
