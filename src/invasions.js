// Pure-domain Era 3-4 conflict system (#17): outside invasions with visible headcount
// and lead time, Soldier/Militia defense, optional neighbor aid, and nonlinear Lanchester
// casualty curves affecting real persistent people. Zero DOM or Leaflet dependencies.

import { isFeatureUnlocked } from "./eras.js";
import { getTradeYearsWithFamily } from "./commerce.js";

export const INVASION_LEAD_SEASONS = 3;
export const NEIGHBOR_AID_FIGHTERS = 2;

export function ensureInvasionState(state) {
  if (!state) return null;
  state.invasions ??= {
    active: null,
    history: [],
    nextCheckYear: 1265,
    era3SeasonsElapsed: 0,
    mobilizedPersonIds: []
  };
  if (!Array.isArray(state.invasions.history)) state.invasions.history = [];
  if (!Array.isArray(state.invasions.mobilizedPersonIds)) state.invasions.mobilizedPersonIds = [];
  state.invasions.nextCheckYear ??= 1265;
  state.invasions.era3SeasonsElapsed = Math.max(0, Math.trunc(state.invasions.era3SeasonsElapsed ?? 0));
  state.counters ??= {};
  state.counters.invasion ??= state.invasions.history.length + (state.invasions.active ? 1 : 0) + 1;
  return state.invasions;
}

export function computeDefenderLossFraction(defenders, attackers) {
  if (attackers <= 0) return 0;
  if (defenders <= 0) return 1;
  const ratio = defenders / attackers;
  if (ratio >= 2) {
    return Math.min(0.15, Number((0.45 / (ratio * ratio)).toFixed(3)));
  }
  if (ratio >= 1) {
    return Number((0.50 / (ratio * ratio)).toFixed(3));
  }
  return Math.min(0.90, Number((0.50 + (1 - ratio) * 0.40).toFixed(3)));
}

export function getDefenseReadiness(state) {
  ensureInvasionState(state);
  const active = state?.invasions?.active ?? null;
  const soldiers = (state?.people ?? []).filter(
    (person) => person && person.alive && person.age >= 12 && person.occupation === "Soldier"
  );
  const eligibleMilitiaCandidates = (state?.people ?? []).filter(
    (person) =>
      person &&
      person.alive &&
      person.age >= 12 &&
      person.occupation !== "Soldier" &&
      person.role !== "head" &&
      !person.headOfResidenceId
  );
  const soldierCount = soldiers.length;
  const neighborAidCount = Math.max(0, Math.trunc(active?.neighborAidCount ?? 0));
  const totalDefenders = soldierCount + neighborAidCount;
  const attackerCount = Math.max(0, Math.trunc(active?.attackerCount ?? 0));
  const projectedDefenderLossFraction =
    attackerCount > 0 ? computeDefenderLossFraction(totalDefenders, attackerCount) : 0;

  return {
    active,
    soldiers,
    soldierCount,
    neighborAidCount,
    totalDefenders,
    attackerCount,
    ratio: attackerCount > 0 ? totalDefenders / attackerCount : 1,
    projectedDefenderLossFraction,
    eligibleMilitiaCandidates
  };
}

export function announceInvasion(
  state,
  { attackerCount = 4, leadSeasons = INVASION_LEAD_SEASONS, label = "Hostile border company", targetResidenceId = null } = {}
) {
  if (!state) return { ok: false, message: "No active campaign." };
  ensureInvasionState(state);
  if (!isFeatureUnlocked(state, "invasions")) {
    return { ok: false, message: "Outside invasions begin in Era 3 (1260+)." };
  }
  if (state.invasions.active) {
    return { ok: false, message: "An invasion is already advancing toward your lands." };
  }

  const openedResidences = (state.residences ?? []).filter((r) => r && r.opened !== false);
  const target =
    (targetResidenceId && openedResidences.find((r) => r.id === targetResidenceId)) ||
    openedResidences[0] ||
    state.residences?.[0];

  if (!target) {
    return { ok: false, message: "No settlement target found." };
  }

  const seq = state.counters.invasion++;
  const invasion = {
    id: `inv-${seq}`,
    label,
    attackerCount: Math.max(1, Math.trunc(attackerCount)),
    seasonsRemaining: Math.max(1, Math.trunc(leadSeasons)),
    totalLeadSeasons: Math.max(1, Math.trunc(leadSeasons)),
    announcedYear: state.date.year,
    targetResidenceId: target.id,
    targetName: target.name,
    neighborAidCount: 0,
    neighborAidFamilies: []
  };
  state.invasions.active = invasion;
  state.invasions.nextCheckYear = state.date.year + 10;

  return {
    ok: true,
    invasion,
    message: `Scouts spot ${invasion.label} (${invasion.attackerCount} fighters) marching on ${invasion.targetName} — arrives in ${invasion.seasonsRemaining} seasons.`
  };
}

export function mobilizeMilitia(state, maxCount = null) {
  if (!state) return { ok: false, mobilizedCount: 0, message: "No active campaign." };
  ensureInvasionState(state);
  if (!isFeatureUnlocked(state, "invasions")) {
    return { ok: false, mobilizedCount: 0, message: "Militia mobilization unlocks in Era 3 (1260+)." };
  }

  const readiness = getDefenseReadiness(state);
  const candidates = readiness.eligibleMilitiaCandidates;
  if (candidates.length === 0) {
    return {
      ok: false,
      mobilizedCount: 0,
      message: "No additional non-head working-age adults available to muster as Militia."
    };
  }

  const limit = maxCount == null ? candidates.length : Math.max(1, Math.trunc(maxCount));
  const picked = candidates.slice(0, limit);
  for (const person of picked) {
    person.preMilitiaOccupation = person.occupation;
    person.occupation = "Soldier";
    if (!state.invasions.mobilizedPersonIds.includes(person.id)) {
      state.invasions.mobilizedPersonIds.push(person.id);
    }
  }

  return {
    ok: true,
    mobilizedCount: picked.length,
    message: `Mustered ${picked.length} militia fighter${picked.length === 1 ? "" : "s"} as Soldiers.`
  };
}

export function demobilizeMilitia(state) {
  if (!state?.invasions?.mobilizedPersonIds?.length) return 0;
  let restored = 0;
  const personById = new Map((state.people ?? []).map((p) => [p.id, p]));
  for (const personId of state.invasions.mobilizedPersonIds) {
    const person = personById.get(personId);
    if (person && person.alive && person.occupation === "Soldier") {
      person.occupation = person.preMilitiaOccupation ?? "Auto";
      delete person.preMilitiaOccupation;
      restored += 1;
    }
  }
  state.invasions.mobilizedPersonIds = [];
  return restored;
}

export function requestNeighborDefenseAid(state, partnerScenario) {
  if (!state || !partnerScenario?.id) {
    return { ok: false, message: "Select a neighboring family to request aid." };
  }
  ensureInvasionState(state);
  const active = state.invasions.active;
  if (!active) {
    return { ok: false, message: "No active invasion warning requires allied aid." };
  }
  if (active.neighborAidFamilies.includes(partnerScenario.id)) {
    return { ok: false, message: `${partnerScenario.familyName} already pledged fighters for this clash.` };
  }
  const tradeYears = getTradeYearsWithFamily(state, partnerScenario.id);
  if (tradeYears < 1) {
    return {
      ok: false,
      message: `${partnerScenario.familyName} requires at least 1 prior trade year before sending defense aid.`
    };
  }

  active.neighborAidFamilies.push(partnerScenario.id);
  active.neighborAidCount += NEIGHBOR_AID_FIGHTERS;
  return {
    ok: true,
    addedDefenders: NEIGHBOR_AID_FIGHTERS,
    message: `${partnerScenario.familyName} sent +${NEIGHBOR_AID_FIGHTERS} allied defenders against ${active.label}.`
  };
}

export function resolveInvasionSeason(state, messages = [], { onEvent = null, allowRandomInvasion = true } = {}) {
  if (!state) return { active: null, battle: null };
  ensureInvasionState(state);
  if (!isFeatureUnlocked(state, "invasions")) {
    return { active: null, battle: null };
  }

  state.invasions.era3SeasonsElapsed += 1;
  const seasonIndex = state.date?.seasonIndex ?? 0;

  if (
    !state.invasions.active &&
    allowRandomInvasion &&
    seasonIndex === 0 &&
    state.invasions.era3SeasonsElapsed >= 8 &&
    state.date.year >= state.invasions.nextCheckYear
  ) {
    const roll = ((state.rngState ?? 1) >>> 0) % 5;
    const strength = 3 + roll; // 3..7 visible enemy headcount
    const res = announceInvasion(state, {
      attackerCount: strength,
      leadSeasons: INVASION_LEAD_SEASONS,
      label: strength >= 6 ? "Castilian frontier column" : "Border raiding company"
    });
    if (res.ok) {
      messages.push(res.message);
      onEvent?.(res.message, res.invasion);
    }
    return { active: state.invasions.active, battle: null };
  }

  const active = state.invasions.active;
  if (!active) return { active: null, battle: null };

  active.seasonsRemaining -= 1;
  if (active.seasonsRemaining > 0) {
    messages.push(
      `⚔️ ${active.label} (${active.attackerCount} raiders) advances on ${active.targetName}: ${active.seasonsRemaining} season${active.seasonsRemaining === 1 ? "" : "s"} until clash.`
    );
    return { active, battle: null };
  }

  const readiness = getDefenseReadiness(state);
  const { soldiers, soldierCount, totalDefenders, attackerCount, projectedDefenderLossFraction } = readiness;

  const defenderCasualties =
    soldierCount > 0 ? Math.min(soldierCount, Math.round(soldierCount * projectedDefenderLossFraction)) : 0;
  const victorious = totalDefenders >= attackerCount;
  const attackerCasualties = victorious
    ? attackerCount
    : Math.max(0, Math.min(attackerCount - 1, Math.round(totalDefenders * 0.7)));

  const fallenNames = [];
  const mobilizedSet = new Set(state.invasions.mobilizedPersonIds);
  const casualtyOrder = [...soldiers].sort(
    (a, b) =>
      Number(mobilizedSet.has(b.id)) - Number(mobilizedSet.has(a.id)) ||
      (a.role === "head" ? 1 : 0) - (b.role === "head" ? 1 : 0) ||
      a.age - b.age
  );

  for (let i = 0; i < defenderCasualties; i += 1) {
    const victim = casualtyOrder[i];
    if (!victim) break;
    victim.alive = false;
    victim.deathYear = state.date.year;
    victim.deathCause = "battle";
    fallenNames.push(`${victim.givenName} ${victim.surname}`);
  }

  let raidLoss = { gold: 0, food: 0 };
  if (!victorious) {
    raidLoss.gold = Math.min(state.stores.gold ?? 0, Math.max(2, attackerCount * 2));
    raidLoss.food = Math.min(state.stores.food ?? 0, attackerCount * 3);
    state.stores.gold -= raidLoss.gold;
    state.stores.food -= raidLoss.food;
  } else if (isFeatureUnlocked(state, "renown")) {
    state.stores.renown += 2;
  }

  demobilizeMilitia(state);

  const battle = {
    id: active.id,
    label: active.label,
    year: state.date.year,
    attackerCount,
    defenderCount: totalDefenders,
    attackerCasualties,
    defenderCasualties,
    fallenNames,
    victorious,
    raidLoss
  };
  state.invasions.history.push(battle);
  state.invasions.active = null;

  const outcomeMsg = victorious
    ? `Victory at ${active.targetName}: ${totalDefenders} defenders wiped ${attackerCasualties}/${attackerCount} raiders (defender casualties: ${defenderCasualties}${fallenNames.length ? ` — ${fallenNames.join(", ")}` : ""}).`
    : `Raid at ${active.targetName}: ${attackerCount} raiders overwhelmed ${totalDefenders} defenders (${defenderCasualties} fallen${fallenNames.length ? `: ${fallenNames.join(", ")}` : ""}; lost 💰${raidLoss.gold}, 🌾${raidLoss.food}).`;
  messages.push(outcomeMsg);
  onEvent?.(outcomeMsg, battle);

  return { active: null, battle };
}
