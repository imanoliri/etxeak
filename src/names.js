export const MALE_GIVEN_NAMES = Object.freeze([
  "Eneko", "Gartzea", "Lope", "Martin", "Antso", "Fortun", "Ximeno", "Belasko",
  "Orti", "Aznar", "Galindo", "Peru", "Joan", "Mikel", "Bitor", "Otxoa",
  "Albaro", "Berasko", "Semen", "Iñigo", "Txomin", "Esteban", "Matxin", "Andres",
  "Ramiro", "Bela", "Koldo", "Haritz", "Pello", "Domingo", "Tomas", "Lukas"
]);

export const FEMALE_GIVEN_NAMES = Object.freeze([
  "Toda", "Oneka", "Maria", "Sancha", "Urraka", "Elbira", "Andregoto", "Auria",
  "Ximena", "Katalin", "Madalen", "Grazia", "Berdina", "Lopa", "Mentzia", "Oria",
  "Teresa", "Estefania", "Ines", "Margarita", "Domenja", "Belaskita", "Eulalia", "Jurdana",
  "Santsa", "Marina", "Aldonza", "Gontrodo", "Klara", "Milia", "Zuria", "Amagoia"
]);

export const FAMILY_SURNAMES = Object.freeze([
  "Irizar", "Etxezarreta", "Oiarbide", "Aranburu", "Aldaz", "Goienetxe", "Zubia", "Ormaetxea",
  "Arizmendi", "Etxeberria", "Agirre", "Alberdi", "Aristi", "Arrate", "Artola", "Azkarate",
  "Berasategi", "Elorza", "Eskudero", "Garmendia", "Gorrotxategi", "Ibarguren", "Ibarra", "Igartua",
  "Imaz", "Intxausti", "Irureta", "Iturriaga", "Lasa", "Lizardi", "Mendizabal", "Mujika",
  "Olaberria", "Olaizola", "Otaegi", "Salaberria", "Uranga", "Urkiola", "Zabaleta", "Zurutuza"
]);

function deduplicate(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (!item || seen.has(item)) continue;
    seen.add(item);
    result.push(item);
  }
  return result;
}

export function pickNewbornGivenName(sex, state, randomValue) {
  const pool = sex === "F" ? FEMALE_GIVEN_NAMES : MALE_GIVEN_NAMES;
  const livingNames = new Set(
    (state?.people ?? [])
      .filter((person) => person.alive)
      .map((person) => person.givenName)
  );
  const available = pool.filter((name) => !livingNames.has(name));
  const candidates = available.length > 0 ? available : pool;
  const clamped = Number.isFinite(randomValue) ? Math.min(0.999999, Math.max(0, randomValue)) : 0;
  return candidates[Math.floor(clamped * candidates.length)];
}

export function pickMarriageGivenName(state, partnerScenario, existingFromFamily = 0) {
  const ordered = deduplicate([
    ...(Array.isArray(partnerScenario?.marriageNames) ? partnerScenario.marriageNames : []),
    ...FEMALE_GIVEN_NAMES
  ]);
  const usedNames = new Set();
  for (const person of state?.people ?? []) {
    if (person.alive || person.originScenarioId === partnerScenario?.id) {
      usedNames.add(person.givenName);
    }
  }
  const available = ordered.filter((name) => !usedNames.has(name));
  const candidates = available.length > 0 ? available : ordered;
  const index = ((Math.trunc(existingFromFamily) % candidates.length) + candidates.length) % candidates.length;
  return candidates[index];
}

export function pickMarriageSurname(state, partnerScenario, existingFromFamily = 0) {
  const primarySurname =
    partnerScenario?.people?.find((person) => person.sex === "M" && person.role === "head")?.surname ??
    partnerScenario?.people?.[0]?.surname ??
    partnerScenario?.familyName?.split(" ")[0];

  if (existingFromFamily === 0) {
    return primarySurname;
  }

  const ordered = deduplicate([
    primarySurname,
    ...(Array.isArray(partnerScenario?.kinSurnames) ? partnerScenario.kinSurnames : []),
    ...FAMILY_SURNAMES
  ]);

  const usedSurnames = new Set([primarySurname]);
  for (const person of state?.people ?? []) {
    if (person.originScenarioId === partnerScenario?.id && person.surname) {
      usedSurnames.add(person.surname);
    }
  }
  for (const residence of state?.residences ?? []) {
    for (const token of (residence.name ?? "").split(/\s+/)) {
      if (token) usedSurnames.add(token);
    }
  }

  const available = ordered.filter((surname) => !usedSurnames.has(surname));
  const candidates = available.length > 0 ? available : ordered;
  const index = (((Math.trunc(existingFromFamily) - 1) % candidates.length) + candidates.length) % candidates.length;
  return candidates[index];
}
