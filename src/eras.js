// Pure-domain calendar era rules (#12).
// Pure Calendar Windows unlock each era simultaneously across the campaign
// without a research-point tech tree.

export const ERAS = Object.freeze([
  {
    id: 0,
    minYear: 1100,
    shortLabel: "Era 0",
    name: "Rural Etxeak",
    summary: "Household subsistence, pastures, forestry, stone, and river/coastal fishing."
  },
  {
    id: 1,
    minYear: 1140,
    shortLabel: "Era 1",
    name: "Iron & Tools",
    summary: "Distinct iron ore deposits, burdinola smithies, and pooled tools (+1 gather yield)."
  },
  {
    id: 2,
    minYear: 1200,
    shortLabel: "Era 2",
    name: "Herriak & Ports",
    summary: "Rural villages unifying etxe work reach (~3.0 km) and open-sea coastal ports."
  },
  {
    id: 3,
    minYear: 1260,
    shortLabel: "Era 3",
    name: "Hiriak & Gold",
    summary: "Chartered towns (up to 16 inside households), bureaucracy, gold economy, and militia defense."
  },
  {
    id: 4,
    minYear: 1350,
    shortLabel: "Era 4",
    name: "Ocean & Renown",
    summary: "Chartered shipyards, oceanic expeditions, Americas victory, gifts, and real monuments."
  }
]);

export const OCCUPATION_MIN_ERA = Object.freeze({
  Auto: 0,
  Farmer: 0,
  Herder: 0,
  Forestry: 0,
  Miner: 0,
  Builder: 0,
  Fisher: 0,
  Smith: 1,
  Merchant: 2,
  Clerk: 3,
  Churchman: 3,
  Soldier: 3,
  Unassigned: 0
});

export const FEATURE_MIN_ERA = Object.freeze({
  fishery: 0,
  iron: 1,
  smithy: 1,
  tools: 1,
  herri: 2,
  ports: 2,
  hiri: 3,
  gold: 3,
  policies: 3,
  invasions: 3,
  ships: 4,
  expeditions: 4,
  renown: 4,
  gifts: 4,
  monuments: 4
});

export function getEraForYear(year = 1100) {
  const numericYear = Number.isFinite(year) ? year : 1100;
  if (numericYear < 1140) return ERAS[0];
  if (numericYear < 1200) return ERAS[1];
  if (numericYear < 1260) return ERAS[2];
  if (numericYear < 1350) return ERAS[3];
  return ERAS[4];
}

export function getEraInfo(stateOrYear = 1100) {
  const year =
    typeof stateOrYear === "number"
      ? stateOrYear
      : (stateOrYear?.date?.year ?? 1100);
  return getEraForYear(year);
}

export function getFeatureMinEra(feature) {
  return FEATURE_MIN_ERA[feature] ?? 0;
}

export function isFeatureUnlocked(stateOrYear, feature) {
  const era = getEraInfo(stateOrYear);
  return era.id >= getFeatureMinEra(feature);
}

export function getOccupationMinEra(occupation) {
  return OCCUPATION_MIN_ERA[occupation] ?? 0;
}

export function isOccupationUnlocked(stateOrYear, occupation) {
  const era = getEraInfo(stateOrYear);
  return era.id >= getOccupationMinEra(occupation);
}

export function checkEraTransition(state, previousYear, messages = []) {
  if (!state) return null;
  const prevEra = getEraForYear(previousYear);
  const nextEra = getEraInfo(state);
  if (nextEra.id <= prevEra.id) return null;

  const message = `${nextEra.shortLabel} (${nextEra.name}) dawned in ${state.date.year}: ${nextEra.summary}`;
  messages.push(message);
  return { prevEra, nextEra, message };
}
