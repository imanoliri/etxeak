import {
  ETXE_CAPACITY,
  MOTHER_MAX_BIRTH_AGE,
  MOTHER_MIN_BIRTH_AGE,
  WORK_AGE,
  canWork,
  getLocalOccupationDemand,
  getLivingPeople,
  getResidenceCapacity,
  getResidencePopulation,
  haversineKm,
  syncWorkersAfterStructureChange
} from "./simulation.js";
import {
  RESOURCE_VALUES,
  TRADEABLE_RESOURCES,
  getResourceLabel,
  getResourceValue,
  getTradeDistanceKm,
  getTradeYearsWithFamily
} from "./commerce.js";
import { ensureLivestockState, removeLivestock } from "./livestock.js";
import { getPersonSurnames, pickMarriageGivenName, pickMarriageSurname } from "./names.js";
import { recordChronicleEvent, recordOccupationSpell } from "./chronicles.js";
import { createFoundingHeraldry, deriveChildHeraldry, fnv1a32 } from "./heraldry.js";
import {
  ensureSettlementHouseholds,
  getResidenceTier,
  getSettlementHouseholdCap,
  getUrbanHouseholdStatus
} from "./settlements.js";

export const BASE_BRIDE_VALUE = 10;
export const MIN_BRIDE_VALUE = 3;

export function validateEtxeFounder(person) {
  if (!person || !person.alive) {
    return { ok: false, message: "Selected founder is not available." };
  }
  if (person.sex !== "M") {
    return { ok: false, message: "Only an eligible man can found a new etxe." };
  }
  if (!canWork(person)) {
    return { ok: false, message: "Founder must be of working age." };
  }
  if (person.headOfResidenceId) {
    return { ok: false, message: "An existing etxe head cannot found another etxe." };
  }
  if (person.headOfHouseholdId) {
    return { ok: false, message: "An existing household head cannot found or inherit another household." };
  }
  if (person.spouseId) {
    return { ok: false, message: "A married person cannot found a new etxe through marriage." };
  }
  return { ok: true };
}

export function isEligibleFoundingSpouse(candidate) {
  return Boolean(
    candidate &&
    candidate.sex === "F" &&
    (candidate.alive === undefined || candidate.alive === true)
  );
}

export function getEligibleEtxeFounders(state) {
  return getLivingPeople(state).filter((person) => validateEtxeFounder(person).ok);
}

export function getEtxeParentCoupleStatus(state, residenceOrId) {
  const residence =
    typeof residenceOrId === "string"
      ? (state?.residences ?? []).find((entry) => entry.id === residenceOrId)
      : residenceOrId;
  if (!residence || !residence.opened) {
    return {
      opened: false,
      active: false,
      inheritable: false,
      reason: null,
      shortReason: null,
      father: null,
      mother: null
    };
  }

  const tier = getResidenceTier(residence);
  if (tier === "herri" || tier === "hiri") {
    return {
      opened: true,
      active: true,
      inheritable: false,
      reason: null,
      shortReason: null,
      father: null,
      mother: null
    };
  }

  const heads = (residence.headPersonIds ?? [])
    .map((id) => (state?.people ?? []).find((person) => person.id === id))
    .filter(Boolean);

  const livingFather =
    heads.find((person) => person.alive && person.sex === "M" && person.residenceId === residence.id) ??
    null;
  const livingMother =
    heads.find((person) => person.alive && person.sex === "F" && person.residenceId === residence.id) ??
    null;
  const activeMother =
    livingMother &&
    livingMother.age >= MOTHER_MIN_BIRTH_AGE &&
    livingMother.age <= MOTHER_MAX_BIRTH_AGE
      ? livingMother
      : null;

  if (livingFather && activeMother) {
    return {
      opened: true,
      active: true,
      inheritable: false,
      reason: null,
      shortReason: null,
      father: livingFather,
      mother: activeMother
    };
  }

  let reason;
  let shortReason;
  if (!livingFather && !livingMother) {
    reason = `Both household heads of ${residence.name} are gone.`;
    shortReason = "No living heads";
  } else if (!livingFather) {
    reason = `The father of ${residence.name} is gone, so no more children can be born here.`;
    shortReason = "No active father";
  } else if (!livingMother) {
    reason = `The mother of ${residence.name} is gone, so no more children can be born here.`;
    shortReason = "No active mother";
  } else {
    reason = `The parents of ${residence.name} are past childbearing age, so the house is ready for the next generation.`;
    shortReason = "Ready for next generation";
  }

  return {
    opened: true,
    active: false,
    inheritable: true,
    reason,
    shortReason,
    father: livingFather,
    mother: activeMother
  };
}

export function isEtxeInheritable(state, residenceOrId) {
  return getEtxeParentCoupleStatus(state, residenceOrId).inheritable;
}

/**
 * Collect and sort living unmarried underage boys who will mature into eligible heirs.
 */
export function getUpcomingMaleHeirs(state, residenceOrId = null) {
  if (!state) {
    return { total: 0, upcoming: [], firstTwoYears: [] };
  }

  const residence =
    typeof residenceOrId === "string"
      ? (state.residences ?? []).find((entry) => entry.id === residenceOrId) ?? null
      : residenceOrId ?? null;
  const residences = state.residences ?? [];
  const residenceNameById = new Map(
    residences.map((entry) => [entry.id, entry.name])
  );
  const headIds = new Set(residences.flatMap((entry) => entry.headPersonIds ?? []));
  const headAndPastIds = new Set(
    residence
      ? [
          ...(residence.headPersonIds ?? []),
          ...(residence.pastHeadCouples ?? []).flatMap((couple) => couple.headPersonIds ?? [])
        ]
      : []
  );

  const tier = (person) => {
    if (!residence) return 2;
    if (person.parentIds?.some((id) => headAndPastIds.has(id))) return 0;
    if (person.residenceId === residence.id) return 1;
    return 2;
  };

  const upcoming = getLivingPeople(state)
    .filter(
      (person) =>
        person.sex === "M" &&
        person.age < WORK_AGE &&
        person.role !== "head" &&
        !person.headOfResidenceId &&
        !person.headOfHouseholdId &&
        !person.spouseId &&
        !headIds.has(person.id)
    )
    .map((person) => ({
      id: person.id,
      name: `${person.givenName} ${person.surname}`,
      givenName: person.givenName,
      surname: person.surname,
      age: person.age,
      residenceId: person.residenceId ?? null,
      residenceName: residenceNameById.get(person.residenceId) ?? "No etxe",
      yearsUntilReady: Math.max(1, WORK_AGE - person.age)
    }))
    .sort((a, b) => {
      if (a.yearsUntilReady !== b.yearsUntilReady) {
        return a.yearsUntilReady - b.yearsUntilReady;
      }
      if (b.age !== a.age) return b.age - a.age;
      const tierDelta = tier(a) - tier(b);
      if (tierDelta !== 0) return tierDelta;
      return String(a.id).localeCompare(String(b.id));
    });

  return {
    total: upcoming.length,
    upcoming,
    firstTwoYears: upcoming.slice(0, 2).map((boy) => boy.yearsUntilReady)
  };
}

/**
 * Format a clear "no heir available" summary including when the first two boys come of age and total count coming.
 */
export function formatNoHeirSummary(upcoming, { compact = false } = {}) {
  const total = upcoming?.total ?? 0;
  const firstTwo = upcoming?.firstTwoYears ?? [];
  if (total === 0) {
    return compact
      ? "No heir available (0 coming)"
      : "No heir available. None coming of age yet.";
  }

  if (total === 1) {
    const y1 = firstTwo[0];
    return compact
      ? `No heir · next in ${y1}y (1 total)`
      : `No heir available. Next one coming in ${y1} ${y1 === 1 ? "year" : "years"} (1 coming in total).`;
  }

  const [y1, y2] = firstTwo;
  if (compact) {
    return y1 === y2
      ? `No heir · first 2 in ${y1}y (${total} total)`
      : `No heir · next in ${y1}y, ${y2}y (${total} total)`;
  }

  return y1 === y2
    ? `No heir available. First two coming in ${y1} ${y1 === 1 ? "year" : "years"} (${total} coming in total).`
    : `No heir available. First two coming in ${y1} & ${y2} years (${total} coming in total).`;
}

/**
 * Evaluate the family-wide heir availability warning (shown once under the resource bar).
 */
export function getFamilyHeirWarningState(state) {
  const empty = {
    hasWarning: false,
    tone: null,
    label: null,
    detail: null,
    upcomingHeirs: [],
    upcomingHeirsCount: 0,
    upcomingFirstTwoYears: []
  };
  if (!state) return empty;
  const openedResidences = (state.residences ?? []).filter((entry) => entry?.opened);
  if (openedResidences.length === 0) return empty;
  if (getEligibleEtxeFounders(state).length > 0) return empty;

  const upcoming = getUpcomingMaleHeirs(state, null);
  return {
    hasWarning: true,
    tone: upcoming.total > 0 ? "maturing" : "critical",
    label: formatNoHeirSummary(upcoming, { compact: true }),
    detail: formatNoHeirSummary(upcoming, { compact: false }),
    upcomingHeirs: upcoming.upcoming,
    upcomingHeirsCount: upcoming.total,
    upcomingFirstTwoYears: upcoming.firstTwoYears
  };
}

export function getEtxeWarningState(state, residenceOrId) {
  const residence =
    typeof residenceOrId === "string"
      ? (state?.residences ?? []).find((entry) => entry.id === residenceOrId)
      : residenceOrId;
  if (!residence || !residence.opened) {
    return {
      opened: false,
      hasWarning: false,
      missingHeads: false,
      missingHeadsCount: 0,
      missingHeadsLabel: null,
      missingSuccessor: false,
      missingSuccessorLabel: null,
      missingSuccessorDetail: null,
      upcomingHeirs: [],
      upcomingHeirsCount: 0,
      upcomingFirstTwoYears: [],
      badges: [],
      summary: ""
    };
  }

  const couple = getEtxeParentCoupleStatus(state, residence);
  const heads = (residence.headPersonIds ?? [])
    .map((id) => (state?.people ?? []).find((person) => person.id === id))
    .filter(Boolean);
  const livingMother = heads.find(
    (person) => person.alive && person.sex === "F" && person.residenceId === residence.id
  );
  const livingHeadCount = (couple.father ? 1 : 0) + (livingMother ? 1 : 0);

  let missingHeads = false;
  let missingHeadsLabel = null;
  if (!couple.active) {
    missingHeads = true;
    if (livingHeadCount === 0) {
      missingHeadsLabel = "No heads (0/2)";
    } else if (livingHeadCount === 1) {
      missingHeadsLabel = "Missing head (1/2)";
    } else {
      missingHeadsLabel = "Needs next-gen heads";
    }
  }

  const eligibleHeirs = getEligibleEtxeHeirs(state, residence.id);
  const missingSuccessor = eligibleHeirs.length === 0;
  const upcoming = getUpcomingMaleHeirs(state, residence);
  const missingSuccessorLabel = missingSuccessor ? formatNoHeirSummary(upcoming, { compact: true }) : null;
  const missingSuccessorDetail = missingSuccessor ? formatNoHeirSummary(upcoming, { compact: false }) : null;

  const badges = [];
  if (missingHeads) {
    badges.push({ kind: "missing-heads", icon: "⚠", label: missingHeadsLabel });
  }
  if (missingSuccessor) {
    badges.push({
      kind: "missing-successor",
      tone: upcoming.total > 0 ? "maturing" : "critical",
      icon: "⚠",
      label: missingSuccessorLabel
    });
  }

  return {
    opened: true,
    hasWarning: badges.length > 0,
    missingHeads,
    missingHeadsCount: Math.max(0, 2 - livingHeadCount),
    missingHeadsLabel,
    missingSuccessor,
    missingSuccessorLabel,
    missingSuccessorDetail,
    upcomingHeirs: upcoming.upcoming,
    upcomingHeirsCount: upcoming.total,
    upcomingFirstTwoYears: upcoming.firstTwoYears,
    badges,
    summary: badges.map((entry) => entry.label).join(" · ")
  };
}

export function getEligibleEtxeHeirs(state, residenceId) {
  const residence = (state?.residences ?? []).find((entry) => entry.id === residenceId);
  const eligible = getEligibleEtxeFounders(state);
  if (!residence) return eligible;

  const headAndPastIds = new Set([
    ...(residence.headPersonIds ?? []),
    ...(residence.pastHeadCouples ?? []).flatMap((couple) => couple.headPersonIds ?? [])
  ]);

  const tierOf = (person) => {
    if (person.parentIds?.some((parentId) => headAndPastIds.has(parentId))) return 0;
    if (person.residenceId === residenceId) return 1;
    return 2;
  };

  return eligible.sort(
    (a, b) => tierOf(a) - tierOf(b) || b.age - a.age || a.id.localeCompare(b.id)
  );
}

export function getBrideRequiredValue(state, partnerScenarioId) {
  const tradeYears = getTradeYearsWithFamily(state, partnerScenarioId);
  return Math.max(MIN_BRIDE_VALUE, BASE_BRIDE_VALUE - tradeYears);
}

export function getBridePaymentQuote(state, partnerScenarioId, paymentResource) {
  ensureLivestockState(state);
  const resourceValue = getResourceValue(paymentResource);
  if (!resourceValue) {
    return { ok: false, message: "That resource has no household value." };
  }

  const requiredValue = getBrideRequiredValue(state, partnerScenarioId);
  const amount = Math.ceil(requiredValue / resourceValue);
  const paidValue = amount * resourceValue;

  return {
    ok: true,
    requiredValue,
    paymentResource,
    resourceValue,
    amount,
    paidValue,
    overpayValue: paidValue - requiredValue,
    affordable: (state.stores[paymentResource] ?? 0) >= amount
  };
}

export function getMarriageCandidate(state, partnerScenario) {
  if (!partnerScenario) return null;

  const existingFromFamily = (state?.people ?? []).filter(
    (person) => person.originScenarioId === partnerScenario.id
  ).length;
  const givenName = pickMarriageGivenName(state, partnerScenario, existingFromFamily);
  const surname = pickMarriageSurname(state, partnerScenario, existingFromFamily);

  return {
    givenName,
    surname,
    sex: "F",
    age: 18 + (existingFromFamily % 4),
    originScenarioId: partnerScenario.id
  };
}

export function establishEtxeWithMarriage(
  state,
  residenceId,
  manId,
  partnerScenario,
  paymentResource,
  options = {}
) {
  const residence = state.residences.find((entry) => entry.id === residenceId);
  if (!residence) return { ok: false, message: "Etxe not found." };
  if (residence.opened) return { ok: false, message: "That etxe is already open." };

  const man = getLivingPeople(state).find((person) => person.id === manId);
  const founderCheck = validateEtxeFounder(man);
  if (!founderCheck.ok) {
    return {
      ok: false,
      message: founderCheck.message
    };
  }

  if (!partnerScenario || partnerScenario.id === state.scenarioId) {
    return { ok: false, message: "Choose another family for the marriage." };
  }

  const bride = options.spouseCandidate ?? getMarriageCandidate(state, partnerScenario);
  if (!isEligibleFoundingSpouse(bride)) {
    return {
      ok: false,
      message: "The founding spouse for a new etxe must be an eligible woman."
    };
  }

  const quote = getBridePaymentQuote(state, partnerScenario.id, paymentResource);
  if (!quote.ok) return quote;
  if (!quote.affordable) {
    return {
      ok: false,
      message:
        "Need " +
        quote.amount +
        " " +
        getResourceLabel(paymentResource).toLowerCase() +
        " to meet the required value of " +
        quote.requiredValue +
        "."
    };
  }

  if (paymentResource === "livestock") {
    const removed = removeLivestock(state, quote.amount);
    if (removed.length !== quote.amount) {
      return { ok: false, message: "Not enough livestock to make the marriage payment." };
    }
  } else {
    state.stores[paymentResource] -= quote.amount;
  }

  const paternalResidence =
    state.residences.find((entry) => entry.id === man.residenceId) ?? state.residences[0];
  const paternalArms =
    paternalResidence?.heraldry ??
    createFoundingHeraldry({ id: state.scenarioId, familyName: state.familyName });
  const maternalArms =
    partnerScenario?.residences?.[0]?.heraldry ??
    createFoundingHeraldry(partnerScenario);
  const foundingSeed = fnv1a32(
    `${state.scenarioId}|${residence.id}|${man.id}|${partnerScenario.id}|${state.date.year}`
  );

  man.residenceId = residence.id;
  man.headOfResidenceId = residence.id;

  const woman = {
    id: "p" + state.counters.person++,
    givenName: bride.givenName,
    surname: bride.surname,
    surnames: getPersonSurnames(bride),
    sex: "F",
    age: bride.age,
    role: "family",
    occupation: "Unassigned",
    alive: true,
    residenceId: residence.id,
    headOfResidenceId: residence.id,
    spouseId: man.id,
    originScenarioId: partnerScenario.id
  };

  man.spouseId = woman.id;
  woman.bornYear = Math.max(1000, state.date.year - woman.age);
  state.people.push(woman);
  woman.occupation = "Auto";
  woman.lastNonBuilderOccupation = "Auto";
  recordOccupationSpell(state, woman, "Auto");

  residence.opened = true;
  residence.openedYear = state.date.year;
  residence.headPersonIds = [man.id, woman.id];
  residence.originMarriageScenarioId = partnerScenario.id;
  residence.name = man.surname + " " + woman.surname;
  residence.heraldry = deriveChildHeraldry(
    {
      id: paternalResidence?.id ?? state.scenarioId,
      familyName: paternalResidence?.name ?? state.familyName,
      arms: paternalArms
    },
    {
      id: partnerScenario.id,
      familyName: partnerScenario.familyName,
      arms: maternalArms
    },
    foundingSeed,
    { familyName: residence.name, foundedYear: state.date.year }
  );

  const overpayText =
    quote.overpayValue > 0
      ? " " + quote.paidValue + " value was paid because the exact value could not be matched."
      : "";

  const message =
    residence.name +
    " opened with " +
    man.givenName +
    " " +
    man.surname +
    " and " +
    woman.givenName +
    " " +
    woman.surname +
    ". Paid " +
    quote.amount +
    " " +
    getResourceLabel(paymentResource).toLowerCase() +
    " for a required marriage value of " +
    quote.requiredValue +
    "." +
    overpayText;

  state.history.push({
    year: state.date.year,
    season: state.date.seasonIndex,
    text: message
  });
  recordChronicleEvent(state, {
    category: "marriage",
    residenceId: residence.id,
    personIds: [man.id, woman.id],
    text: message
  });

  return {
    ok: true,
    message,
    residence,
    man,
    woman,
    quote
  };
}

export const MAX_SUCCESSION_RELOCATIONS = 2;

function isResidentUnemployedForSuccession(state, person) {
  if (!person || !canWork(person)) return false;
  if (person.occupation === "Unassigned") return true;
  const demand = getLocalOccupationDemand(state, person.residenceId, {
    allowBuilder: true
  });
  if (person.occupation === "Auto") {
    return !demand.some((entry) => entry.free > 0);
  }
  const matching = demand.find((entry) => entry.occupation === person.occupation);
  return !matching || matching.demand <= 0;
}

function describeWorkImpactForDestination(state, person, destResidence, wasUnemployed) {
  const destDemand = getLocalOccupationDemand(state, destResidence.id, {
    allowBuilder: true,
    excludePersonId: person.id
  });
  const matchingCurrent = destDemand.find((entry) => entry.occupation === person.occupation);
  const topOpen = [...destDemand]
    .filter((entry) => entry.free > 0)
    .sort((a, b) => b.free - a.free)[0];

  if (wasUnemployed) {
    return topOpen
      ? `Unemployed → open ${topOpen.occupation} role at ${destResidence.name}`
      : `Unemployed → moves to ${destResidence.name}`;
  }
  if (matchingCurrent && matchingCurrent.demand > 0) {
    return `${person.occupation} → keeps ${person.occupation} work near ${destResidence.name}`;
  }
  return topOpen
    ? `${person.occupation} leaves origin role → ${topOpen.occupation} open at ${destResidence.name}`
    : `${person.occupation} leaves origin role (no open ${person.occupation} slot at ${destResidence.name})`;
}

export function planSuccessionRelocations(
  state,
  residenceId,
  manId,
  slotsNeeded = 1
) {
  const residence = (state?.residences ?? []).find((entry) => entry.id === residenceId);
  if (!residence || !residence.opened) {
    return { ok: false, overflow: 0, moves: [], reason: "Target etxe is not open for succession." };
  }

  const currentResidents = getResidencePopulation(state, residence.id);
  const capacity = getResidenceCapacity(residence);
  const overflow = Math.max(0, currentResidents + slotsNeeded - capacity);
  if (overflow === 0) {
    return {
      ok: true,
      overflow: 0,
      moves: [],
      usedEmployedFallback: false,
      reason: ""
    };
  }
  if (overflow > MAX_SUCCESSION_RELOCATIONS) {
    return {
      ok: false,
      overflow,
      moves: [],
      usedEmployedFallback: false,
      reason: `Cannot arrange succession for ${residence.name}: needs ${overflow} places freed, but at most ${MAX_SUCCESSION_RELOCATIONS} residents can be relocated.`
    };
  }

  const excludedIds = new Set([manId, ...(residence.headPersonIds ?? [])]);
  const livingInEtxe = getLivingPeople(state).filter(
    (person) => person.residenceId === residence.id
  );
  const candidates = livingInEtxe
    .filter((person) => canWork(person) && !excludedIds.has(person.id))
    .map((person) => ({
      person,
      unemployed: isResidentUnemployedForSuccession(state, person)
    }))
    .sort(
      (a, b) =>
        Number(b.unemployed) - Number(a.unemployed) ||
        a.person.age - b.person.age ||
        String(a.person.id).localeCompare(String(b.person.id))
    );

  if (candidates.length < overflow) {
    const detail =
      candidates.length === 0
        ? "only children or succession participants live here"
        : `only ${candidates.length} eligible working-age resident can move`;
    return {
      ok: false,
      overflow,
      moves: [],
      usedEmployedFallback: false,
      reason: `No room in ${residence.name} (${currentResidents}/${capacity}) to free ${overflow} place${overflow === 1 ? "" : "s"}: ${detail}.`
    };
  }

  const destinationSlots = (state?.residences ?? [])
    .filter((entry) => entry.opened && entry.id !== residence.id)
    .map((entry) => ({
      residence: entry,
      freePlaces: Math.max(0, getResidenceCapacity(entry) - getResidencePopulation(state, entry.id)),
      distanceKm: haversineKm(residence.coords, entry.coords)
    }))
    .filter((entry) => entry.freePlaces > 0);

  const totalFreeDestinations = destinationSlots.reduce((sum, entry) => sum + entry.freePlaces, 0);
  if (totalFreeDestinations < overflow) {
    return {
      ok: false,
      overflow,
      moves: [],
      usedEmployedFallback: false,
      reason: `No room in ${residence.name} (${currentResidents}/${capacity}): other opened etxeak lack ${overflow} free residential place${overflow === 1 ? "" : "s"}.`
    };
  }

  const chosen = candidates.slice(0, overflow);
  const moves = [];
  for (const item of chosen) {
    destinationSlots.sort(
      (a, b) =>
        b.freePlaces - a.freePlaces ||
        a.distanceKm - b.distanceKm ||
        String(a.residence.id).localeCompare(String(b.residence.id))
    );
    const dest = destinationSlots.find((entry) => entry.freePlaces > 0);
    if (!dest) {
      return {
        ok: false,
        overflow,
        moves: [],
        usedEmployedFallback: false,
        reason: `Other opened etxeak do not have enough free capacity to receive ${overflow} resident${overflow === 1 ? "" : "s"}.`
      };
    }
    dest.freePlaces -= 1;
    moves.push({
      personId: item.person.id,
      personName: `${item.person.givenName} ${item.person.surname}`,
      age: item.person.age,
      fromResidenceId: residence.id,
      fromResidenceName: residence.name,
      toResidenceId: dest.residence.id,
      toResidenceName: dest.residence.name,
      wasUnemployed: item.unemployed,
      occupation: item.person.occupation,
      workImpact: describeWorkImpactForDestination(
        state,
        item.person,
        dest.residence,
        item.unemployed
      )
    });
  }

  const unemployedMoved = moves.filter((m) => m.wasUnemployed).length;
  const employedFallbackCount = moves.length - unemployedMoved;
  return {
    ok: true,
    overflow,
    moves,
    unemployedMoved,
    employedFallbackCount,
    usedEmployedFallback: employedFallbackCount > 0,
    reason: ""
  };
}

export function inheritEtxeWithMarriage(
  state,
  residenceId,
  manId,
  partnerScenario,
  paymentResource,
  options = {}
) {
  const residence = state.residences.find((entry) => entry.id === residenceId);
  if (!residence) return { ok: false, message: "Etxe not found." };
  if (!residence.opened) return { ok: false, message: "That etxe has not been opened yet." };
  if (!isEtxeInheritable(state, residence)) {
    return { ok: false, message: `${residence.name} already has an active father and mother.` };
  }

  const man = getLivingPeople(state).find((person) => person.id === manId);
  const founderCheck = validateEtxeFounder(man);
  if (!founderCheck.ok) {
    return {
      ok: false,
      message: founderCheck.message
    };
  }

  if (!partnerScenario || partnerScenario.id === state.scenarioId) {
    return { ok: false, message: "Choose another family for the marriage." };
  }

  const bride = options.spouseCandidate ?? getMarriageCandidate(state, partnerScenario);
  if (!isEligibleFoundingSpouse(bride)) {
    return {
      ok: false,
      message: "The spouse for inheriting an etxe must be an eligible woman."
    };
  }

  const slotsNeeded = man.residenceId === residence.id ? 1 : 2;
  const relocationPlan = planSuccessionRelocations(
    state,
    residence.id,
    man.id,
    slotsNeeded
  );
  if (!relocationPlan.ok) {
    return {
      ok: false,
      message: relocationPlan.reason,
      relocationPlan
    };
  }

  const quote = getBridePaymentQuote(state, partnerScenario.id, paymentResource);
  if (!quote.ok) return quote;
  if (!quote.affordable) {
    return {
      ok: false,
      message:
        "Need " +
        quote.amount +
        " " +
        getResourceLabel(paymentResource).toLowerCase() +
        " to meet the required value of " +
        quote.requiredValue +
        "."
    };
  }

  if (paymentResource === "livestock") {
    const removed = removeLivestock(state, quote.amount);
    if (removed.length !== quote.amount) {
      return { ok: false, message: "Not enough livestock to make the marriage payment." };
    }
  } else {
    state.stores[paymentResource] -= quote.amount;
  }

  for (const move of relocationPlan.moves) {
    const mover = state.people.find((person) => person.id === move.personId);
    if (!mover || !mover.alive) continue;
    mover.residenceId = move.toResidenceId;
    const moveText = `${move.personName} moved from ${move.fromResidenceName} to ${move.toResidenceName} to make room for ${man.givenName} ${man.surname}'s succession (${move.workImpact}).`;
    state.history.push({
      year: state.date.year,
      season: state.date.seasonIndex,
      text: moveText
    });
    recordChronicleEvent(state, {
      category: "move",
      personIds: [mover.id],
      residenceId: move.toResidenceId,
      text: moveText
    });
  }

  if (Array.isArray(residence.headPersonIds) && residence.headPersonIds.length > 0) {
    residence.pastHeadCouples ??= [];
    residence.pastHeadCouples.push({
      headPersonIds: [...residence.headPersonIds],
      endedYear: state.date.year
    });
  }

  for (const person of state.people) {
    if (person.headOfResidenceId === residence.id) {
      person.headOfResidenceId = null;
    }
  }

  man.residenceId = residence.id;
  man.headOfResidenceId = residence.id;

  const woman = {
    id: "p" + state.counters.person++,
    givenName: bride.givenName,
    surname: bride.surname,
    surnames: getPersonSurnames(bride),
    sex: "F",
    age: bride.age,
    bornYear: Math.max(1000, state.date.year - bride.age),
    role: "family",
    occupation: "Unassigned",
    alive: true,
    residenceId: residence.id,
    headOfResidenceId: residence.id,
    spouseId: man.id,
    originScenarioId: partnerScenario.id
  };

  man.spouseId = woman.id;
  state.people.push(woman);
  woman.occupation = "Auto";
  woman.lastNonBuilderOccupation = "Auto";
  recordOccupationSpell(state, woman, "Auto");

  residence.headPersonIds = [man.id, woman.id];
  residence.generation = (residence.generation ?? 1) + 1;
  residence.inheritedYear = state.date.year;

  const overpayText =
    quote.overpayValue > 0
      ? " " + quote.paidValue + " value was paid because the exact value could not be matched."
      : "";

  const message =
    man.givenName +
    " " +
    man.surname +
    " inherited " +
    residence.name +
    " and married " +
    woman.givenName +
    " " +
    woman.surname +
    ". Paid " +
    quote.amount +
    " " +
    getResourceLabel(paymentResource).toLowerCase() +
    " for a required marriage value of " +
    quote.requiredValue +
    "." +
    overpayText;

  state.history.push({
    year: state.date.year,
    season: state.date.seasonIndex,
    text: message
  });
  recordChronicleEvent(state, {
    category: "marriage",
    residenceId: residence.id,
    personIds: [man.id, woman.id],
    text: message
  });

  if (relocationPlan.moves.length > 0) {
    syncWorkersAfterStructureChange(state);
  }

  return {
    ok: true,
    message,
    residence,
    man,
    woman,
    quote,
    relocations: relocationPlan.moves
  };
}

export function establishUrbanHouseholdMarriage(
  state,
  residenceId,
  householdId,
  manId,
  partnerScenario,
  paymentResource,
  options = {}
) {
  const residence = (state?.residences ?? []).find((entry) => entry.id === residenceId);
  const tier = getResidenceTier(residence);
  if (!residence || residence.opened === false || (tier !== "herri" && tier !== "hiri")) {
    return { ok: false, message: "Choose an opened Herri or Hiri for an urban household marriage." };
  }

  const man = getLivingPeople(state).find((person) => person.id === manId);
  const founderCheck = validateEtxeFounder(man);
  if (!founderCheck.ok) {
    return { ok: false, message: founderCheck.message };
  }

  if (!partnerScenario || partnerScenario.id === state.scenarioId) {
    return { ok: false, message: "Choose another family for the marriage." };
  }

  const bride = options.spouseCandidate ?? getMarriageCandidate(state, partnerScenario);
  if (!isEligibleFoundingSpouse(bride)) {
    return { ok: false, message: "The spouse for a household marriage must be an eligible woman." };
  }

  ensureSettlementHouseholds(state, residence);
  residence.households ??= [];
  const cap = getSettlementHouseholdCap(residence);
  let household = householdId
    ? residence.households.find((hh) => hh.id === householdId) ?? null
    : null;
  if (householdId && !household) {
    return { ok: false, message: "Target household was not found in this settlement." };
  }
  if (household && (household.headPersonIds?.length ?? 0) >= 2) {
    return { ok: false, message: `${household.name} already has a couple. Use inheritance if succession is needed.` };
  }
  if (!household) {
    const activeCount = residence.households.filter((hh) => {
      const st = getUrbanHouseholdStatus(state, residence, hh);
      return st.status !== "vacant";
    }).length;
    if (activeCount >= cap) {
      return { ok: false, message: `${residence.name} has reached its household cap (${cap}).` };
    }
  }

  const slotsNeeded = man.residenceId === residence.id ? 1 : 2;
  const currentPop = getResidencePopulation(state, residence.id);
  const resCap = getResidenceCapacity(residence);
  if (currentPop + slotsNeeded > resCap) {
    return {
      ok: false,
      message: `No room in ${residence.name} (${currentPop}/${resCap}) for ${slotsNeeded === 2 ? "the couple" : "the incoming spouse"}.`
    };
  }

  const quote = getBridePaymentQuote(state, partnerScenario.id, paymentResource);
  if (!quote.ok) return quote;
  if (!quote.affordable) {
    return {
      ok: false,
      message: `Need ${quote.amount} ${getResourceLabel(paymentResource).toLowerCase()} to meet the required value of ${quote.requiredValue}.`
    };
  }

  if (paymentResource === "livestock") {
    const removed = removeLivestock(state, quote.amount);
    if (removed.length !== quote.amount) {
      return { ok: false, message: "Not enough livestock to make the marriage payment." };
    }
  } else {
    state.stores[paymentResource] -= quote.amount;
  }

  const originResidence =
    man.residenceId && man.residenceId !== residence.id
      ? (state.residences ?? []).find((entry) => entry.id === man.residenceId)
      : null;

  if (!household) {
    const used = new Set(residence.households.map((hh) => hh.id));
    let seq = residence.households.length + 1;
    while (used.has(`hh-${residence.id}-${seq}`)) seq += 1;
    household = {
      id: `hh-${residence.id}-${seq}`,
      name: `${man.surname} ${bride.surname}`,
      foundedYear: state.date.year,
      headPersonIds: [],
      pastHeadCouples: [],
      generation: 1,
      originMarriageScenarioId: partnerScenario.id
    };
    residence.households.push(household);
  }

  man.residenceId = residence.id;
  man.householdId = household.id;
  man.headOfHouseholdId = household.id;

  const woman = {
    id: "p" + state.counters.person++,
    givenName: bride.givenName,
    surname: bride.surname,
    surnames: getPersonSurnames(bride),
    sex: "F",
    age: bride.age,
    bornYear: Math.max(1000, state.date.year - bride.age),
    role: "family",
    occupation: "Auto",
    lastNonBuilderOccupation: "Auto",
    alive: true,
    residenceId: residence.id,
    householdId: household.id,
    headOfHouseholdId: household.id,
    spouseId: man.id,
    originScenarioId: partnerScenario.id
  };
  man.spouseId = woman.id;
  state.people.push(woman);
  recordOccupationSpell(state, woman, "Auto");

  household.name = `${man.surname} ${woman.surname}`;
  household.headPersonIds = [man.id, woman.id];
  household.originMarriageScenarioId = partnerScenario.id;
  household.foundedYear = household.foundedYear ?? state.date.year;
  household.generation = household.generation ?? 1;

  if (originResidence && (getResidenceTier(originResidence) === "herri" || getResidenceTier(originResidence) === "hiri")) {
    ensureSettlementHouseholds(state, originResidence);
  }
  ensureSettlementHouseholds(state, residence);

  const overpayText =
    quote.overpayValue > 0
      ? ` ${quote.paidValue} value was paid because the exact value could not be matched.`
      : "";
  const message =
    `${household.name} formed in ${residence.name} with ${man.givenName} ${man.surname} and ${woman.givenName} ${woman.surname}. ` +
    `Paid ${quote.amount} ${getResourceLabel(paymentResource).toLowerCase()} for a required marriage value of ${quote.requiredValue}.${overpayText}`;

  state.history.push({ year: state.date.year, season: state.date.seasonIndex, text: message });
  recordChronicleEvent(state, {
    category: "marriage",
    residenceId: residence.id,
    personIds: [man.id, woman.id],
    text: message
  });
  syncWorkersAfterStructureChange(state);

  return { ok: true, message, residence, household, man, woman, quote };
}

export function inheritUrbanHouseholdWithMarriage(
  state,
  residenceId,
  householdId,
  manId,
  partnerScenario,
  paymentResource,
  options = {}
) {
  const residence = (state?.residences ?? []).find((entry) => entry.id === residenceId);
  const tier = getResidenceTier(residence);
  if (!residence || residence.opened === false || (tier !== "herri" && tier !== "hiri")) {
    return { ok: false, message: "Choose an opened Herri or Hiri for urban household succession." };
  }

  ensureSettlementHouseholds(state, residence);
  const household = (residence.households ?? []).find((hh) => hh.id === householdId);
  if (!household) {
    return { ok: false, message: "Household not found in this settlement." };
  }
  const hhStatus = getUrbanHouseholdStatus(state, residence, household);
  if (hhStatus.status !== "needs_succession" && hhStatus.status !== "vacant") {
    return { ok: false, message: `${household.name} already has an active parent couple.` };
  }

  const man = getLivingPeople(state).find((person) => person.id === manId);
  const founderCheck = validateEtxeFounder(man);
  if (!founderCheck.ok) {
    return { ok: false, message: founderCheck.message };
  }

  if (!partnerScenario || partnerScenario.id === state.scenarioId) {
    return { ok: false, message: "Choose another family for the marriage." };
  }

  const bride = options.spouseCandidate ?? getMarriageCandidate(state, partnerScenario);
  if (!isEligibleFoundingSpouse(bride)) {
    return { ok: false, message: "The spouse for inheriting a household must be an eligible woman." };
  }

  const slotsNeeded = man.residenceId === residence.id ? 1 : 2;
  const currentPop = getResidencePopulation(state, residence.id);
  const resCap = getResidenceCapacity(residence);
  if (currentPop + slotsNeeded > resCap) {
    return {
      ok: false,
      message: `No room in ${residence.name} (${currentPop}/${resCap}) for ${household.name}'s succession.`
    };
  }

  const quote = getBridePaymentQuote(state, partnerScenario.id, paymentResource);
  if (!quote.ok) return quote;
  if (!quote.affordable) {
    return {
      ok: false,
      message: `Need ${quote.amount} ${getResourceLabel(paymentResource).toLowerCase()} to meet the required value of ${quote.requiredValue}.`
    };
  }

  if (paymentResource === "livestock") {
    const removed = removeLivestock(state, quote.amount);
    if (removed.length !== quote.amount) {
      return { ok: false, message: "Not enough livestock to make the marriage payment." };
    }
  } else {
    state.stores[paymentResource] -= quote.amount;
  }

  const originResidence =
    man.residenceId && man.residenceId !== residence.id
      ? (state.residences ?? []).find((entry) => entry.id === man.residenceId)
      : null;

  if (Array.isArray(household.headPersonIds) && household.headPersonIds.length > 0) {
    household.pastHeadCouples ??= [];
    household.pastHeadCouples.push({
      headPersonIds: [...household.headPersonIds],
      endedYear: state.date.year
    });
  }
  for (const person of state.people ?? []) {
    if (person.headOfHouseholdId === household.id) {
      person.headOfHouseholdId = null;
    }
  }

  man.residenceId = residence.id;
  man.householdId = household.id;
  man.headOfHouseholdId = household.id;

  const woman = {
    id: "p" + state.counters.person++,
    givenName: bride.givenName,
    surname: bride.surname,
    surnames: getPersonSurnames(bride),
    sex: "F",
    age: bride.age,
    bornYear: Math.max(1000, state.date.year - bride.age),
    role: "family",
    occupation: "Auto",
    lastNonBuilderOccupation: "Auto",
    alive: true,
    residenceId: residence.id,
    householdId: household.id,
    headOfHouseholdId: household.id,
    spouseId: man.id,
    originScenarioId: partnerScenario.id
  };
  man.spouseId = woman.id;
  state.people.push(woman);
  recordOccupationSpell(state, woman, "Auto");

  household.headPersonIds = [man.id, woman.id];
  household.generation = (household.generation ?? 1) + 1;
  household.inheritedYear = state.date.year;

  if (originResidence && (getResidenceTier(originResidence) === "herri" || getResidenceTier(originResidence) === "hiri")) {
    ensureSettlementHouseholds(state, originResidence);
  }
  ensureSettlementHouseholds(state, residence);

  const overpayText =
    quote.overpayValue > 0
      ? ` ${quote.paidValue} value was paid because the exact value could not be matched.`
      : "";
  const message =
    `${man.givenName} ${man.surname} inherited ${household.name} in ${residence.name} and married ${woman.givenName} ${woman.surname}. ` +
    `Paid ${quote.amount} ${getResourceLabel(paymentResource).toLowerCase()} for a required marriage value of ${quote.requiredValue}.${overpayText}`;

  state.history.push({ year: state.date.year, season: state.date.seasonIndex, text: message });
  recordChronicleEvent(state, {
    category: "marriage",
    residenceId: residence.id,
    personIds: [man.id, woman.id],
    text: message
  });
  syncWorkersAfterStructureChange(state);

  return { ok: true, message, residence, household, man, woman, quote };
}

export function getMarriagePaymentResources() {
  return TRADEABLE_RESOURCES.filter((resource) => RESOURCE_VALUES[resource]);
}

export function getMarriageOptions(state, partnerScenarios = []) {
  if (!state) return [];

  const resources = getMarriagePaymentResources();
  const options = [];

  for (const partner of partnerScenarios ?? []) {
    if (!partner || partner.id === state.scenarioId) continue;

    const candidate = getMarriageCandidate(state, partner);
    if (!isEligibleFoundingSpouse(candidate)) continue;

    const tradeYears = getTradeYearsWithFamily(state, partner.id);
    const requiredValue = getBrideRequiredValue(state, partner.id);
    const distanceKm = getTradeDistanceKm(state, partner);

    const paymentQuotes = resources.map((resource) => ({
      resource,
      label: getResourceLabel(resource),
      available: state.stores?.[resource] ?? 0,
      ...getBridePaymentQuote(state, partner.id, resource)
    }));

    const affordable = paymentQuotes.some((quote) => quote.ok && quote.affordable);
    const defaultPaymentResource =
      paymentQuotes.find((quote) => quote.ok && quote.affordable && quote.overpayValue === 0)?.resource ??
      paymentQuotes.find((quote) => quote.ok && quote.affordable)?.resource ??
      paymentQuotes[0]?.resource ??
      "food";

    options.push({
      partner,
      candidate,
      tradeYears,
      requiredValue,
      distanceKm,
      paymentQuotes,
      affordable,
      defaultPaymentResource
    });
  }

  options.sort(
    (a, b) =>
      a.requiredValue - b.requiredValue ||
      a.distanceKm - b.distanceKm ||
      a.partner.familyName.localeCompare(b.partner.familyName)
  );

  return options;
}

export function getEtxeHouseholdSummary(state, residenceId) {
  const residence = state.residences.find((entry) => entry.id === residenceId);
  if (!residence) return null;

  const living = getLivingPeople(state);
  const headOrder = new Map((residence.headPersonIds ?? []).map((id, index) => [id, index]));
  const residents = living
    .filter((person) => person.residenceId === residence.id)
    .sort((a, b) => {
      const aHead = a.headOfResidenceId === residence.id ? 0 : 1;
      const bHead = b.headOfResidenceId === residence.id ? 0 : 1;
      if (aHead !== bHead) return aHead - bHead;
      const aIdx = headOrder.get(a.id) ?? 999;
      const bIdx = headOrder.get(b.id) ?? 999;
      if (aIdx !== bIdx) return aIdx - bIdx;
      return b.age - a.age || a.id.localeCompare(b.id);
    });

  const heads = (residence.headPersonIds ?? [])
    .map((personId) => living.find((person) => person.id === personId))
    .filter(Boolean);

  const status = getEtxeParentCoupleStatus(state, residence);
  return {
    residence,
    residents,
    heads,
    capacity: residence.capacity ?? ETXE_CAPACITY,
    population: residents.length,
    opened: Boolean(residence.opened),
    inheritable: status.inheritable,
    inheritanceReason: status.reason,
    inheritanceShortReason: status.shortReason,
    generation: residence.generation ?? 1
  };
}

export function getFamilyEtxeSummaries(state) {
  return (state?.residences ?? [])
    .map((residence) => getEtxeHouseholdSummary(state, residence.id))
    .filter(Boolean);
}
