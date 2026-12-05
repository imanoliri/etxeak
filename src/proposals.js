import {
  BUILD_TYPES,
  ETXE_WORK_RADIUS_KM,
  WORK_AGE,
  canAfford,
  canWork,
  getLivingPeople,
  getResidenceCapacity,
  getResidencePopulation
} from "./simulation.js";
import {
  TRADEABLE_RESOURCES,
  getResourceLabel
} from "./commerce.js";
import {
  establishEtxeWithMarriage,
  getBridePaymentQuote,
  getEligibleEtxeFounders,
  getEligibleEtxeHeirs,
  getEtxeWarningState,
  getMarriageCandidate,
  getMarriageOptions,
  inheritEtxeWithMarriage,
  isEligibleFoundingSpouse,
  isEtxeInheritable,
  planSuccessionRelocations,
  validateEtxeFounder
} from "./households.js";

export const DEFAULT_PROPOSAL_PAYMENT = "livestock";

export function ensureProposalState(state) {
  if (!state) return null;
  if (!state.proposals || typeof state.proposals !== "object") {
    state.proposals = {
      enabled: false,
      nextId: 1,
      items: [],
      dismissedKeys: [],
      lastOutlookByResidence: {}
    };
  }
  state.proposals.enabled = Boolean(state.proposals.enabled);
  state.proposals.nextId = Math.max(1, Math.trunc(state.proposals.nextId ?? 1));
  state.proposals.items = Array.isArray(state.proposals.items) ? state.proposals.items : [];
  state.proposals.dismissedKeys = Array.isArray(state.proposals.dismissedKeys)
    ? state.proposals.dismissedKeys
    : [];
  if (
    !state.proposals.lastOutlookByResidence ||
    typeof state.proposals.lastOutlookByResidence !== "object"
  ) {
    state.proposals.lastOutlookByResidence = {};
  }
  return state.proposals;
}

export function evaluateSuccessionOutlooks(state) {
  if (!state) return [];
  const living = getLivingPeople(state);
  const residences = state.residences ?? [];
  const headIds = new Set(residences.flatMap((entry) => entry.headPersonIds ?? []));

  const youngBoys = living
    .filter(
      (person) =>
        person.sex === "M" &&
        person.age < WORK_AGE &&
        person.role !== "head" &&
        !person.headOfResidenceId &&
        !person.spouseId &&
        !headIds.has(person.id)
    )
    .sort((a, b) => b.age - a.age || String(a.id).localeCompare(String(b.id)));

  return residences.map((residence) => {
    const warning = getEtxeWarningState(state, residence);
    if (!residence.opened) {
      return {
        residenceId: residence.id,
        residenceName: residence.name,
        status: "unopened",
        warning,
        eligibleNowCount: 0,
        nextCandidate: null,
        yearsUntilReady: null,
        summary: "Built, not yet opened."
      };
    }

    const heirs = getEligibleEtxeHeirs(state, residence.id);
    if (heirs.length > 0) {
      return {
        residenceId: residence.id,
        residenceName: residence.name,
        status: "ready",
        warning,
        eligibleNowCount: heirs.length,
        nextCandidate: { id: heirs[0].id, name: `${heirs[0].givenName} ${heirs[0].surname}`, age: heirs[0].age },
        yearsUntilReady: 0,
        summary: warning.missingHeads
          ? `Provisional: ${heirs[0].givenName} ${heirs[0].surname} can inherit now.`
          : `Provisional: ${heirs.length} eligible successor${heirs.length === 1 ? "" : "s"} ready.`
      };
    }

    const headAndPastIds = new Set([
      ...(residence.headPersonIds ?? []),
      ...(residence.pastHeadCouples ?? []).flatMap((couple) => couple.headPersonIds ?? [])
    ]);
    const prioritizedBoys = [...youngBoys].sort((a, b) => {
      const tier = (boy) =>
        boy.parentIds?.some((id) => headAndPastIds.has(id))
          ? 0
          : boy.residenceId === residence.id
            ? 1
            : 2;
      return tier(a) - tier(b) || b.age - a.age || String(a.id).localeCompare(String(b.id));
    });

    if (prioritizedBoys.length > 0) {
      const boy = prioritizedBoys[0];
      const yearsUntilReady = Math.max(1, WORK_AGE - boy.age);
      return {
        residenceId: residence.id,
        residenceName: residence.name,
        status: "maturing",
        warning,
        eligibleNowCount: 0,
        nextCandidate: { id: boy.id, name: `${boy.givenName} ${boy.surname}`, age: boy.age },
        yearsUntilReady,
        summary: `Provisional: ${boy.givenName} (age ${boy.age}) not yet working age — ready in ${yearsUntilReady} yr${yearsUntilReady === 1 ? "" : "s"}.`
      };
    }

    return {
      residenceId: residence.id,
      residenceName: residence.name,
      status: "none",
      warning,
      eligibleNowCount: 0,
      nextCandidate: null,
      yearsUntilReady: null,
      summary: "Provisional: no known male successor candidate."
    };
  });
}

function getOutlookSeverity(status) {
  if (status === "ready") return 0;
  if (status === "maturing") return 1;
  if (status === "none") return 2;
  return 0;
}

function chooseDefaultPartnerId(state, partnerScenarios = []) {
  const validPartners = (partnerScenarios ?? []).filter(
    (entry) => entry && entry.id !== state.scenarioId
  );
  if (validPartners.length === 0) return null;
  const livestock = state.stores?.livestock ?? 0;
  const affordableAnimals = validPartners.find((partner) => {
    const q = getBridePaymentQuote(state, partner.id, DEFAULT_PROPOSAL_PAYMENT);
    return q.ok && livestock >= q.amount;
  });
  if (affordableAnimals) return affordableAnimals.id;
  const options = getMarriageOptions(state, validPartners);
  return options[0]?.partner?.id ?? validPartners[0].id;
}

function resolvePaymentDetails(state, partnerId, paymentResource) {
  const resource = TRADEABLE_RESOURCES.includes(paymentResource)
    ? paymentResource
    : DEFAULT_PROPOSAL_PAYMENT;
  if (!partnerId) {
    return {
      paymentResource: resource,
      quote: null,
      available: state.stores?.[resource] ?? 0,
      shortfall: 0,
      affordable: false
    };
  }
  const quote = getBridePaymentQuote(state, partnerId, resource);
  const available = state.stores?.[resource] ?? 0;
  const shortfall = quote.ok ? Math.max(0, quote.amount - available) : 0;
  return {
    paymentResource: resource,
    quote: quote.ok ? quote : null,
    available,
    shortfall,
    affordable: Boolean(quote.ok && quote.affordable)
  };
}

export function refreshProposalTerms(state, proposal, partnerScenarios = []) {
  const unmet = [];
  const living = getLivingPeople(state);
  const validPartners = (partnerScenarios ?? []).filter(
    (entry) => entry && entry.id !== state.scenarioId
  );
  if (!proposal.partnerId || !validPartners.some((p) => p.id === proposal.partnerId)) {
    proposal.partnerId = chooseDefaultPartnerId(state, validPartners);
  }
  const partner = validPartners.find((p) => p.id === proposal.partnerId) ?? null;

  if (proposal.kind === "inheritance") {
    const residence = (state.residences ?? []).find((entry) => entry.id === proposal.residenceId);
    if (!residence || !residence.opened) {
      proposal.stale = true;
      unmet.push("Target etxe no longer exists or is closed.");
      proposal.unmetRequirements = unmet;
      proposal.canExecute = false;
      return proposal;
    }

    const inheritableNow = isEtxeInheritable(state, residence);
    if (!inheritableNow && !proposal.proactive) {
      proposal.stale = true;
      unmet.push(`${residence.name} already has an active parent couple.`);
      proposal.unmetRequirements = unmet;
      proposal.canExecute = false;
      return proposal;
    }

    const heirs = getEligibleEtxeHeirs(state, residence.id);
    let heir = living.find((person) => person.id === proposal.manId) ?? null;
    if (!heir || !validateEtxeFounder(heir).ok) {
      heir = heirs[0] ?? null;
      proposal.manId = heir?.id ?? null;
    }

    if (!heir) {
      unmet.push("No eligible unmarried working-age male heir is available yet.");
    }
    if (!inheritableNow && proposal.proactive) {
      unmet.push(`${residence.name} still has active parents; succession is a proactive plan until handover is needed.`);
    }

    proposal.residenceName = residence.name;
    proposal.manName = heir ? `${heir.givenName} ${heir.surname}` : null;
    proposal.manAge = heir?.age ?? null;

    if (heir) {
      const slotsNeeded = heir.residenceId === residence.id ? 1 : 2;
      proposal.relocationPlan = planSuccessionRelocations(
        state,
        residence.id,
        heir.id,
        slotsNeeded
      );
      if (!proposal.relocationPlan.ok) {
        unmet.push(proposal.relocationPlan.reason);
      }
    } else {
      proposal.relocationPlan = { ok: true, overflow: 0, moves: [], reason: "" };
    }
  } else if (proposal.kind === "founding") {
    const founders = getEligibleEtxeFounders(state);
    let founder = living.find((person) => person.id === proposal.manId) ?? null;
    if (!founder || !validateEtxeFounder(founder).ok) {
      founder = founders[0] ?? null;
      proposal.manId = founder?.id ?? null;
    }

    if (!founder) {
      proposal.stale = true;
      unmet.push("No eligible unmarried working-age male founder is available.");
      proposal.manName = null;
    } else {
      proposal.manName = `${founder.givenName} ${founder.surname}`;
      proposal.manAge = founder.age;
    }

    if (proposal.residenceId) {
      const residence = (state.residences ?? []).find((entry) => entry.id === proposal.residenceId);
      if (!residence || residence.opened) {
        proposal.stale = true;
        unmet.push("This etxe is already opened or no longer available.");
      } else {
        proposal.residenceName = residence.name;
        proposal.requiresSitePlacement = false;
      }
    } else {
      proposal.requiresSitePlacement = true;
      proposal.residenceName = null;
      if (!canAfford(state, BUILD_TYPES.etxe.cost)) {
        unmet.push(
          `Need ${BUILD_TYPES.etxe.cost.wood} wood and ${BUILD_TYPES.etxe.cost.stone} stone to build a new etxe site.`
        );
      }
    }
    proposal.relocationPlan = null;
  }

  const spouse = partner ? getMarriageCandidate(state, partner) : null;
  if (!partner || !isEligibleFoundingSpouse(spouse)) {
    unmet.push("No eligible marriage partner family selected.");
    proposal.partnerName = partner?.familyName ?? null;
    proposal.spouseName = null;
    proposal.spouseAge = null;
  } else {
    proposal.partnerName = partner.familyName;
    proposal.spouseName = `${spouse.givenName} ${spouse.surname}`;
    proposal.spouseAge = spouse.age;
  }

  // Keep paymentResource strictly at DEFAULT_PROPOSAL_PAYMENT ("livestock") unless player explicitly edited it;
  // never silently switch to another resource when livestock is insufficient.
  const payment = resolvePaymentDetails(state, proposal.partnerId, proposal.paymentResource);
  proposal.paymentResource = payment.paymentResource;
  proposal.paymentAmount = payment.quote?.amount ?? null;
  proposal.requiredValue = payment.quote?.requiredValue ?? null;
  proposal.paymentAvailable = payment.available;
  proposal.paymentShortfall = payment.shortfall;

  if (payment.quote && !payment.affordable) {
    const label =
      proposal.paymentResource === "livestock"
        ? "animals (livestock)"
        : getResourceLabel(proposal.paymentResource).toLowerCase();
    unmet.push(
      `Insufficient ${label}: need ${payment.quote.amount}, have ${payment.available} (short ${payment.shortfall}).`
    );
  }

  if (proposal.kind === "founding" && !proposal.residenceId && proposal.manName && spouse) {
    const founderSurname = proposal.manName.split(" ").slice(1).join(" ") || proposal.manName;
    proposal.proposedEtxeName = `${founderSurname} ${spouse.surname}`;
  } else if (proposal.kind === "founding" && proposal.residenceId && proposal.manName && spouse) {
    const founderSurname = proposal.manName.split(" ").slice(1).join(" ") || proposal.manName;
    proposal.proposedEtxeName = `${founderSurname} ${spouse.surname}`;
  }

  proposal.unmetRequirements = unmet;
  proposal.canExecute = unmet.length === 0 && !proposal.stale;
  return proposal;
}

export function syncHouseholdProposals(state, partnerScenarios = []) {
  if (!state) return [];
  const pState = ensureProposalState(state);
  const outlooks = evaluateSuccessionOutlooks(state);
  const prevOutlooks = pState.lastOutlookByResidence ?? {};
  const partners = partnerScenarios ?? [];

  if (!pState.enabled) {
    pState.items = [];
    for (const outlook of outlooks) {
      prevOutlooks[outlook.residenceId] = outlook.status;
    }
    return [];
  }

  // Remove stale or dismissed proposals and refresh active ones
  const dismissed = new Set(pState.dismissedKeys);
  const activeItems = [];
  for (const existing of pState.items) {
    if (dismissed.has(existing.key)) continue;
    existing.stale = false;
    refreshProposalTerms(state, existing, partners);
    // Withdraw proactive warning if outlook recovered to ready
    if (existing.proactive) {
      const current = outlooks.find((o) => o.residenceId === existing.residenceId);
      if (!current || current.status === "ready") {
        continue;
      }
    }
    if (!existing.stale) {
      activeItems.push(existing);
    }
  }

  const upsertProposal = (key, template) => {
    if (dismissed.has(key)) return;
    if (activeItems.some((item) => item.key === key)) return;
    const item = {
      id: `prop-${pState.nextId++}`,
      key,
      paymentResource: DEFAULT_PROPOSAL_PAYMENT,
      createdYear: state.date.year,
      createdSeason: state.date.seasonIndex,
      stale: false,
      ...template
    };
    refreshProposalTerms(state, item, partners);
    if (!item.stale) {
      activeItems.push(item);
    }
  };

  // 1. Immediate inheritance & proactive outlook worsening aligned with #62
  for (const outlook of outlooks) {
    if (outlook.status === "unopened") continue;
    const residence = (state.residences ?? []).find((entry) => entry.id === outlook.residenceId);
    if (!residence) continue;

    if (isEtxeInheritable(state, residence)) {
      const heir = getEligibleEtxeHeirs(state, residence.id)[0] ?? null;
      const reason = outlook.warning?.missingSuccessor
        ? `${residence.name} lacks heads and has no eligible male successor.`
        : `${residence.name} lacks an active parent couple and needs inheritance.`;
      upsertProposal(`inherit:${residence.id}:g${residence.generation ?? 1}`, {
        kind: "inheritance",
        proactive: false,
        residenceId: residence.id,
        manId: heir?.id ?? null,
        partnerId: chooseDefaultPartnerId(state, partners),
        triggerReason: reason,
        outlookStatus: outlook.status,
        outlookSummary: outlook.summary
      });
      continue;
    }

    const prevStatus = prevOutlooks[residence.id];
    const worsened =
      (prevStatus && getOutlookSeverity(outlook.status) > getOutlookSeverity(prevStatus)) ||
      (!prevStatus && outlook.warning?.hasWarning);

    if (worsened && (outlook.status === "maturing" || outlook.status === "none")) {
      const immediateExists = activeItems.some(
        (item) => item.kind === "inheritance" && item.residenceId === residence.id
      );
      if (!immediateExists) {
        upsertProposal(`proactive:${residence.id}:${outlook.status}`, {
          kind: "inheritance",
          proactive: true,
          residenceId: residence.id,
          manId: null,
          partnerId: chooseDefaultPartnerId(state, partners),
          triggerReason: `Succession outlook worsened (${prevStatus ?? "healthy"} → ${outlook.status}): ${outlook.summary}`,
          outlookStatus: outlook.status,
          outlookSummary: outlook.summary
        });
      }
    }
  }

  // 2. Founding-marriage proposals (opening built unopened etxe or building & founding a new etxe)
  const founders = getEligibleEtxeFounders(state);
  const unopened = (state.residences ?? []).filter((entry) => entry.opened === false);
  if (founders.length > 0 && unopened.length > 0) {
    for (const res of unopened) {
      upsertProposal(`found-open:${res.id}`, {
        kind: "founding",
        proactive: false,
        residenceId: res.id,
        manId: founders[0].id,
        partnerId: chooseDefaultPartnerId(state, partners),
        triggerReason: `${res.name} is built and ready for a founding couple.`
      });
    }
  } else if (founders.length > 0) {
    const opened = (state.residences ?? []).filter((entry) => entry.opened !== false);
    const totalCap = opened.reduce((sum, r) => sum + getResidenceCapacity(r), 0);
    const totalPop = opened.reduce((sum, r) => sum + getResidencePopulation(state, r.id), 0);
    if (totalPop >= Math.max(4, Math.floor(totalCap * 0.65)) || founders.length >= 2) {
      const founder = founders[0];
      upsertProposal(`found-new:${founder.id}`, {
        kind: "founding",
        proactive: false,
        residenceId: null,
        manId: founder.id,
        partnerId: chooseDefaultPartnerId(state, partners),
        triggerReason: `${founder.givenName} ${founder.surname} is eligible to found a new etxe.`
      });
    }
  }

  pState.items = activeItems;
  for (const outlook of outlooks) {
    prevOutlooks[outlook.residenceId] = outlook.status;
  }
  return pState.items;
}

export function setProposalsEnabled(state, enabled, partnerScenarios = []) {
  const pState = ensureProposalState(state);
  pState.enabled = Boolean(enabled);
  if (pState.enabled) {
    syncHouseholdProposals(state, partnerScenarios);
  } else {
    pState.items = [];
  }
  return pState;
}

export function editProposal(state, proposalId, patch = {}, partnerScenarios = []) {
  const pState = ensureProposalState(state);
  const proposal = pState.items.find((entry) => entry.id === proposalId);
  if (!proposal) {
    return { ok: false, message: "Proposal not found." };
  }
  if (patch.manId !== undefined) proposal.manId = patch.manId || null;
  if (patch.partnerId !== undefined) proposal.partnerId = patch.partnerId || null;
  if (patch.paymentResource !== undefined && TRADEABLE_RESOURCES.includes(patch.paymentResource)) {
    proposal.paymentResource = patch.paymentResource;
  }
  refreshProposalTerms(state, proposal, partnerScenarios);
  return { ok: true, proposal };
}

export function declineProposal(state, proposalId) {
  const pState = ensureProposalState(state);
  const index = pState.items.findIndex((entry) => entry.id === proposalId);
  if (index === -1) {
    return { ok: false, message: "Proposal not found." };
  }
  const [removed] = pState.items.splice(index, 1);
  if (removed?.key && !pState.dismissedKeys.includes(removed.key)) {
    pState.dismissedKeys.push(removed.key);
  }
  return { ok: true, declined: removed };
}

export function acceptProposal(state, proposalId, partnerScenarios = []) {
  const pState = ensureProposalState(state);
  const proposal = pState.items.find((entry) => entry.id === proposalId);
  if (!proposal) {
    return { ok: false, message: "Proposal no longer exists." };
  }

  // Revalidate live state before committing anything
  refreshProposalTerms(state, proposal, partnerScenarios);
  const partner = (partnerScenarios ?? []).find((entry) => entry.id === proposal.partnerId);

  if (proposal.kind === "inheritance") {
    if (!proposal.canExecute || !partner || !proposal.manId) {
      return {
        ok: false,
        message: proposal.unmetRequirements[0] ?? "Proposal terms are currently unmet.",
        proposal
      };
    }
    const result = inheritEtxeWithMarriage(
      state,
      proposal.residenceId,
      proposal.manId,
      partner,
      proposal.paymentResource
    );
    if (!result.ok) {
      refreshProposalTerms(state, proposal, partnerScenarios);
      return { ok: false, message: result.message, proposal };
    }
    pState.items = pState.items.filter((entry) => entry.id !== proposal.id);
    syncHouseholdProposals(state, partnerScenarios);
    return { ...result, acceptedKind: "inheritance" };
  }

  if (proposal.kind === "founding") {
    if (!proposal.canExecute || !partner || !proposal.manId) {
      return {
        ok: false,
        message: proposal.unmetRequirements[0] ?? "Founding requirements are currently unmet.",
        proposal
      };
    }
    if (!proposal.residenceId) {
      // Do not silently place an etxe — hand off to normal map site placement
      return {
        ok: true,
        requiresSitePlacement: true,
        proposal,
        message: `Choose a build site on the map within ${ETXE_WORK_RADIUS_KM} km to build ${proposal.proposedEtxeName}.`
      };
    }
    const result = establishEtxeWithMarriage(
      state,
      proposal.residenceId,
      proposal.manId,
      partner,
      proposal.paymentResource
    );
    if (!result.ok) {
      refreshProposalTerms(state, proposal, partnerScenarios);
      return { ok: false, message: result.message, proposal };
    }
    pState.items = pState.items.filter((entry) => entry.id !== proposal.id);
    syncHouseholdProposals(state, partnerScenarios);
    return { ...result, acceptedKind: "founding" };
  }

  return { ok: false, message: "Unsupported proposal kind." };
}
