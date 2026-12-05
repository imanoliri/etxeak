export const CHRONICLE_SEASONS = ["Spring", "Summer", "Autumn", "Winter"];

export const OCCUPATION_COLORS = {
  Child: "#5b92b5",
  Auto: "#3f7b7a",
  Farmer: "#c68b2c",
  Herder: "#4d8b55",
  Forestry: "#245c38",
  Miner: "#626d78",
  Builder: "#a45334",
  Unassigned: "#9d9589"
};

export const EVENT_CATEGORIES = {
  birth: { label: "Birth", group: "people", color: "#2d7f46" },
  death: { label: "Death", group: "people", color: "#2c312e" },
  marriage: { label: "Marriage", group: "people", color: "#9c3e52" },
  occupation: { label: "Occupation", group: "people", color: "#b66b22" },
  move: { label: "Move", group: "people", color: "#3d6b8e" },
  build: { label: "Build", group: "economy", color: "#7c5534" },
  trade: { label: "Trade", group: "economy", color: "#2e7075" },
  livestock: { label: "Livestock", group: "economy", color: "#567d39" },
  shortage: { label: "Shortage", group: "economy", color: "#a8332c" },
  household: { label: "Household", group: "economy", color: "#525c55" }
};

export function normalizeSeasonIndex(season) {
  if (Number.isInteger(season) && season >= 0 && season <= 3) return season;
  const idx = CHRONICLE_SEASONS.indexOf(season);
  return idx >= 0 ? idx : 0;
}

export function toTimelineTick(year = 1100, seasonIndex = 0) {
  return (year - 1100) * 4 + normalizeSeasonIndex(seasonIndex);
}

export function formatChronicleDate(year = 1100, seasonIndex = 0) {
  const season = CHRONICLE_SEASONS[normalizeSeasonIndex(seasonIndex)];
  return `${season} ${year}`;
}

export function getInitialSpellOccupation(person) {
  if (!person) return "Unassigned";
  return person.age < 12 ? "Child" : (person.occupation ?? "Unassigned");
}

export function ensureChronicleState(state) {
  if (!state) return null;

  const existing = state.chronicle && typeof state.chronicle === "object" ? state.chronicle : null;
  const events = Array.isArray(existing?.events) ? existing.events : [];
  const occupationSpells =
    existing?.occupationSpells && typeof existing.occupationSpells === "object"
      ? existing.occupationSpells
      : {};
  let nextEventId = Number.isInteger(existing?.nextEventId) && existing.nextEventId > 0
    ? existing.nextEventId
    : events.length + 1;

  if (!existing) {
    state.chronicle = { nextEventId, events, occupationSpells };
  } else {
    state.chronicle.nextEventId = nextEventId;
    state.chronicle.events = events;
    state.chronicle.occupationSpells = occupationSpells;
  }

  if (events.length === 0 && Array.isArray(state.history) && state.history.length > 0) {
    for (const entry of state.history) {
      if (!entry?.text) continue;
      const year = entry.year ?? state.date?.year ?? 1100;
      const seasonIndex = normalizeSeasonIndex(entry.season);
      events.push({
        id: `ev-${state.chronicle.nextEventId++}`,
        year,
        seasonIndex,
        season: CHRONICLE_SEASONS[seasonIndex],
        tick: toTimelineTick(year, seasonIndex),
        category: "household",
        text: entry.text,
        personIds: []
      });
    }
  }

  for (const person of state.people ?? []) {
    if (!Array.isArray(occupationSpells[person.id]) || occupationSpells[person.id].length === 0) {
      const startYear = person.bornYear ?? 1100;
      const startSeasonIndex = 0;
      const startTick = Math.max(0, toTimelineTick(startYear, startSeasonIndex));
      const initialOccupation = getInitialSpellOccupation(person);
      const spell = {
        occupation: initialOccupation,
        startYear,
        startSeasonIndex,
        startTick,
        endYear: null,
        endSeasonIndex: null,
        endTick: null
      };
      if (!person.alive) {
        const endYear = person.diedYear ?? state.date?.year ?? startYear;
        const endSeasonIndex = normalizeSeasonIndex(person.diedSeasonIndex ?? 0);
        spell.endYear = endYear;
        spell.endSeasonIndex = endSeasonIndex;
        spell.endTick = Math.max(startTick + 1, toTimelineTick(endYear, endSeasonIndex));
      }
      occupationSpells[person.id] = [spell];
    }
  }

  return state.chronicle;
}

export function recordChronicleEvent(
  state,
  { category = "household", text, personIds = [], year, seasonIndex } = {}
) {
  if (!state || !text) return null;
  const chronicle = ensureChronicleState(state);
  const resolvedYear = year ?? state.date?.year ?? 1100;
  const resolvedSeasonIndex = normalizeSeasonIndex(seasonIndex ?? state.date?.seasonIndex ?? 0);
  const entry = {
    id: `ev-${chronicle.nextEventId++}`,
    year: resolvedYear,
    seasonIndex: resolvedSeasonIndex,
    season: CHRONICLE_SEASONS[resolvedSeasonIndex],
    tick: toTimelineTick(resolvedYear, resolvedSeasonIndex),
    category: EVENT_CATEGORIES[category] ? category : "household",
    text,
    personIds: [...new Set((personIds ?? []).filter(Boolean))]
  };
  chronicle.events.push(entry);
  return entry;
}

export function recordOccupationSpell(state, person, nextOccupation, { year, seasonIndex } = {}) {
  if (!state || !person) return null;
  const chronicle = ensureChronicleState(state);
  const resolvedYear = year ?? state.date?.year ?? 1100;
  const resolvedSeasonIndex = normalizeSeasonIndex(seasonIndex ?? state.date?.seasonIndex ?? 0);
  const tick = Math.max(0, toTimelineTick(resolvedYear, resolvedSeasonIndex));
  const occupation = nextOccupation ?? "Unassigned";

  chronicle.occupationSpells[person.id] ??= [];
  const spells = chronicle.occupationSpells[person.id];
  const last = spells[spells.length - 1] ?? null;

  if (last && last.endTick === null) {
    if (last.occupation === occupation) {
      return last;
    }
    if (last.startTick === tick) {
      last.occupation = occupation;
      return last;
    }
    last.endYear = resolvedYear;
    last.endSeasonIndex = resolvedSeasonIndex;
    last.endTick = tick;
  }

  const created = {
    occupation,
    startYear: resolvedYear,
    startSeasonIndex: resolvedSeasonIndex,
    startTick: tick,
    endYear: null,
    endSeasonIndex: null,
    endTick: null
  };
  spells.push(created);
  return created;
}

export function closeOccupationSpell(state, personId, { year, seasonIndex } = {}) {
  if (!state || !personId) return null;
  const chronicle = ensureChronicleState(state);
  const resolvedYear = year ?? state.date?.year ?? 1100;
  const resolvedSeasonIndex = normalizeSeasonIndex(seasonIndex ?? state.date?.seasonIndex ?? 0);
  const tick = Math.max(0, toTimelineTick(resolvedYear, resolvedSeasonIndex));
  const spells = chronicle.occupationSpells[personId] ?? [];
  const last = spells[spells.length - 1] ?? null;
  if (!last || last.endTick !== null) return last;

  last.endYear = resolvedYear;
  last.endSeasonIndex = resolvedSeasonIndex;
  last.endTick = Math.max(last.startTick + 1, tick);
  return last;
}

function chooseYearStep(spanYears) {
  if (spanYears <= 10) return 1;
  if (spanYears <= 25) return 2;
  if (spanYears <= 60) return 5;
  return 10;
}

export function buildLifeTimelineData(state) {
  if (!state) {
    return { startTick: 0, endTick: 4, currentTick: 0, yearTicks: [], rows: [] };
  }

  const chronicle = ensureChronicleState(state);
  const currentYear = state.date?.year ?? 1100;
  const currentSeasonIndex = normalizeSeasonIndex(state.date?.seasonIndex ?? 0);
  const currentTick = Math.max(0, toTimelineTick(currentYear, currentSeasonIndex));
  const startTick = 0;
  const endTick = Math.max(4, currentTick + 1);

  const endYear = 1100 + Math.ceil(endTick / 4);
  const step = chooseYearStep(endYear - 1100);
  const yearTicks = [];
  for (let yr = 1100; yr <= endYear; yr += step) {
    const tick = toTimelineTick(yr, 0);
    if (tick <= endTick) {
      yearTicks.push({ year: yr, tick });
    }
  }

  const peopleSorted = [...(state.people ?? [])].sort((a, b) => {
    const aAlive = a.alive ? 0 : 1;
    const bAlive = b.alive ? 0 : 1;
    if (aAlive !== bAlive) return aAlive - bAlive;
    const aHead = a.headOfResidenceId ? 0 : 1;
    const bHead = b.headOfResidenceId ? 0 : 1;
    if (aHead !== bHead) return aHead - bHead;
    if (b.age !== a.age) return b.age - a.age;
    return a.id.localeCompare(b.id);
  });

  const eventsByPerson = new Map();
  for (const event of chronicle.events) {
    for (const personId of event.personIds ?? []) {
      if (!eventsByPerson.has(personId)) eventsByPerson.set(personId, []);
      eventsByPerson.get(personId).push(event);
    }
  }

  const rows = peopleSorted.map((person) => {
    const rawSpells = chronicle.occupationSpells[person.id] ?? [];
    const spells = rawSpells.map((spell) => {
      const resolvedEnd = spell.endTick ?? endTick;
      return {
        ...spell,
        endTick: Math.max(spell.startTick + 1, resolvedEnd),
        startLabel: formatChronicleDate(spell.startYear, spell.startSeasonIndex),
        endLabel: spell.endYear !== null
          ? formatChronicleDate(spell.endYear, spell.endSeasonIndex)
          : "Present"
      };
    });

    const bornYear = person.bornYear ?? Math.max(1000, currentYear - person.age);
    return {
      person,
      alive: Boolean(person.alive),
      bornYear,
      diedYear: person.diedYear ?? null,
      spells,
      events: (eventsByPerson.get(person.id) ?? []).slice().sort((a, b) => a.tick - b.tick)
    };
  });

  return {
    startTick,
    endTick,
    currentTick,
    yearTicks,
    rows
  };
}

export function queryChronicleEvents(state, { personId = "all", categoryGroup = "all" } = {}) {
  if (!state) return [];
  const chronicle = ensureChronicleState(state);
  const filtered = chronicle.events.filter((event) => {
    if (personId && personId !== "all" && !(event.personIds ?? []).includes(personId)) {
      return false;
    }
    if (categoryGroup && categoryGroup !== "all") {
      const group = EVENT_CATEGORIES[event.category]?.group ?? "economy";
      if (group !== categoryGroup) return false;
    }
    return true;
  });

  return filtered
    .map((event, index) => ({ event, index }))
    .sort((a, b) => b.event.tick - a.event.tick || b.index - a.index)
    .map((entry) => entry.event);
}
