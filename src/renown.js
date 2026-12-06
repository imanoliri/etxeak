// Pure-domain Era 4 Renown system: diplomatic gifts (3/yr cap, diminishing returns,
// net-outflow anti-ping-pong protection) and real historical monument prestige (#71).
// Zero DOM or Leaflet dependencies.

import { isFeatureUnlocked } from "./eras.js";

export const GIFT_ANNUAL_CAP = 3;
export const GIFT_COST_GOLD = 6;
export const GIFT_DIMINISHING_RENOWN = Object.freeze([4, 2, 1]);

export function ensureRenownState(state) {
  if (!state) return null;
  state.stores ??= {};
  state.stores.gold = Math.max(0, Math.trunc(state.stores.gold ?? 0));
  state.stores.renown = Math.max(0, Math.trunc(state.stores.renown ?? 0));

  const year = state.date?.year ?? 1100;
  state.renown ??= {
    giftYear: year,
    giftsThisYear: 0,
    giftsByPartnerThisYear: {},
    netOutflowByPartner: {},
    lastMonumentRenownYear: null
  };

  if (state.renown.giftYear !== year) {
    state.renown.giftYear = year;
    state.renown.giftsThisYear = 0;
    state.renown.giftsByPartnerThisYear = {};
  }
  state.renown.giftsByPartnerThisYear ??= {};
  state.renown.netOutflowByPartner ??= {};
  state.renown.giftsThisYear = Math.max(0, Math.trunc(state.renown.giftsThisYear ?? 0));
  return state.renown;
}

export function recordInboundGiftOffset(state, partnerId, goldValue = GIFT_COST_GOLD) {
  if (!state || !partnerId) return 0;
  const renown = ensureRenownState(state);
  const current = renown.netOutflowByPartner[partnerId] ?? 0;
  renown.netOutflowByPartner[partnerId] = current - Math.max(0, goldValue);
  return renown.netOutflowByPartner[partnerId];
}

export function getGiftPreview(state, partnerId) {
  if (!state) {
    return {
      ok: false,
      remainingCap: 0,
      nextRenown: 0,
      costGold: GIFT_COST_GOLD,
      netOutflowBlocked: false,
      reason: "No active campaign."
    };
  }
  const renown = ensureRenownState(state);
  if (!isFeatureUnlocked(state, "gifts")) {
    return {
      ok: false,
      remainingCap: GIFT_ANNUAL_CAP,
      nextRenown: 0,
      costGold: GIFT_COST_GOLD,
      netOutflowBlocked: false,
      reason: "Diplomatic gifts unlock in Era 4 (1350+)."
    };
  }

  const remainingCap = Math.max(0, GIFT_ANNUAL_CAP - renown.giftsThisYear);
  if (remainingCap <= 0) {
    return {
      ok: false,
      remainingCap: 0,
      nextRenown: 0,
      costGold: GIFT_COST_GOLD,
      netOutflowBlocked: false,
      reason: `Annual diplomatic gift limit reached (${GIFT_ANNUAL_CAP}/${GIFT_ANNUAL_CAP} this year).`
    };
  }

  const netOutflow = renown.netOutflowByPartner[partnerId] ?? 0;
  if (netOutflow < 0) {
    return {
      ok: false,
      remainingCap,
      nextRenown: 0,
      costGold: GIFT_COST_GOLD,
      netOutflowBlocked: true,
      reason: "Reciprocal gift loop detected (negative net outflow) — yields 0 Renown."
    };
  }

  const countThisYear = Math.max(0, Math.trunc(renown.giftsByPartnerThisYear[partnerId] ?? 0));
  const nextRenown = GIFT_DIMINISHING_RENOWN[countThisYear] ?? 1;

  if ((state.stores?.gold ?? 0) < GIFT_COST_GOLD) {
    return {
      ok: false,
      remainingCap,
      nextRenown,
      costGold: GIFT_COST_GOLD,
      netOutflowBlocked: false,
      reason: `Need 💰${GIFT_COST_GOLD} gold to send a diplomatic gift.`
    };
  }

  return {
    ok: true,
    remainingCap,
    nextRenown,
    costGold: GIFT_COST_GOLD,
    netOutflowBlocked: false,
    reason: `Ready: 💰${GIFT_COST_GOLD} -> ⭐+${nextRenown} Renown (${remainingCap}/${GIFT_ANNUAL_CAP} left this year).`
  };
}

export function sendGiftToFamily(state, partnerScenario) {
  if (!state || !partnerScenario?.id) {
    return { ok: false, renownGained: 0, message: "Select another family first." };
  }
  const preview = getGiftPreview(state, partnerScenario.id);
  if (!preview.ok) {
    return {
      ok: false,
      renownGained: 0,
      remainingCap: preview.remainingCap,
      netOutflowBlocked: preview.netOutflowBlocked,
      message: preview.reason
    };
  }

  const renown = ensureRenownState(state);
  state.stores.gold -= preview.costGold;
  partnerScenario.stores ??= {};
  partnerScenario.stores.gold = Math.max(0, Math.trunc((partnerScenario.stores.gold ?? 0) + preview.costGold));

  renown.giftsThisYear += 1;
  renown.giftsByPartnerThisYear[partnerScenario.id] =
    (renown.giftsByPartnerThisYear[partnerScenario.id] ?? 0) + 1;
  renown.netOutflowByPartner[partnerScenario.id] =
    (renown.netOutflowByPartner[partnerScenario.id] ?? 0) + preview.costGold;
  state.stores.renown += preview.nextRenown;

  const remainingCap = Math.max(0, GIFT_ANNUAL_CAP - renown.giftsThisYear);
  return {
    ok: true,
    renownGained: preview.nextRenown,
    remainingCap,
    netOutflowBlocked: false,
    message: `Sent diplomatic gift (💰${preview.costGold}) to ${partnerScenario.familyName}: +${preview.nextRenown} Renown (${remainingCap}/${GIFT_ANNUAL_CAP} left this year).`
  };
}

export function awardMonumentCompletionRenown(state, monumentAsset, messages = []) {
  if (!state || !monumentAsset) return 0;
  ensureRenownState(state);
  const burst = Math.max(1, Math.trunc(monumentAsset.burstRenown ?? 14));
  state.stores.renown += burst;
  messages.push(`${monumentAsset.name} completed: +${burst} Renown burst!`);
  return burst;
}

export function resolveAnnualMonumentRenown(
  state,
  messages = [],
  payoutYear = state?.date?.year ?? 1100,
  { canReachMonument = null } = {}
) {
  if (!state) return 0;
  const renown = ensureRenownState(state);
  if (renown.lastMonumentRenownYear === payoutYear) return 0;
  if (!isFeatureUnlocked(payoutYear, "monuments")) {
    renown.lastMonumentRenownYear = payoutYear;
    return 0;
  }

  const monuments = (state.assets ?? []).filter((asset) => asset.type === "monument");
  const churchmen = (state.people ?? []).filter(
    (person) => person && person.alive && person.age >= 12 && person.occupation === "Churchman"
  );
  const usedChurchmen = new Set();
  let totalRenown = 0;

  for (const monument of monuments) {
    const keeper = churchmen.find((person) => {
      if (usedChurchmen.has(person.id)) return false;
      return canReachMonument ? canReachMonument(person, monument) : true;
    });
    if (!keeper) continue;
    usedChurchmen.add(keeper.id);
    const gain = Math.max(1, Math.trunc(monument.annualRenown ?? 3));
    totalRenown += gain;
  }

  renown.lastMonumentRenownYear = payoutYear;
  if (totalRenown > 0) {
    state.stores.renown += totalRenown;
    messages.push(`Sacred & civic monuments (${payoutYear}): +${totalRenown} Renown from Churchman stewardship.`);
  }
  return totalRenown;
}
