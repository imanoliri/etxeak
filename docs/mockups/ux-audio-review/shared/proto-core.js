/**
 * Shared Real-Simulation Prototype Core for Direction A (Map-First) & Direction B (Household-First).
 * Imports Etxeak's real domain & map modules without touching production localStorage (`etxeak-autosave-v1`).
 */

import { STARTING_SCENARIOS } from "../../../../src/scenarios.js";
import {
  BUILD_TYPES,
  ETXE_WORK_RADIUS_KM,
  advanceSeason,
  canAfford,
  createGame,
  getCurrentSeason,
  getLivingPeople,
  getResidenceCapacity,
  getResidencePopulation,
  movePerson,
  previewAutoOccupationDetails,
  setOccupation,
  slaughterAnimal,
  startProject,
  startRoadProject
} from "../../../../src/simulation.js";
import { ERAS, getEraInfo, isFeatureUnlocked, isOccupationUnlocked } from "../../../../src/eras.js";
import {
  getBridePaymentQuote,
  getEligibleEtxeHeirs,
  getEtxeWarningState,
  getFamilyHeirWarningState,
  getMarriageCandidate,
  getMarriageOptions,
  inheritEtxeWithMarriage,
  isEtxeInheritable,
  planSuccessionRelocations
} from "../../../../src/households.js";
import { resolveRoadStart } from "../../../../src/roads.js";
import { TRADEABLE_RESOURCES, getTradeQuote, getTradeYearsWithFamily, tradeWithFamily } from "../../../../src/commerce.js";
import { acceptProposal, declineProposal } from "../../../../src/proposals.js";
import { getDefenseReadiness, mobilizeMilitia, requestNeighborDefenseAid } from "../../../../src/invasions.js";
import { EXPEDITION_ROUTES, SHIP_CLASSES, buildShip, canLaunchExpedition, getCharteredPorts, launchExpedition } from "../../../../src/maritime.js";
import { getOtherFamiliesForDisplay } from "../../../../src/families-view.js";
import { getPartnerFamily } from "../../../../src/neighbors.js";
import { getResidenceTier, toggleHiriPolicy, getHiriPoliciesCatalog } from "../../../../src/settlements.js";
import { renderShieldSvg } from "../../../../src/heraldry-svg.js";
import { createFoundingHeraldry, formatHeraldrySummary } from "../../../../src/heraldry.js";
import { computeSeasonDialState } from "../../../../src/season-dial.js";
import { parseAndValidateSave } from "../../../../src/save.js";
import { queryChronicleEvents, formatChronicleDate } from "../../../../src/chronicles.js";
import {
  clearCommercePartners,
  clearPlacementTerrain,
  createMap,
  focusOn,
  renderGameState,
  renderOtherFamilies,
  showCommercePartners,
  showPlacementTerrain,
  updateRoadHoverPreview
} from "../../../../src/map.js";
import { EtxeakSoundscape } from "../audio-engine.js";

export const FIXTURE_LIST = [
  { id: "early", label: "Early (1102 · Era 0)", file: "./fixtures/early-game-1102.json" },
  { id: "late", label: "Late (1365 · Era 4)", file: "./fixtures/late-game-1365.json" },
  { id: "crowded", label: "Crisis (1366 · All Alerts)", file: "./fixtures/crowded-warnings-1366.json" }
];

const COASTAL_SCENARIO_IDS = new Set(["etxeberria-zarautz", "bidasoa-jaizkibel"]);

export function getUrgentAlerts(state) {
  if (!state) return [];
  const alerts = [];

  if (state.invasions?.active) {
    const inv = state.invasions.active;
    const def = getDefenseReadiness(state);
    alerts.push({
      id: "invasion",
      severity: "critical",
      icon: "⚔️",
      title: `${inv.label} (${inv.attackerCount} raiders)`,
      detail: `${def.totalDefenders}/${inv.attackerCount} defenders · ${inv.seasonsRemaining} season${inv.seasonsRemaining === 1 ? "" : "s"} left`,
      ctaLabel: "Defense",
      action: "openDefense",
      helpTopic: "voyages-defense"
    });
  }

  const livingCount = getLivingPeople(state).length;
  const foodNeed = Math.max(8, livingCount * 2);
  if ((state.stores?.food ?? 0) < foodNeed) {
    alerts.push({
      id: "food-risk",
      severity: "high",
      icon: "🌾",
      title: `Low Food Reserve (${state.stores.food} / ${foodNeed} safe)`,
      detail: `Seed reserve: ${state.seedReserve ?? 0}. Clear fields/fisheries or slaughter surplus sheep in Autumn.`,
      ctaLabel: "Food Plan",
      action: "openFood",
      helpTopic: "food-seed"
    });
  }

  const inheritable = (state.residences ?? []).filter((r) => r.opened && isEtxeInheritable(state, r));
  if (inheritable.length > 0) {
    const first = inheritable[0];
    const warn = getEtxeWarningState(state, first);
    const heirs = getEligibleEtxeHeirs(state, first.id);
    alerts.push({
      id: "etxe-inheritance",
      severity: "high",
      icon: "🏛️",
      title: `${first.name} needs succession${inheritable.length > 1 ? ` (+${inheritable.length - 1} more)` : ""}`,
      detail: heirs.length > 0
        ? `${warn.shortReason ?? "No active parents"} · ${heirs.length} eligible heir${heirs.length === 1 ? "" : "s"} ready`
        : `${warn.shortReason ?? "No active parents"} · No adult heir ready yet`,
      ctaLabel: heirs.length > 0 ? "Arrange Heir" : "Inspect Etxe",
      action: heirs.length > 0 ? "arrangeInheritance" : "openFamily",
      residenceId: first.id,
      helpTopic: "succession-heir"
    });
  }

  const heirWarn = getFamilyHeirWarningState(state);
  if (heirWarn.hasWarning) {
    alerts.push({
      id: "family-heir-shortage",
      severity: "medium",
      icon: "⚠",
      title: heirWarn.label || heirWarn.detail || "No adult heir available",
      detail: heirWarn.detail || "No unmarried working-age male heir anywhere in the family.",
      ctaLabel: "Heir Outlook",
      action: "openHeirs",
      helpTopic: "succession-heir"
    });
  }

  const proposals = state.proposals?.enabled ? (state.proposals.items ?? []) : [];
  if (proposals.length > 0) {
    alerts.push({
      id: "proposals",
      severity: "medium",
      icon: "📜",
      title: `${proposals.length} Household Proposal${proposals.length === 1 ? "" : "s"} awaiting review`,
      detail: proposals[0].triggerReason || "Editable succession or founding match ready.",
      ctaLabel: "Review",
      action: "openProposals",
      helpTopic: "succession-heir"
    });
  }

  return alerts;
}

export function getEraRoadmap(state) {
  const currentEra = getEraInfo(state);
  const hasPort = (state?.assets ?? []).some((a) => a.type === "port");
  const hasHerri = (state?.residences ?? []).some((r) => getResidenceTier(r) === "herri");
  const hasHiri = (state?.residences ?? []).some((r) => getResidenceTier(r) === "hiri");
  const hasCharter = (state?.residences ?? []).some(
    (r) => getResidenceTier(r) === "hiri" && (r.policies ?? []).includes("port-charter")
  );
  const charteredPorts = getCharteredPorts(state);
  const ships = state?.maritime?.ships ?? [];
  const americasDone = (state?.maritime?.completedByRoute?.americas ?? 0) >= 1;

  return {
    currentEra,
    eras: ERAS.map((era) => ({
      ...era,
      unlocked: currentEra.id >= era.id,
      isCurrent: currentEra.id === era.id,
      yearsRemaining: Math.max(0, era.minYear - (state?.date?.year ?? 1100))
    })),
    voyageChain: [
      { label: "Era 2 (1200+): Build coastal Port", done: hasPort },
      { label: "Era 2 (1200+): Found Herri (3.0 km reach)", done: hasHerri || hasHiri },
      { label: "Era 3 (1260+): Charter Hiri + enact Port Charter", done: hasHiri && hasCharter },
      { label: "Era 4 (1350+): Build Txalupa / Nao at Chartered Port", done: ships.length > 0 && charteredPorts.length > 0 },
      { label: "Era 4 (1350+): Complete Voyage to the Americas", done: americasDone }
    ]
  };
}

export class ProtoGameController {
  constructor({ onRender, onToast, onAudioChange } = {}) {
    this.onRender = onRender || (() => {});
    this.onToast = onToast || (() => {});
    this.onAudioChange = onAudioChange || (() => {});

    this.state = null;
    this.currentFixtureId = "early";
    this.lastSummary = null;
    this.mapContext = null;
    this.sound = new EtxeakSoundscape({ baseUrl: "." });
    this.sound.subscribe((snap) => this.onAudioChange(snap));

    this.placementType = null;
    this.roadStart = null;
    this.chainPlacement = false;
    this.commerceMode = false;
    this.selectedPartnerId = null;

    this.paused = true;
    this.seasonSeconds = 7;
    this.remainingMs = 7000;
    this.timerId = null;
    this.lastTickMs = null;
  }

  initMap(mapElementId = "map") {
    this.mapContext = createMap((coords) => this.handleMapClick(coords), { targetId: mapElementId });
    this.mapContext.map.on("mousemove", (ev) => {
      if (!this.state || this.placementType !== "road" || !this.roadStart) return;
      updateRoadHoverPreview(this.mapContext, this.roadStart.coords, [ev.latlng.lat, ev.latlng.lng], this.state);
    });
    return this.mapContext;
  }

  async loadFixture(fixtureId = "early") {
    const entry = FIXTURE_LIST.find((f) => f.id === fixtureId) || FIXTURE_LIST[0];
    this.currentFixtureId = entry.id;
    const resp = await fetch(entry.file);
    if (!resp.ok) throw new Error(`Failed to load fixture ${entry.file}`);
    const raw = await resp.text();
    const parsed = parseAndValidateSave(raw);
    if (!parsed.ok) throw new Error(parsed.message);
    this.setState(parsed.state, {
      toastMessage: `Loaded ${entry.label} · ${parsed.state.familyName}`
    });
  }

  startScenario(scenarioId) {
    const scenario = STARTING_SCENARIOS.find((s) => s.id === scenarioId) || STARTING_SCENARIOS[0];
    const st = createGame(scenario, STARTING_SCENARIOS);
    this.currentFixtureId = `new:${scenario.id}`;
    this.setState(st, {
      toastMessage: `Started ${scenario.familyName} (Era 0 · 1100)`
    });
  }

  setState(nextState, { toastMessage = "" } = {}) {
    this.state = nextState;
    this.lastSummary = null;
    this.placementType = null;
    this.roadStart = null;
    this.commerceMode = false;
    this.selectedPartnerId = null;
    this.pauseTimer();

    const isCoast = COASTAL_SCENARIO_IDS.has(this.state.scenarioId) || (this.state.assets ?? []).some((a) => a.type === "port");
    this.sound.setScene({
      season: getCurrentSeason(this.state),
      place: isCoast ? "coast" : "valley"
    });

    this.refreshMap();
    if (this.state.residences?.[0]?.coords && this.mapContext) {
      focusOn(this.mapContext, this.state.residences[0].coords, 13);
    }
    this.onRender();
    if (toastMessage) this.onToast(toastMessage);
  }

  refreshMap() {
    if (!this.state || !this.mapContext) return;
    clearPlacementTerrain(this.mapContext);
    clearCommercePartners(this.mapContext);
    renderGameState(this.mapContext, this.state, {
      onSelectResidence: (res) => this.onMapSelectResidence?.(res),
      onSelectPerson: (p) => this.onMapSelectPerson?.(p),
      onSelectAsset: (a) => this.onMapSelectAsset?.(a)
    });
    renderOtherFamilies(this.mapContext, getOtherFamiliesForDisplay(this.state, STARTING_SCENARIOS), {
      onSelectFamily: (fam) => {
        if (this.commerceMode) {
          this.selectedPartnerId = fam.id;
          this.onRender();
        }
      }
    });
    if (this.placementType) {
      showPlacementTerrain(this.mapContext, this.state, this.placementType, this.roadStart?.coords ?? null);
    }
    if (this.commerceMode) {
      showCommercePartners(this.mapContext, this.state, STARTING_SCENARIOS, (partner) => {
        this.selectedPartnerId = partner.id;
        this.onRender();
      });
    }
  }

  async unlockAudio() {
    return this.sound.unlockFromGesture();
  }

  advanceOneSeason() {
    if (!this.state) return null;
    const prevProjects = (this.state.projects ?? []).length;
    const prevPeople = getLivingPeople(this.state).length;
    const summary = advanceSeason(this.state);
    this.lastSummary = summary;
    this.remainingMs = this.seasonSeconds * 1000;

    const isCoast = COASTAL_SCENARIO_IDS.has(this.state.scenarioId) || (this.state.assets ?? []).some((a) => a.type === "port");
    this.sound.setScene({
      season: getCurrentSeason(this.state),
      place: isCoast ? "coast" : "valley"
    });

    const alerts = getUrgentAlerts(this.state);
    if (alerts.some((a) => a.severity === "critical")) {
      this.sound.playCue("urgent_warning");
    } else if ((this.state.projects ?? []).length < prevProjects) {
      this.sound.playCue("construction_complete");
    } else if (getLivingPeople(this.state).length !== prevPeople) {
      this.sound.playCue("household_event");
    } else if (alerts.some((a) => a.id === "etxe-inheritance")) {
      this.sound.playCue("succession_warning");
    }

    this.refreshMap();
    this.onRender();
    return summary;
  }

  togglePause() {
    if (this.paused) {
      this.paused = false;
      this.lastTickMs = performance.now();
      this.timerId = setInterval(() => {
        if (this.paused || !this.state) return;
        const now = performance.now();
        const dt = now - (this.lastTickMs ?? now);
        this.lastTickMs = now;
        this.remainingMs -= dt;
        if (this.remainingMs <= 0) {
          this.advanceOneSeason();
        } else {
          this.onTimerTick?.(this.getDialState());
        }
      }, 120);
    } else {
      this.pauseTimer();
    }
    this.onRender();
  }

  pauseTimer() {
    this.paused = true;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  setSeasonSeconds(sec) {
    const clean = Math.max(1, Math.min(300, Math.round(Number(sec) || 7)));
    this.seasonSeconds = clean;
    this.remainingMs = clean * 1000;
    this.onRender();
  }

  getDialState() {
    if (!this.state) return null;
    return computeSeasonDialState({
      seasonIndex: this.state.date.seasonIndex,
      year: this.state.date.year,
      seconds: this.seasonSeconds,
      remainingSeconds: this.remainingMs / 1000,
      paused: this.paused
    });
  }

  beginPlacement(type) {
    if (!this.state) return;
    this.commerceMode = false;
    this.placementType = type;
    this.roadStart = null;
    this.refreshMap();
    this.onRender();
  }

  reselectRoadStart() {
    this.roadStart = null;
    this.refreshMap();
    this.onRender();
  }

  cancelPlacement() {
    this.placementType = null;
    this.roadStart = null;
    this.refreshMap();
    this.onRender();
  }

  handleMapClick(coords) {
    if (!this.state || !this.placementType) return;
    if (this.placementType === "road") {
      if (!this.roadStart) {
        const snap = resolveRoadStart(this.state, coords);
        if (!snap.ok) {
          this.onToast(snap.message);
          this.sound.playCue("urgent_warning");
          return;
        }
        this.roadStart = snap;
        this.onToast(`Road anchored at ${snap.label}. Now tap destination within 1.5 km.`);
        this.refreshMap();
        this.onRender();
        return;
      }
      const res = startRoadProject(this.state, this.roadStart.coords, coords);
      if (!res.ok) {
        this.onToast(res.message);
        return;
      }
      this.sound.playCue("construction_complete");
      this.onToast(res.message);
      if (this.chainPlacement) {
        this.roadStart = { kind: "road-project", label: "new road end", coords: [...coords] };
      } else {
        this.placementType = null;
        this.roadStart = null;
      }
      this.refreshMap();
      this.onRender();
      return;
    }

    const res = startProject(this.state, this.placementType, coords);
    if (!res.ok) {
      this.onToast(res.message);
      return;
    }
    this.sound.playCue("construction_complete");
    this.onToast(res.message);
    if (!this.chainPlacement) {
      this.placementType = null;
    }
    this.refreshMap();
    this.onRender();
  }

  toggleCommerce() {
    this.commerceMode = !this.commerceMode;
    if (this.commerceMode) {
      this.placementType = null;
      this.roadStart = null;
      const partners = STARTING_SCENARIOS.filter((s) => s.id !== this.state?.scenarioId);
      if (!this.selectedPartnerId && partners[0]) {
        this.selectedPartnerId = partners[0].id;
      }
    }
    this.refreshMap();
    this.onRender();
  }

  executeTrade(partnerId, receiveResource, amount, payResource) {
    const partner = getPartnerFamily(this.state, partnerId, STARTING_SCENARIOS);
    const res = tradeWithFamily(this.state, partner, receiveResource, amount, payResource);
    this.onToast(res.message);
    if (res.ok) {
      this.sound.playCue("household_event");
      this.refreshMap();
    }
    this.onRender();
    return res;
  }

  executeInheritance(residenceId, heirId, partnerId, paymentResource) {
    const partner = STARTING_SCENARIOS.find((s) => s.id === partnerId);
    const res = inheritEtxeWithMarriage(this.state, residenceId, heirId, partner, paymentResource);
    this.onToast(res.message);
    if (res.ok) {
      this.sound.playCue("household_event");
      this.refreshMap();
    }
    this.onRender();
    return res;
  }

  executeBuildShip(classId) {
    const res = buildShip(this.state, classId);
    this.onToast(res.message);
    if (res.ok) this.sound.playCue("construction_complete");
    this.onRender();
    return res;
  }

  executeLaunchExpedition(routeId, shipId) {
    const res = launchExpedition(this.state, routeId, shipId);
    this.onToast(res.message);
    if (res.ok) this.sound.playCue("household_event");
    this.onRender();
    return res;
  }

  executeMilitia() {
    const res = mobilizeMilitia(this.state);
    this.onToast(res.message);
    if (res.ok) this.sound.playCue("urgent_warning");
    this.onRender();
    return res;
  }

  executeAllyAid(partnerId) {
    const partner = STARTING_SCENARIOS.find((s) => s.id === partnerId);
    const res = requestNeighborDefenseAid(this.state, partner);
    this.onToast(res.message);
    if (res.ok) this.sound.playCue("household_event");
    this.onRender();
    return res;
  }

  setWorkerOccupation(personId, occ) {
    const res = setOccupation(this.state, personId, occ);
    this.onToast(res.message || `Updated occupation to ${occ}`);
    this.refreshMap();
    this.onRender();
    return res;
  }

  executeSlaughter() {
    const res = slaughterAnimal(this.state);
    this.onToast(res.message);
    this.onRender();
    return res;
  }

  getPartnerList() {
    if (!this.state) return [];
    return STARTING_SCENARIOS.filter((s) => s.id !== this.state.scenarioId).map((s) => {
      const p = getPartnerFamily(this.state, s.id, STARTING_SCENARIOS);
      return {
        ...p,
        tradeYears: getTradeYearsWithFamily(this.state, s.id)
      };
    });
  }

  getShieldHtml(residenceOrScenario, w = 36, h = 42) {
    const arms = residenceOrScenario?.heraldry || createFoundingHeraldry(residenceOrScenario);
    return renderShieldSvg(arms, { width: w, height: h });
  }
}

export {
  BUILD_TYPES,
  ERAS,
  EXPEDITION_ROUTES,
  SHIP_CLASSES,
  STARTING_SCENARIOS,
  TRADEABLE_RESOURCES,
  canAfford,
  canLaunchExpedition,
  formatChronicleDate,
  formatHeraldrySummary,
  getBridePaymentQuote,
  getCharteredPorts,
  getCurrentSeason,
  getDefenseReadiness,
  getEligibleEtxeHeirs,
  getEraInfo,
  getEtxeWarningState,
  getFamilyHeirWarningState,
  getHiriPoliciesCatalog,
  getLivingPeople,
  getMarriageCandidate,
  getMarriageOptions,
  getResidenceCapacity,
  getResidencePopulation,
  getResidenceTier,
  getTradeQuote,
  isEtxeInheritable,
  isFeatureUnlocked,
  isOccupationUnlocked,
  planSuccessionRelocations,
  previewAutoOccupationDetails,
  queryChronicleEvents,
  toggleHiriPolicy
};
