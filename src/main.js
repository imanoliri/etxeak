import { STARTING_SCENARIOS } from "./scenarios.js";
import { CLERK_CHALLENGE_SCENARIOS, createClerkScenarioGame, getClerkScenarioById } from "./century-scenarios.js";
import { createEra3VillageState } from "./century-sim.js";
import { createCenturyViewerController } from "./century-viewer.js";
import { getOtherFamiliesForDisplay } from "./families-view.js";
import { getPartnerFamily } from "./neighbors.js";
import { getResidenceTier, setResidenceCenterOverride, toggleHiriPolicy } from "./settlements.js";
import {
  addSettlementGoal,
  addSettlementPriority,
  extendSettlementPriority,
  removeSettlementGoal,
  removeSettlementPriority,
  reorderSettlementGoal,
  setSettlementDelegation,
  toggleSettlementGoalPaused,
  updateSettlementClerkPolicy,
  updateSettlementGoal
} from "./clerk.js";
import { buildShip, continueAfterVictory, launchExpedition } from "./maritime.js";
import { sendGiftToFamily } from "./renown.js";
import { mobilizeMilitia, requestNeighborDefenseAid } from "./invasions.js";
import { buildSaveFilename, parseAndValidateSave, serializeSave } from "./save.js";
import { clearAutosave, inspectAutosave, loadAutosave, saveAutosave } from "./autosave.js";
import { tradeWithFamily } from "./commerce.js";
import { collectResourceFind } from "./finds.js";
import {
  acceptProposal,
  declineProposal,
  editProposal,
  setProposalsEnabled
} from "./proposals.js";
import {
  establishEtxeWithMarriage,
  establishUrbanHouseholdMarriage,
  getEligibleEtxeFounders,
  getEligibleEtxeHeirs,
  getMarriageCandidate,
  getMarriageOptions,
  inheritEtxeWithMarriage,
  inheritUrbanHouseholdWithMarriage,
  isEligibleFoundingSpouse,
  isEtxeInheritable,
  validateEtxeFounder
} from "./households.js";
import {
  advanceSeason,
  advanceYear,
  createGame,
  getCurrentSeason,
  getPausedSiteNoteForOccupation,
  isSitePaused,
  movePerson,
  setAssetPaused,
  setOccupation,
  setProjectPaused,
  slaughterAnimal,
  startProject,
  startRoadProject,
  syncWorkersAfterStructureChange
} from "./simulation.js";
import {
  EtxeakSoundscape,
  classifySeasonSummaryCues,
  extractWorkedBuildingKinds,
  resolvePlaceType
} from "./audio.js";
import { createHelpController } from "./help-ui.js";
import { createShortcutManager } from "./shortcuts.js";
import { resolveRoadStart } from "./roads.js";
import {
  clearActiveGameLayers,
  clearCommercePartners,
  clearOtherFamilies,
  clearPlacementTerrain,
  clearRemovalHighlight,
  clearScenarioPreviews,
  closeMapPopups,
  createMap,
  focusOn,
  focusResidenceWithPanelOffset,
  getMapViewportBounds,
  highlightFocusTarget,
  highlightRemovalTarget,
  renderGameState,
  renderMineralDeposits,
  renderOtherFamilies,
  renderPortSites,
  renderResourceFinds,
  showCommercePartners,
  showMarriagePartners,
  showPlacementTerrain,
  showScenarioPreviews,
  updateRoadHoverPreview
} from "./map.js";
import {
  bindStaticActions,
  closeChronicleModal,
  closePanel,
  exitToMenuUI,
  hidePlacement,
  initHudMinimap,
  openAssetPanel,
  openChronicleModal,
  openCommercePanel,
  openBuildPanel,
  openDefensePanel,
  openFamilyPanel,
  openFindPanel,
  openHeirStatusPanel,
  openMarriagePanel,
  openPersonPanel,
  openProjectPanel,
  openProposalsPanel,
  openResidencePanel,
  openResourcePanel,
  openRoadPanel,
  openSavePanel,
  openVoyagesPanel,
  renderAudioPopover,
  renderHud,
  renderHudMinimap,
  renderClerkScenarioSelection,
  renderScenarioSelection,
  renderSeasonTimer,
  setActiveDockAction,
  setChainPlacementActive,
  setCommerceActive,
  setTimeControlsBusy,
  showPlacement,
  showToast,
  showVictoryModal,
  startGameUI,
  triggerLoadSavePicker,
  updateAudioButtonState,
  updateSetupAutosaveUI,
  updateShortcutHints
} from "./ui.js";
import { demolishBuilding, removeRoad } from "./demolition.js";

const DEFAULT_SEASON_SECONDS = 7;
const MIN_SEASON_SECONDS = 1;
const MAX_SEASON_SECONDS = 300;
const TIMER_TICK_MS = 50;

let state = null;
let placementType = null;
let roadPlacementStart = null;
let shiftHeld = false;
let autoplaySeconds = DEFAULT_SEASON_SECONDS;
let autoplayPaused = false;
let remainingMs = autoplaySeconds * 1000;
let deadlineMs = null;
let timerId = null;
let lastSeasonSummary = null;
let suppressSeasonFeedback = false;
let isAdvancingTime = false;
let timeAdvanceCooldownId = null;
let commerceMode = false;
let commerceSelection = { giveResource: null, receiveResource: null, amount: 1 };
let pendingEtxeOpening = null;
let selectedFamilyEtxeId = null;
let familyPanelOpen = false;
let openResidencePanelId = null;
let openPersonPanelId = null;
let openResourcePanelKey = null;
let openAssetPanelId = null;
let openRoadPanelId = null;
let openProjectPanelId = null;
let openFindPanelId = null;
let proposalsPanelOpen = false;
let heirPanelOpen = false;
let voyagesPanelOpen = false;
let defensePanelOpen = false;
let pendingDemolitionTarget = null;
let chronicleOpen = false;
let chronicleFilters = { personId: "all", categoryGroup: "all" };
let hasUnsavedChanges = false;
let autosaveStatus = { ok: null, message: "" };
let autosaveFailureNotified = false;
let audioPopoverOpen = false;
let mobileUrgentExpanded = false;
let chainPlacementActive = false;
let buildPanelOpen = false;
let savePanelOpen = false;
let activeTradePartnerId = null;
let focusedProposalId = null;
let etxePlacementHoverCoords = null;
let lastMinimapHoverAt = 0;

const soundscape = new EtxeakSoundscape({ baseUrl: "." });
const helpController = createHelpController();
const centuryViewer = createCenturyViewerController({
  overlayEl: document.querySelector("#century-overlay"),
  contentEl: document.querySelector("#century-content"),
  closeBtnEl: document.querySelector("#close-century"),
  scenarios: CLERK_CHALLENGE_SCENARIOS,
  onPlayScenario: (scenarioId) => startClerkScenario(scenarioId),
  onPlayCustom: (opts) => startCustomCenturyVillage(opts),
  onClose: () => syncDockHighlight()
});

function renderAudioUi() {
  renderAudioPopover(
    soundscape.getSnapshot(),
    {
      onClose: () => {
        audioPopoverOpen = false;
        renderAudioUi();
      },
      onSelectTrack: async (trackId) => {
        await soundscape.unlockFromGesture();
        soundscape.updatePrefs({ selectedTrack: trackId, musicPaused: false });
      },
      onUpdatePrefs: async (patch) => {
        await soundscape.unlockFromGesture();
        soundscape.updatePrefs(patch);
      },
      onToggleMute: async () => {
        await soundscape.unlockFromGesture();
        soundscape.toggleMute();
      },
      onToggleMusicPause: async () => {
        await soundscape.unlockFromGesture();
        soundscape.updatePrefs({ musicPaused: !soundscape.prefs.musicPaused });
      }
    },
    { open: audioPopoverOpen }
  );
}

soundscape.subscribe(() => {
  if (audioPopoverOpen) renderAudioUi();
  else updateAudioButtonState(soundscape.getSnapshot(), false);
});

const unlockAudioOnce = () => {
  soundscape.unlockFromGesture();
};
window.addEventListener("pointerdown", unlockAudioOnce, { once: true, passive: true });
window.addEventListener("keydown", unlockAudioOnce, { once: true, passive: true });

function triggerBuildingClickSound(kind) {
  if (soundscape.unlocked) {
    soundscape.playBuildingClick(kind);
    return;
  }
  soundscape.unlockFromGesture().then((ok) => {
    if (ok) soundscape.playBuildingClick(kind);
  });
}

const mapContext = createMap(handleMapClick);
initHudMinimap({
  onPanTo: (coords) => {
    if (!state || !Array.isArray(coords)) return;
    focusOn(mapContext, coords, Math.max(mapContext.map.getZoom(), 12.5));
  }
});
mapContext.map.on("moveend zoomend", () => {
  if (state) syncHudMinimap();
});
mapContext.map.on("mousemove", (event) => {
  if (!state) return;
  if (placementType === "road" && roadPlacementStart) {
    updateRoadHoverPreview(mapContext, roadPlacementStart.coords, [event.latlng.lat, event.latlng.lng], state);
    return;
  }
  if (placementType === "etxe") {
    etxePlacementHoverCoords = [event.latlng.lat, event.latlng.lng];
    const now = Date.now();
    if (now - lastMinimapHoverAt >= 85) {
      lastMinimapHoverAt = now;
      syncHudMinimap();
    }
  }
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Shift") shiftHeld = true;
});
window.addEventListener("keyup", (event) => {
  if (event.key === "Shift") shiftHeld = false;
});
window.addEventListener("blur", () => {
  shiftHeld = false;
});

function clearOpenPanelFlags() {
  familyPanelOpen = false;
  buildPanelOpen = false;
  savePanelOpen = false;
  openResidencePanelId = null;
  openPersonPanelId = null;
  openResourcePanelKey = null;
  openAssetPanelId = null;
  openRoadPanelId = null;
  openProjectPanelId = null;
  openFindPanelId = null;
  proposalsPanelOpen = false;
  heirPanelOpen = false;
  voyagesPanelOpen = false;
  defensePanelOpen = false;
  focusedProposalId = null;
  pendingDemolitionTarget = null;
  clearRemovalHighlight(mapContext);
}

function getProposalFocusTarget(proposalId = null) {
  if (!state?.proposals?.items?.length) return null;
  const item =
    (proposalId && state.proposals.items.find((entry) => entry.id === proposalId)) ??
    state.proposals.items[0];
  if (!item) return null;
  const explicitRes = item.residenceId
    ? (state.residences ?? []).find((entry) => entry.id === item.residenceId)
    : null;
  const founder = item.manId ? (state.people ?? []).find((entry) => entry.id === item.manId) : null;
  const founderRes = founder?.residenceId
    ? (state.residences ?? []).find((entry) => entry.id === founder.residenceId)
    : null;
  const targetRes = explicitRes ?? founderRes ?? state.residences?.[0] ?? null;
  return { item, targetRes, isNewEtxe: !explicitRes };
}

function focusCameraOnProposal(proposalId = null) {
  const target = getProposalFocusTarget(proposalId);
  if (!target?.targetRes?.coords) return;
  focusedProposalId = target.item.id;
  focusResidenceWithPanelOffset(mapContext, target.targetRes.coords, {
    zoom: target.isNewEtxe ? 13 : 14,
    sidePanelOpen: true
  });
  highlightFocusTarget(mapContext, target.targetRes.coords);
}

function syncHudMinimap() {
  if (!state) return;
  let focusResidenceId = null;
  let focusCoords = null;
  let focusLabel = "";
  let selectedPartnerId = null;
  let showBuildRadii = false;

  if (placementType === "etxe") {
    showBuildRadii = true;
    focusResidenceId = selectedFamilyEtxeId ?? state.residences?.[0]?.id ?? null;
    focusLabel = "New etxe range";
  } else if (pendingEtxeOpening) {
    focusResidenceId = pendingEtxeOpening.residenceId;
    selectedPartnerId = pendingEtxeOpening.partnerId;
    showBuildRadii = pendingEtxeOpening.mode !== "inherit";
  } else if (proposalsPanelOpen) {
    const target = getProposalFocusTarget(focusedProposalId);
    if (target?.targetRes) {
      focusResidenceId = target.targetRes.id;
      focusLabel = target.isNewEtxe ? "New etxe zone" : target.targetRes.name;
      selectedPartnerId = target.item.partnerId ?? null;
      showBuildRadii = target.isNewEtxe || target.targetRes.opened === false;
    }
  } else if (openResidencePanelId) {
    focusResidenceId = openResidencePanelId;
  } else if (commerceMode && activeTradePartnerId) {
    selectedPartnerId = activeTradePartnerId;
  }

  renderHudMinimap(state, {
    scope: "family",
    focusResidenceId,
    focusCoords,
    focusLabel,
    selectedPartnerId,
    partnerScenarios: getPartnerFamilies(),
    placementMode: placementType,
    placementHoverCoords: placementType === "etxe" ? etxePlacementHoverCoords : null,
    showBuildRadii,
    viewportBounds: getMapViewportBounds(mapContext)
  });
}

function syncDockHighlight() {
  if (chronicleOpen) {
    setActiveDockAction("chronicle");
  } else if (placementType === "road") {
    setActiveDockAction("road");
  } else if (buildPanelOpen) {
    setActiveDockAction("build");
  } else if (familyPanelOpen || heirPanelOpen || proposalsPanelOpen) {
    setActiveDockAction("family");
  } else if (voyagesPanelOpen) {
    setActiveDockAction("voyages");
  } else if (savePanelOpen) {
    setActiveDockAction("save");
  } else {
    setActiveDockAction(null);
  }
}

function renderHudState() {
  if (!state) return;
  renderHud(state, lastSeasonSummary, {
    activeResourceKey: familyPanelOpen ? "people" : openResourcePanelKey,
    mobileUrgentExpanded,
    suppressFeedback: suppressSeasonFeedback,
    proposalHandlers,
    invasionHandlers,
    foodHandlers: {
      onOpenFood: () => openResourceView("food")
    },
    successionHandlers: {
      onArrangeInheritance: (residenceId) => {
        clearOpenPanelFlags();
        openCoupleSelectionFlow(residenceId, { mode: "inherit" });
        renderHudState();
      },
      onOpenFamily: (residenceId) => {
        selectedFamilyEtxeId = residenceId;
        openFamilyView();
      }
    }
  });
  syncDockHighlight();
  syncHudMinimap();
}

function openFamilyView() {
  if (!state) return;
  clearOpenPanelFlags();
  clearExternalFamilyMode();
  if (!state.residences.some((entry) => entry.id === selectedFamilyEtxeId)) {
    selectedFamilyEtxeId = state.residences[0]?.id ?? null;
  }
  familyPanelOpen = true;
  openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
  renderHudState();
}

function openResourceView(key) {
  if (!state) return;
  if (key === "people") {
    if (familyPanelOpen) {
      familyPanelOpen = false;
      closePanel();
      renderHudState();
    } else {
      openFamilyView();
    }
    return;
  }
  if (openResourcePanelKey === key) {
    openResourcePanelKey = null;
    closePanel();
    renderHudState();
    return;
  }
  clearOpenPanelFlags();
  clearExternalFamilyMode();
  openResourcePanelKey = key;
  openResourcePanel(state, key, resourceHandlers, lastSeasonSummary);
  renderHudState();
}

function openBuildView() {
  if (!state) return;
  if (buildPanelOpen) {
    buildPanelOpen = false;
    closePanel();
    renderHudState();
    return;
  }
  clearOpenPanelFlags();
  clearExternalFamilyMode();
  buildPanelOpen = true;
  openBuildPanel(state, beginPlacement);
  renderHudState();
}

function openVoyagesView() {
  if (!state) return;
  if (voyagesPanelOpen) {
    voyagesPanelOpen = false;
    closePanel();
    renderHudState();
    return;
  }
  clearOpenPanelFlags();
  clearExternalFamilyMode();
  voyagesPanelOpen = true;
  openVoyagesPanel(state, voyageHandlers);
  renderHudState();
}

function openChronicleView(personId = "all") {
  if (!state) return;
  chronicleFilters = { personId: personId ?? "all", categoryGroup: "all" };
  chronicleOpen = true;
  openChronicleModal(state, chronicleHandlers, chronicleFilters);
  syncDockHighlight();
}

const shortcuts = createShortcutManager({
  isModalOpen: () => helpController.isOpen() || chronicleOpen || centuryViewer.isOpen(),
  isMapFocused: () => document.activeElement?.id === "map",
  onPanMap: (dx, dy) => mapContext?.map?.panBy([dx, dy]),
  onZoomMap: (delta) => (delta > 0 ? mapContext?.map?.zoomIn() : mapContext?.map?.zoomOut()),
  onEscape: () => {
    if (helpController.handleEscape()) return true;
    if (centuryViewer.isOpen()) {
      centuryViewer.close();
      return true;
    }
    if (audioPopoverOpen) {
      audioPopoverOpen = false;
      renderAudioUi();
      return true;
    }
    if (chronicleOpen) {
      chronicleOpen = false;
      closeChronicleModal();
      syncDockHighlight();
      return true;
    }
    if (placementType) {
      cancelPlacement();
      return true;
    }
    if (commerceMode) {
      toggleCommerce();
      return true;
    }
    if (
      familyPanelOpen ||
      buildPanelOpen ||
      savePanelOpen ||
      openResidencePanelId ||
      openPersonPanelId ||
      openResourcePanelKey ||
      openAssetPanelId ||
      openRoadPanelId ||
      openProjectPanelId ||
      openFindPanelId ||
      proposalsPanelOpen ||
      heirPanelOpen ||
      voyagesPanelOpen ||
      defensePanelOpen ||
      pendingEtxeOpening
    ) {
      clearOpenPanelFlags();
      closePanel();
      if (pendingEtxeOpening) clearExternalFamilyMode();
      renderHudState();
      return true;
    }
    return false;
  },
  onChange: (prefs) => updateShortcutHints(prefs),
  handlers: {
    nextYear: () => handleNextYear(),
    nextSeason: () => handleNextSeason(),
    togglePause: () => toggleAutoplay(),
    openFamily: () => openFamilyView(),
    openBuild: () => openBuildView(),
    startRoad: () => {
      if (!state) return;
      if (placementType === "road") cancelPlacement();
      else {
        clearOpenPanelFlags();
        beginPlacement("road");
        renderHudState();
      }
    },
    toggleTrade: () => toggleCommerce(),
    openVoyages: () => openVoyagesView(),
    openChronicle: () => openChronicleView(),
    openSave: () => handleOpenSave(),
    openGuide: () => helpController.openGuide({ triggerEl: document.querySelector("#guide-button") }),
    toggleMute: async () => {
      await soundscape.unlockFromGesture();
      const muted = soundscape.toggleMute();
      showToast(muted ? "Audio muted." : "Audio unmuted.");
    },
    recenterHome: () => {
      const coords = state?.residences?.[0]?.coords;
      if (coords) focusOn(mapContext, coords, 13);
    }
  }
});

bindStaticActions({
  onFamily: openFamilyView,
  onSelectResource: openResourceView,
  onBuild: openBuildView,
  onStartRoad: () => {
    if (!state) return;
    if (placementType === "road") {
      cancelPlacement();
      return;
    }
    clearOpenPanelFlags();
    beginPlacement("road");
    renderHudState();
  },
  onVoyages: openVoyagesView,
  onCommerce: toggleCommerce,
  onOpenHeirStatus: () => {
    if (!state) return;
    clearOpenPanelFlags();
    clearExternalFamilyMode();
    heirPanelOpen = true;
    openHeirStatusPanel(state, { onOpenPerson: resourceHandlers.onOpenPerson });
    renderHudState();
  },
  onOpenChronicle: () => openChronicleView(),
  onCloseChronicle: () => {
    chronicleOpen = false;
    syncDockHighlight();
  },
  onOpenSave: handleOpenSave,
  onResumeAutosave: handleResumeAutosave,
  onLoadSaveFile: handleLoadSaveFile,
  onSlaughter: handleSlaughter,
  onNextYear: handleNextYear,
  onNextSeason: handleNextSeason,
  onToggleAutoplay: toggleAutoplay,
  onTimerSeconds: setAutoplaySeconds,
  onReselectRoadStart: reselectRoadStart,
  onToggleChainPlacement: () => {
    chainPlacementActive = !chainPlacementActive;
    setChainPlacementActive(chainPlacementActive);
    showToast(chainPlacementActive ? "Chain placement ON." : "Chain placement OFF.");
  },
  onToggleUrgentTray: () => {
    mobileUrgentExpanded = !mobileUrgentExpanded;
    renderHudState();
  },
  onToggleAudioPopover: async () => {
    await soundscape.unlockFromGesture();
    audioPopoverOpen = !audioPopoverOpen;
    renderAudioUi();
  },
  onOpenGuide: (triggerEl) => {
    helpController.openGuide({ triggerEl });
  },
  onOpenCentury: () => {
    centuryViewer.open();
  },
  onOpenShortcuts: (triggerEl) => {
    shortcuts.openModal(triggerEl);
  },
  onHelpDomUpdated: () => helpController.bindInfoTriggers(document),
  onCancelPlacement: cancelPlacement,
  onKeepPlaying: () => {
    if (!state) return;
    continueAfterVictory(state);
    hasUnsavedChanges = true;
    persistAutosave();
    refresh();
    showToast("Terra Nova & Circumnavigation unlocked!");
  },
  onClosePanel: () => {
    clearOpenPanelFlags();
    if (pendingEtxeOpening) {
      clearExternalFamilyMode();
    } else if (commerceMode) {
      activeTradePartnerId = null;
      clearRemovalHighlight(mapContext);
    }
    renderHudState();
  }
});

function getPartnerFamilies() {
  return STARTING_SCENARIOS.map((scenario) => getPartnerFamily(state, scenario.id, STARTING_SCENARIOS));
}

function persistAutosave({ notifyOnError = true } = {}) {
  if (!state) return { ok: false };
  const result = saveAutosave(state);
  autosaveStatus = result;
  if (result.ok) {
    autosaveFailureNotified = false;
  } else if (notifyOnError && !autosaveFailureNotified) {
    autosaveFailureNotified = true;
    showToast(result.message);
  }
  return result;
}

function restoreGameState(restoredState, { pause = true, toastMessage = "", resetTimer = true } = {}) {
  state = restoredState;
  lastSeasonSummary = null;
  placementType = null;
  roadPlacementStart = null;
  commerceMode = false;
  pendingEtxeOpening = null;
  clearOpenPanelFlags();
  mobileUrgentExpanded = false;
  chainPlacementActive = false;
  setChainPlacementActive(false);
  chronicleOpen = false;
  chronicleFilters = { personId: "all", categoryGroup: "all" };
  closeChronicleModal();
  selectedFamilyEtxeId = state.residences[0]?.id ?? null;
  hasUnsavedChanges = false;

  closePanel();
  clearPlacementTerrain(mapContext);
  hidePlacement();
  setCommerceActive(false);
  clearCommercePartners(mapContext);
  clearScenarioPreviews(mapContext);
  if (pause) {
    autoplayPaused = true;
    clearTimer();
    deadlineMs = null;
    remainingMs = autoplaySeconds * 1000;
  }
  startGameUI(state);
  soundscape.setScene({
    season: getCurrentSeason(state),
    place: resolvePlaceType(state),
    activeWorkKinds: [],
    paused: autoplayPaused
  });
  if (state.residences?.[0]?.coords) {
    focusOn(mapContext, state.residences[0].coords, 13);
  }
  refresh();
  if (resetTimer && !pause) {
    resetAutoplayCountdown();
  } else {
    renderTimer();
  }
  updateShortcutHints(shortcuts.getPrefs());
  updateAudioButtonState(soundscape.getSnapshot(), audioPopoverOpen);
  if (toastMessage) {
    showToast(toastMessage);
  }
}

function handleResumeAutosave() {
  const loaded = loadAutosave();
  if (!loaded.ok) {
    updateSetupAutosaveUI(inspectAutosave());
    showToast(loaded.message || "No autosaved game found.");
    return;
  }
  autosaveStatus = { ok: true, savedAt: loaded.summary?.exportedAt ?? null };
  restoreGameState(loaded.state, {
    pause: true,
    toastMessage: `Resumed ${loaded.summary.familyName} (paused).`,
    resetTimer: false
  });
}

function initApp() {
  helpController.bindInfoTriggers(document);
  updateShortcutHints(shortcuts.getPrefs());
  updateAudioButtonState(soundscape.getSnapshot(), audioPopoverOpen);
  renderScenarioSelection(STARTING_SCENARIOS, startScenario);
  renderClerkScenarioSelection(CLERK_CHALLENGE_SCENARIOS, STARTING_SCENARIOS, {
    onPlay: startClerkScenario,
    onInspect: (scenarioId) => centuryViewer.open({ tab: "replay", scenarioId })
  });
  const initialAutosave = loadAutosave();
  if (initialAutosave.ok) {
    autosaveStatus = { ok: true, savedAt: initialAutosave.summary?.exportedAt ?? null };
    restoreGameState(initialAutosave.state, {
      pause: true,
      toastMessage: `Resumed ${initialAutosave.summary.familyName} (paused).`,
      resetTimer: false
    });
    return;
  }

  if (initialAutosave.corrupt) {
    showToast(initialAutosave.message);
  } else if (initialAutosave.unavailable) {
    autosaveStatus = { ok: false, message: initialAutosave.message };
  }
  showScenarioPreviews(mapContext, STARTING_SCENARIOS, startScenario);
  updateSetupAutosaveUI(inspectAutosave());
  renderTimer();
}

function launchPreparedGame(nextState, focusCoords, toastMessage) {
  state = nextState;
  lastSeasonSummary = null;
  commerceMode = false;
  pendingEtxeOpening = null;
  selectedFamilyEtxeId = state.residences[0]?.id ?? null;
  clearOpenPanelFlags();
  mobileUrgentExpanded = false;
  chainPlacementActive = false;
  setChainPlacementActive(false);
  chronicleOpen = false;
  chronicleFilters = { personId: "all", categoryGroup: "all" };
  closeChronicleModal();
  centuryViewer.close();
  hasUnsavedChanges = true;
  autoplayPaused = false;
  setCommerceActive(false);
  clearCommercePartners(mapContext);
  clearScenarioPreviews(mapContext);
  startGameUI(state);
  soundscape.setScene({
    season: getCurrentSeason(state),
    place: resolvePlaceType(state),
    activeWorkKinds: [],
    paused: autoplayPaused
  });
  updateShortcutHints(shortcuts.getPrefs());
  updateAudioButtonState(soundscape.getSnapshot(), audioPopoverOpen);
  if (focusCoords) focusOn(mapContext, focusCoords, 13);
  refreshMap();
  resetAutoplayCountdown();
  persistAutosave();
  if (toastMessage) showToast(toastMessage);
}

function startClerkScenario(scenarioId) {
  const sc = getClerkScenarioById(scenarioId);
  if (!sc) return;

  const existingAutosave = inspectAutosave();
  if (existingAutosave.hasSave) {
    const confirmed = window.confirm(
      `Start Era 3 scenario "${sc.title}"? This will replace your autosaved game (${existingAutosave.label}).`
    );
    if (!confirmed) {
      showToast("Kept your autosaved game intact.");
      return;
    }
  }

  const nextState = createClerkScenarioGame(scenarioId, { includeNeighbors: true, includeFinds: true });
  if (!nextState) return;
  launchPreparedGame(nextState, nextState.residences?.[0]?.coords, `${sc.title} begins in Spring ${nextState.date.year}.`);
}

function startCustomCenturyVillage({ baseScenarioId, seed, strategyId } = {}) {
  const existingAutosave = inspectAutosave();
  if (existingAutosave.hasSave) {
    const confirmed = window.confirm(
      `Start this custom Era 3 simulation? This will replace your autosaved game (${existingAutosave.label}).`
    );
    if (!confirmed) {
      showToast("Kept your autosaved game intact.");
      return;
    }
  }

  const nextState = createEra3VillageState({
    baseScenarioId,
    seed,
    strategyId,
    includeNeighbors: true,
    includeFinds: true,
    scenarios: STARTING_SCENARIOS
  });
  launchPreparedGame(nextState, nextState.residences?.[0]?.coords, `${nextState.familyName} (seed ${seed}) begins in Spring ${nextState.date.year}.`);
}

function startScenario(scenarioId) {
  const scenario = STARTING_SCENARIOS.find((entry) => entry.id === scenarioId);
  if (!scenario) return;

  const existingAutosave = inspectAutosave();
  if (existingAutosave.hasSave) {
    const confirmed = window.confirm(
      `Start a new game as ${scenario.familyName}? This will replace your autosaved game (${existingAutosave.label}).`
    );
    if (!confirmed) {
      showToast("Kept your autosaved game intact.");
      return;
    }
  }

  launchPreparedGame(createGame(scenario), scenario.center, `${scenario.familyName} begins in Spring 1100.`);
}

function refresh() {
  if (!state) return;
  renderHudState();
  renderTimer();
  refreshMap();
  if (familyPanelOpen) {
    if (!state.residences.some((entry) => entry.id === selectedFamilyEtxeId)) {
      selectedFamilyEtxeId = state.residences[0]?.id ?? null;
    }
    openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
  } else if (pendingEtxeOpening) {
    const residence = state.residences.find((entry) => entry.id === pendingEtxeOpening.residenceId);
    const stillValid =
      pendingEtxeOpening.mode === "inherit"
        ? Boolean(residence && residence.opened && isEtxeInheritable(state, residence))
        : Boolean(residence && !residence.opened);
    if (!stillValid) {
      clearExternalFamilyMode();
      closePanel();
    } else {
      openCoupleSelectionFlow(residence.id, {
        mode: pendingEtxeOpening.mode,
        preserveSelection: true
      });
    }
  } else if (openResidencePanelId) {
    const residence = state.residences.find((entry) => entry.id === openResidencePanelId && entry.opened);
    if (!residence) {
      openResidencePanelId = null;
      pendingDemolitionTarget = null;
      clearRemovalHighlight(mapContext);
    } else {
      openResidencePanel(state, residence.id, residenceHandlers, {
        confirmingDemolition:
          pendingDemolitionTarget?.kind === "residence" && pendingDemolitionTarget?.id === residence.id
      });
    }
  } else if (openAssetPanelId) {
    const kept = openAssetPanel(state, openAssetPanelId, demolitionHandlers, {
      confirming: pendingDemolitionTarget?.kind === "asset" && pendingDemolitionTarget?.id === openAssetPanelId
    });
    if (!kept) {
      openAssetPanelId = null;
      closePanel();
    }
  } else if (openRoadPanelId) {
    const kept = openRoadPanel(state, openRoadPanelId, demolitionHandlers, {
      confirming: pendingDemolitionTarget?.kind === "road" && pendingDemolitionTarget?.id === openRoadPanelId
    });
    if (!kept) {
      openRoadPanelId = null;
      closePanel();
    }
  } else if (openProjectPanelId) {
    const kept = openProjectPanel(state, openProjectPanelId, demolitionHandlers, {
      confirming: pendingDemolitionTarget?.kind === "project" && pendingDemolitionTarget?.id === openProjectPanelId
    });
    if (!kept) {
      openProjectPanelId = null;
      closePanel();
    }
  } else if (openFindPanelId) {
    const kept = openFindPanel(state, openFindPanelId, findHandlers);
    if (!kept) {
      openFindPanelId = null;
      closePanel();
    }
  } else if (proposalsPanelOpen) {
    openProposalsPanel(state, getPartnerFamilies(), proposalHandlers);
  } else if (voyagesPanelOpen) {
    openVoyagesPanel(state, voyageHandlers);
  } else if (defensePanelOpen) {
    openDefensePanel(state, getPartnerFamilies(), invasionHandlers);
  } else if (heirPanelOpen) {
    openHeirStatusPanel(state, { onOpenPerson: resourceHandlers.onOpenPerson });
  } else if (openPersonPanelId) {
    const keptOpen = openPersonPanel(state, openPersonPanelId, personHandlers, lastSeasonSummary);
    if (!keptOpen) {
      openPersonPanelId = null;
      closePanel();
    }
  } else if (openResourcePanelKey) {
    openResourcePanel(state, openResourcePanelKey, resourceHandlers, lastSeasonSummary);
  }
  if (chronicleOpen) {
    openChronicleModal(state, chronicleHandlers, chronicleFilters, { preserveScroll: true });
  }
}

function refreshMap() {
  if (!state) return;
  renderMineralDeposits(mapContext, state);
  renderPortSites(mapContext, state);
  renderResourceFinds(mapContext, state, {
    interactive: !commerceMode && !pendingEtxeOpening,
    onSelectFind: (findId) => {
      if (placementType) return;
      familyPanelOpen = false;
      openResidencePanelId = null;
      openPersonPanelId = null;
      openResourcePanelKey = null;
      openAssetPanelId = null;
      openRoadPanelId = null;
      openProjectPanelId = null;
      proposalsPanelOpen = false;
      heirPanelOpen = false;
      pendingDemolitionTarget = null;
      clearRemovalHighlight(mapContext);
      openFindPanelId = findId;
      openFindPanel(state, findId, findHandlers);
      renderHudState();
    }
  });
  if (!commerceMode && !pendingEtxeOpening) {
    renderOtherFamilies(mapContext, getOtherFamiliesForDisplay(state, STARTING_SCENARIOS));
  } else {
    clearOtherFamilies(mapContext);
  }
  renderGameState(mapContext, state, {
    onResidence: (residenceId) => {
      if (placementType) return;
      familyPanelOpen = false;
      openPersonPanelId = null;
      openResourcePanelKey = null;
      openAssetPanelId = null;
      openRoadPanelId = null;
      openProjectPanelId = null;
      openFindPanelId = null;
      proposalsPanelOpen = false;
      heirPanelOpen = false;
      pendingDemolitionTarget = null;
      clearRemovalHighlight(mapContext);
      const residence = state.residences.find((entry) => entry.id === residenceId);
      if (!residence) return;
      triggerBuildingClickSound(getResidenceTier(residence));
      if (!residence.opened) {
        openUnopenedEtxeFlow(residence.id);
        renderHudState();
        return;
      }
      if (pendingEtxeOpening) {
        clearExternalFamilyMode();
      }
      openResidencePanelId = residence.id;
      openResidencePanel(state, residence.id, residenceHandlers);
      renderHudState();
    },
    onAsset: (assetId) => {
      if (placementType) return;
      familyPanelOpen = false;
      openResidencePanelId = null;
      openPersonPanelId = null;
      openResourcePanelKey = null;
      openRoadPanelId = null;
      openProjectPanelId = null;
      openFindPanelId = null;
      proposalsPanelOpen = false;
      heirPanelOpen = false;
      pendingDemolitionTarget = null;
      clearRemovalHighlight(mapContext);
      if (pendingEtxeOpening) {
        clearExternalFamilyMode();
      }
      const clickedAsset = state.assets.find((entry) => entry.id === assetId);
      triggerBuildingClickSound(clickedAsset?.type ?? "field");
      openAssetPanelId = assetId;
      openAssetPanel(state, assetId, demolitionHandlers, { confirming: false });
      renderHudState();
    },
    onRoad: (roadId) => {
      if (placementType) return;
      familyPanelOpen = false;
      openResidencePanelId = null;
      openPersonPanelId = null;
      openResourcePanelKey = null;
      openAssetPanelId = null;
      openProjectPanelId = null;
      openFindPanelId = null;
      proposalsPanelOpen = false;
      heirPanelOpen = false;
      pendingDemolitionTarget = null;
      clearRemovalHighlight(mapContext);
      if (pendingEtxeOpening) {
        clearExternalFamilyMode();
      }
      triggerBuildingClickSound("road");
      openRoadPanelId = roadId;
      openRoadPanel(state, roadId, demolitionHandlers, { confirming: false });
      renderHudState();
    },
    onProject: (projectId) => {
      if (placementType) return;
      familyPanelOpen = false;
      openResidencePanelId = null;
      openPersonPanelId = null;
      openResourcePanelKey = null;
      openAssetPanelId = null;
      openRoadPanelId = null;
      openFindPanelId = null;
      proposalsPanelOpen = false;
      heirPanelOpen = false;
      pendingDemolitionTarget = null;
      clearRemovalHighlight(mapContext);
      if (pendingEtxeOpening) {
        clearExternalFamilyMode();
      }
      triggerBuildingClickSound("project");
      openProjectPanelId = projectId;
      openProjectPanel(state, projectId, demolitionHandlers, { confirming: false });
      renderHudState();
    },
    onPerson: (personId) => {
      if (placementType) return;
      familyPanelOpen = false;
      openResidencePanelId = null;
      openResourcePanelKey = null;
      openAssetPanelId = null;
      openRoadPanelId = null;
      openProjectPanelId = null;
      openFindPanelId = null;
      proposalsPanelOpen = false;
      if (pendingEtxeOpening) {
        clearExternalFamilyMode();
      }
      openPersonPanelId = personId;
      if (!openPersonPanel(state, personId, personHandlers, lastSeasonSummary)) {
        openPersonPanelId = null;
      }
      renderHudState();
    },
    seasonSummary: lastSeasonSummary
  });
}

const familyHandlers = {
  onSelectEtxe(residenceId) {
    const residence = state?.residences?.find((entry) => entry.id === residenceId);
    if (!residence) return;
    selectedFamilyEtxeId = residence.id;
    familyPanelOpen = true;
    openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
  },
  onOpenResidence(residenceId) {
    const residence = state?.residences?.find((entry) => entry.id === residenceId);
    if (!residence) return;
    triggerBuildingClickSound(getResidenceTier(residence));
    familyPanelOpen = false;
    openPersonPanelId = null;
    openResourcePanelKey = null;
    if (!residence.opened) {
      openCoupleSelectionFlow(residence.id, { mode: "open" });
      renderHudState();
      return;
    }
    if (pendingEtxeOpening) {
      clearExternalFamilyMode();
    }
    openResidencePanelId = residence.id;
    openResidencePanel(state, residence.id, residenceHandlers);
    renderHudState();
  },
  onStartInheritance(residenceId) {
    familyPanelOpen = false;
    openPersonPanelId = null;
    openResourcePanelKey = null;
    openCoupleSelectionFlow(residenceId, { mode: "inherit" });
    renderHudState();
  },
  onOccupation(personId, occupation) {
    if (setOccupation(state, personId, occupation)) {
      const person = state.people.find((entry) => entry.id === personId);
      const pausedNote = person ? getPausedSiteNoteForOccupation(state, person.residenceId, occupation) : null;
      if (pausedNote) showToast(pausedNote);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
      openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
    }
  },
  onMovePerson(personId, residenceId) {
    if (movePerson(state, personId, residenceId)) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
      openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
    } else {
      showToast("That etxe is full or has not been opened yet.");
      openFamilyPanel(state, familyHandlers, { selectedResidenceId: selectedFamilyEtxeId });
    }
  },
  onToggleProposals(enabled) {
    proposalHandlers.onToggleProposals(enabled);
  },
  onOpenProposals() {
    proposalHandlers.onOpenProposals();
  }
};

const proposalHandlers = {
  onToggleProposals(enabled) {
    if (!state) return;
    setProposalsEnabled(state, enabled, getPartnerFamilies());
    hasUnsavedChanges = true;
    persistAutosave();
    refresh();
    showToast(enabled ? "Household proposals enabled." : "Household proposals disabled.");
  },
  onOpenProposals() {
    if (!state) return;
    familyPanelOpen = false;
    openResidencePanelId = null;
    openPersonPanelId = null;
    openResourcePanelKey = null;
    openAssetPanelId = null;
    openRoadPanelId = null;
    openProjectPanelId = null;
    openFindPanelId = null;
    heirPanelOpen = false;
    pendingDemolitionTarget = null;
    clearRemovalHighlight(mapContext);
    proposalsPanelOpen = true;
    openProposalsPanel(state, getPartnerFamilies(), proposalHandlers);
    focusCameraOnProposal(focusedProposalId);
    renderHudState();
  },
  onLocateProposal(proposalId) {
    if (!state) return;
    focusCameraOnProposal(proposalId);
    syncHudMinimap();
  },
  onEditProposal(proposalId, patch) {
    if (!state) return;
    focusedProposalId = proposalId;
    editProposal(state, proposalId, patch, getPartnerFamilies());
    hasUnsavedChanges = true;
    persistAutosave();
    openProposalsPanel(state, getPartnerFamilies(), proposalHandlers);
    focusCameraOnProposal(proposalId);
    renderHudState();
  },
  onAcceptProposal(proposalId) {
    if (!state) return;
    const result = acceptProposal(state, proposalId, getPartnerFamilies());
    showToast(result.message);
    if (!result.ok) {
      openProposalsPanel(state, getPartnerFamilies(), proposalHandlers);
      renderHudState();
      return;
    }
    if (result.requiresSitePlacement) {
      proposalsPanelOpen = false;
      closePanel();
      beginPlacement("etxe");
      renderHudState();
      return;
    }
    hasUnsavedChanges = true;
    persistAutosave();
    refresh();
  },
  onDeclineProposal(proposalId) {
    if (!state) return;
    declineProposal(state, proposalId);
    hasUnsavedChanges = true;
    persistAutosave();
    refresh();
    showToast("Proposal declined.");
  }
};

const demolitionHandlers = {
  onTogglePauseAsset(assetId) {
    if (!state) return;
    const asset = state.assets.find((entry) => entry.id === assetId);
    if (!asset) return;
    const result = setAssetPaused(state, assetId, !isSitePaused(asset));
    showToast(result.message);
    if (!result.ok) return;
    hasUnsavedChanges = true;
    persistAutosave();
    refresh();
  },
  onTogglePauseProject(projectId) {
    if (!state) return;
    const project = (state.projects ?? []).find((entry) => entry.id === projectId);
    if (!project) return;
    const result = setProjectPaused(state, projectId, !isSitePaused(project));
    showToast(result.message);
    if (!result.ok) return;
    hasUnsavedChanges = true;
    persistAutosave();
    refresh();
  },
  onRequestConfirm(kind, id, inspection) {
    if (!state || !inspection?.ok) return;
    pendingDemolitionTarget = { kind, id };
    highlightRemovalTarget(mapContext, inspection);
    refresh();
  },
  onCancelConfirm(kind, id) {
    pendingDemolitionTarget = null;
    clearRemovalHighlight(mapContext);
    refresh();
  },
  onRemoveRoad(roadId) {
    if (!state) return;
    const result = removeRoad(state, roadId, STARTING_SCENARIOS);
    showToast(result.message);
    if (!result.ok) return;
    pendingDemolitionTarget = null;
    openRoadPanelId = null;
    clearRemovalHighlight(mapContext);
    hasUnsavedChanges = true;
    persistAutosave();
    closePanel();
    refresh();
  },
  onDemolish(kind, id) {
    if (!state) return;
    const result = demolishBuilding(state, kind, id);
    showToast(result.message);
    if (!result.ok) return;
    pendingDemolitionTarget = null;
    if (kind === "asset") openAssetPanelId = null;
    if (kind === "residence") openResidencePanelId = null;
    if (kind === "project") openProjectPanelId = null;
    clearRemovalHighlight(mapContext);
    hasUnsavedChanges = true;
    persistAutosave();
    closePanel();
    refresh();
  }
};

const residenceHandlers = {
  onRequestConfirm: demolitionHandlers.onRequestConfirm,
  onCancelConfirm: demolitionHandlers.onCancelConfirm,
  onDemolish: demolitionHandlers.onDemolish,
  onSelectFounder(manId) {
    if (!state || !pendingEtxeOpening) return;
    const man = state.people.find((person) => person.id === manId && person.alive);
    if (!validateEtxeFounder(man).ok) return;
    pendingEtxeOpening.manId = man.id;
    openCoupleSelectionFlow(pendingEtxeOpening.residenceId, {
      mode: pendingEtxeOpening.mode,
      preserveSelection: true
    });
  },
  onSelectWife(scenarioId) {
    handleSelectMarriagePartner(scenarioId);
  },
  onStartInheritance(residenceId) {
    openCoupleSelectionFlow(residenceId, { mode: "inherit" });
  },
  onFocusCoords(coords) {
    if (!Array.isArray(coords)) return;
    focusResidenceWithPanelOffset(mapContext, coords, { zoom: 14, sidePanelOpen: true });
    highlightFocusTarget(mapContext, coords);
    syncHudMinimap();
  },
  onCancelInheritance(residenceId) {
    clearExternalFamilyMode();
    openResidencePanelId = residenceId;
    openResidencePanel(state, residenceId, residenceHandlers);
  },
  onOccupation(personId, occupation) {
    if (!state) return;
    if (setOccupation(state, personId, occupation)) {
      const person = state.people.find((entry) => entry.id === personId);
      const pausedNote = person ? getPausedSiteNoteForOccupation(state, person.residenceId, occupation) : null;
      if (pausedNote) showToast(pausedNote);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onMovePerson(personId, residenceId) {
    if (!state) return;
    if (movePerson(state, personId, residenceId)) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    } else {
      showToast("That etxe is full or has not been opened yet.");
      if (openResidencePanelId) {
        openResidencePanel(state, openResidencePanelId, residenceHandlers);
      }
    }
  },
  onToggleHiriPolicy(residenceId, policyId) {
    if (!state) return;
    const result = toggleHiriPolicy(state, residenceId, policyId);
    showToast(result.message);
    if (result.ok) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onSetCenterOverride(residenceId, centerId) {
    if (!state) return;
    const result = setResidenceCenterOverride(state, residenceId, centerId);
    showToast(result.message);
    if (result.ok) {
      syncWorkersAfterStructureChange(state);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    } else if (openResidencePanelId) {
      openResidencePanel(state, openResidencePanelId, residenceHandlers);
    }
  },
  onToggleClerkDelegation(residenceId, enabled) {
    if (!state) return;
    const result = setSettlementDelegation(state, residenceId, enabled);
    showToast(result.message);
    if (result.ok) {
      syncWorkersAfterStructureChange(state);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onUpdateClerkPolicy(residenceId, patch) {
    if (!state) return;
    const result = updateSettlementClerkPolicy(state, residenceId, patch);
    showToast(result.message);
    if (result.ok) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onAddClerkPriority(residenceId, kind) {
    if (!state) return;
    const result = addSettlementPriority(state, residenceId, kind);
    showToast(result.message);
    if (result.ok) {
      syncWorkersAfterStructureChange(state);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onExtendClerkPriority(residenceId, priorityId) {
    if (!state) return;
    const result = extendSettlementPriority(state, residenceId, priorityId, 1);
    showToast(result.message);
    if (result.ok) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onRemoveClerkPriority(residenceId, priorityId) {
    if (!state) return;
    const result = removeSettlementPriority(state, residenceId, priorityId);
    showToast(result.message);
    if (result.ok) {
      syncWorkersAfterStructureChange(state);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onAddClerkGoal(residenceId, goalInput) {
    if (!state) return;
    const result = addSettlementGoal(state, residenceId, goalInput);
    showToast(result.message);
    if (result.ok) {
      syncWorkersAfterStructureChange(state);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onReorderClerkGoal(residenceId, goalId, delta) {
    if (!state) return;
    const result = reorderSettlementGoal(state, residenceId, goalId, delta);
    if (result.ok) {
      syncWorkersAfterStructureChange(state);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onToggleClerkGoalPaused(residenceId, goalId) {
    if (!state) return;
    const result = toggleSettlementGoalPaused(state, residenceId, goalId);
    showToast(result.message);
    if (result.ok) {
      syncWorkersAfterStructureChange(state);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onUpdateClerkGoal(residenceId, goalId, patch) {
    if (!state) return;
    const result = updateSettlementGoal(state, residenceId, goalId, patch);
    showToast(result.message);
    if (result.ok) {
      syncWorkersAfterStructureChange(state);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onRemoveClerkGoal(residenceId, goalId) {
    if (!state) return;
    const result = removeSettlementGoal(state, residenceId, goalId);
    showToast(result.message);
    if (result.ok) {
      syncWorkersAfterStructureChange(state);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onOpenUrbanMarriage(residenceId, householdId) {
    openCoupleSelectionFlow(residenceId, { mode: "urban_marriage", householdId });
  },
  onOpenUrbanInheritance(residenceId, householdId) {
    openCoupleSelectionFlow(residenceId, { mode: "urban_inherit", householdId });
  }
};

const personHandlers = {
  onOccupation(personId, occupation) {
    if (!state) return;
    if (setOccupation(state, personId, occupation)) {
      const person = state.people.find((entry) => entry.id === personId);
      const pausedNote = person ? getPausedSiteNoteForOccupation(state, person.residenceId, occupation) : null;
      if (pausedNote) showToast(pausedNote);
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onMovePerson(personId, residenceId) {
    if (!state) return;
    if (movePerson(state, personId, residenceId)) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    } else {
      showToast("That etxe is full or has not been opened yet.");
      if (openPersonPanelId) {
        openPersonPanel(state, openPersonPanelId, personHandlers, lastSeasonSummary);
      }
    }
  },
  onOpenResidence(residenceId) {
    familyHandlers.onOpenResidence(residenceId);
  },
  onOpenChronicle(personId) {
    if (!state) return;
    chronicleFilters = { personId: personId ?? "all", categoryGroup: "all" };
    chronicleOpen = true;
    openChronicleModal(state, chronicleHandlers, chronicleFilters);
  }
};

const findHandlers = {
  onCollect(findId) {
    if (!state) return;
    const result = collectResourceFind(state, findId);
    if (!result.ok) {
      showToast(result.message);
      openFindPanel(state, findId, findHandlers);
      return;
    }
    openFindPanelId = null;
    closePanel();
    hasUnsavedChanges = true;
    persistAutosave();
    refresh();
    showToast(result.message);
  }
};

const chronicleHandlers = {
  onChangeFilter(nextFilters) {
    chronicleFilters = { ...chronicleFilters, ...nextFilters };
    if (state && chronicleOpen) {
      openChronicleModal(state, chronicleHandlers, chronicleFilters, { preserveScroll: true });
    }
  }
};

const resourceHandlers = {
  onOpenResidence(residenceId) {
    familyHandlers.onOpenResidence(residenceId);
  },
  onOpenPerson(personId) {
    familyPanelOpen = false;
    heirPanelOpen = false;
    proposalsPanelOpen = false;
    openResidencePanelId = null;
    openResourcePanelKey = null;
    openPersonPanelId = personId;
    if (!openPersonPanel(state, personId, personHandlers, lastSeasonSummary)) {
      openPersonPanelId = null;
    }
    renderHudState();
  },
  onStartInheritance(residenceId) {
    familyHandlers.onStartInheritance(residenceId);
  }
};

function openCoupleSelectionFlow(residenceId, { mode = "open", preserveSelection = false, householdId = null } = {}) {
  if (!state) return;
  const residence = state.residences.find((entry) => entry.id === residenceId);
  const isInherit = mode === "inherit" || mode === "urban_inherit";
  const isUrban = mode === "urban_marriage" || mode === "urban_inherit";
  if (!residence || (!isUrban && (isInherit ? !isEtxeInheritable(state, residence) : residence.opened))) return;

  openResidencePanelId = null;
  openPersonPanelId = null;

  closeMapPopups(mapContext);
  cancelPlacement();
  commerceMode = false;
  setCommerceActive(false);

  const eligible = isInherit
    ? getEligibleEtxeHeirs(state, residenceId)
    : getEligibleEtxeFounders(state);
  if (!eligible.length) {
    clearExternalFamilyMode();
    openResidencePanel(state, residenceId, residenceHandlers, {
      inheritanceFlow: isInherit && !isUrban,
      urbanFlow: isUrban ? mode : null,
      householdId: householdId ?? null,
      partnerScenarios: []
    });
    return;
  }

  const targetHh = isUrban && householdId
    ? (residence.households ?? []).find((hh) => hh.id === householdId) ?? null
    : null;
  const preferredSingleHeadId =
    mode === "urban_marriage" && targetHh?.headPersonIds?.[0]
      ? targetHh.headPersonIds[0]
      : null;

  const prev =
    preserveSelection &&
    pendingEtxeOpening?.residenceId === residenceId &&
    pendingEtxeOpening?.mode === mode
      ? pendingEtxeOpening
      : null;
  const manId = prev && eligible.some((person) => person.id === prev.manId)
    ? prev.manId
    : preferredSingleHeadId && eligible.some((person) => person.id === preferredSingleHeadId)
      ? preferredSingleHeadId
      : eligible[0].id;
  const partnerFamilies = getPartnerFamilies();
  const partnerId =
    prev && prev.partnerId && partnerFamilies.some((partner) => partner.id === prev.partnerId && partner.id !== state.scenarioId)
      ? prev.partnerId
      : null;

  pendingEtxeOpening = {
    mode,
    residenceId,
    householdId: householdId ?? prev?.householdId ?? null,
    manId,
    partnerId,
    paymentResource: prev?.paymentResource ?? null
  };

  const marriageOptions = getMarriageOptions(state, partnerFamilies);
  clearOtherFamilies(mapContext);
  showMarriagePartners(mapContext, marriageOptions, state, handleSelectMarriagePartner, {
    selectedScenarioId: pendingEtxeOpening.partnerId,
    fitView: false
  });
  if (Array.isArray(residence.coords)) {
    focusResidenceWithPanelOffset(mapContext, residence.coords, { zoom: 14, sidePanelOpen: true });
    highlightFocusTarget(mapContext, residence.coords);
  }

  if (pendingEtxeOpening.partnerId) {
    const partner = getPartnerFamily(state, pendingEtxeOpening.partnerId, STARTING_SCENARIOS);
    if (partner && partner.id !== state.scenarioId) {
      openMarriagePanel(
        state,
        pendingEtxeOpening.residenceId,
        pendingEtxeOpening.manId,
        partner,
        {
          onBackToWives: handleBackToWives,
          onFocusCoords: (coords) => {
            focusResidenceWithPanelOffset(mapContext, coords, { zoom: 14, sidePanelOpen: true });
            highlightFocusTarget(mapContext, coords);
            syncHudMinimap();
          },
          onSelectPayment: (resource) => {
            if (pendingEtxeOpening) pendingEtxeOpening.paymentResource = resource;
          },
          onConfirmMarriage: handleConfirmMarriage
        },
        {
          mode,
          householdId: pendingEtxeOpening.householdId,
          paymentResource: pendingEtxeOpening.paymentResource,
          partnerScenarios: partnerFamilies
        }
      );
      syncHudMinimap();
      return;
    }
    pendingEtxeOpening.partnerId = null;
  }

  openResidencePanel(state, residenceId, residenceHandlers, {
    inheritanceFlow: isInherit && !isUrban,
    urbanFlow: isUrban ? mode : null,
    householdId: pendingEtxeOpening.householdId,
    selectedManId: pendingEtxeOpening.manId,
    partnerScenarios: partnerFamilies
  });
  syncHudMinimap();
}

function openUnopenedEtxeFlow(residenceId, options = {}) {
  openCoupleSelectionFlow(residenceId, { ...options, mode: "open" });
}

function handleSelectMarriagePartner(scenarioId) {
  if (!state || !pendingEtxeOpening) return;

  closeMapPopups(mapContext);
  const man = state.people.find((person) => person.id === pendingEtxeOpening.manId && person.alive);
  const founderCheck = validateEtxeFounder(man);
  if (!founderCheck.ok) {
    const residenceId = pendingEtxeOpening.residenceId;
    const mode = pendingEtxeOpening.mode ?? "open";
    showToast(founderCheck.message);
    openCoupleSelectionFlow(residenceId, { mode, preserveSelection: false });
    return;
  }

  const partner = getPartnerFamily(state, scenarioId, STARTING_SCENARIOS);
  if (!partner || partner.id === state.scenarioId) return;

  const candidate = getMarriageCandidate(state, partner);
  if (!isEligibleFoundingSpouse(candidate)) {
    showToast("The founding spouse for an etxe must be an eligible woman.");
    return;
  }

  pendingEtxeOpening.partnerId = scenarioId;
  pendingEtxeOpening.paymentResource = null;

  const partnerFamilies = getPartnerFamilies();
  const marriageOptions = getMarriageOptions(state, partnerFamilies);
  showMarriagePartners(mapContext, marriageOptions, state, handleSelectMarriagePartner, {
    selectedScenarioId: scenarioId
  });
  const targetRes = state.residences.find((entry) => entry.id === pendingEtxeOpening.residenceId);
  if (targetRes?.coords) {
    focusResidenceWithPanelOffset(mapContext, targetRes.coords, { zoom: 14, sidePanelOpen: true });
    highlightFocusTarget(mapContext, targetRes.coords);
  }

  openMarriagePanel(
    state,
    pendingEtxeOpening.residenceId,
    pendingEtxeOpening.manId,
    partner,
    {
      onBackToWives: handleBackToWives,
      onFocusCoords: (coords) => {
        focusResidenceWithPanelOffset(mapContext, coords, { zoom: 14, sidePanelOpen: true });
        highlightFocusTarget(mapContext, coords);
        syncHudMinimap();
      },
      onSelectPayment: (resource) => {
        if (pendingEtxeOpening) pendingEtxeOpening.paymentResource = resource;
      },
      onConfirmMarriage: handleConfirmMarriage
    },
    {
      mode: pendingEtxeOpening.mode ?? "open",
      householdId: pendingEtxeOpening.householdId ?? null,
      partnerScenarios: partnerFamilies
    }
  );
  syncHudMinimap();
}

function handleBackToWives() {
  if (!state || !pendingEtxeOpening) return;
  pendingEtxeOpening.partnerId = null;
  pendingEtxeOpening.paymentResource = null;
  openCoupleSelectionFlow(pendingEtxeOpening.residenceId, {
    mode: pendingEtxeOpening.mode ?? "open",
    householdId: pendingEtxeOpening.householdId ?? null,
    preserveSelection: true
  });
}

function handleConfirmMarriage(
  residenceId,
  manId,
  scenarioId,
  paymentResource
) {
  if (!state) return;

  const partner = getPartnerFamily(state, scenarioId, STARTING_SCENARIOS);
  if (!partner || partner.id === state.scenarioId) return;

  const mode = pendingEtxeOpening?.mode ?? "open";
  const hhId = pendingEtxeOpening?.householdId ?? null;
  const result =
    mode === "urban_inherit"
      ? inheritUrbanHouseholdWithMarriage(state, residenceId, hhId, manId, partner, paymentResource)
      : mode === "urban_marriage"
        ? establishUrbanHouseholdMarriage(state, residenceId, hhId, manId, partner, paymentResource)
        : mode === "inherit"
          ? inheritEtxeWithMarriage(state, residenceId, manId, partner, paymentResource)
          : establishEtxeWithMarriage(state, residenceId, manId, partner, paymentResource);
  showToast(result.message);
  if (!result.ok) return;

  hasUnsavedChanges = true;
  pendingEtxeOpening = null;
  commerceMode = false;
  setCommerceActive(false);
  clearCommercePartners(mapContext);
  openPersonPanelId = null;
  openResidencePanelId = residenceId;
  persistAutosave();
  refresh();
  soundscape.playCue("household_event");
  openResidencePanel(state, residenceId, residenceHandlers);
}

function beginPlacement(type) {
  clearExternalFamilyMode();
  buildPanelOpen = false;
  placementType = type;
  roadPlacementStart = null;
  etxePlacementHoverCoords = null;
  setChainPlacementActive(chainPlacementActive);
  showPlacementTerrain(mapContext, type, state, { roadStart: null });
  showPlacement(type, state, { roadStart: null });
  syncDockHighlight();
  syncHudMinimap();
}

function reselectRoadStart() {
  if (!state || placementType !== "road") return;
  roadPlacementStart = null;
  showPlacementTerrain(mapContext, "road", state, { roadStart: null });
  showPlacement("road", state, { roadStart: null });
  showToast("Select a new starting etxe or road.");
}

function cancelPlacement() {
  placementType = null;
  roadPlacementStart = null;
  etxePlacementHoverCoords = null;
  clearPlacementTerrain(mapContext, state);
  hidePlacement();
  syncDockHighlight();
  syncHudMinimap();
}

function handleMapClick(coords, options = {}) {
  if (!state || !placementType) return;

  if (placementType === "road" && !roadPlacementStart) {
    const startCheck = resolveRoadStart(state, coords, { includePlannedRoads: true });
    if (!startCheck.ok) {
      showToast(startCheck.message);
      return;
    }
    roadPlacementStart = startCheck;
    showPlacementTerrain(mapContext, "road", state, { roadStart: roadPlacementStart });
    showPlacement("road", state, { roadStart: roadPlacementStart });
    showToast(`Road start set at ${roadPlacementStart.label}. Now click an endpoint within 1.5 km.`);
    return;
  }

  const result =
    placementType === "road"
      ? startRoadProject(state, roadPlacementStart.coords, coords)
      : startProject(state, placementType, coords);
  if (!result.ok) {
    showToast(result.message);
    return;
  }

  const label = result.project.name;
  const keepPlacing = Boolean(options.shiftKey || shiftHeld || chainPlacementActive);
  hasUnsavedChanges = true;
  persistAutosave();
  if (keepPlacing) {
    if (placementType === "road") {
      roadPlacementStart = {
        ok: true,
        kind: "road-project",
        projectId: result.project.id,
        label: "planned road endpoint",
        coords: [...result.project.coords]
      };
    }
    refresh();
    showPlacementTerrain(mapContext, placementType, state, { roadStart: roadPlacementStart });
    showPlacement(placementType, state, { roadStart: roadPlacementStart });
    showToast(`${label} project started. Hold Shift to place another.`);
    return;
  }

  placementType = null;
  roadPlacementStart = null;
  clearPlacementTerrain(mapContext, state);
  hidePlacement();
  buildPanelOpen = true;
  refresh();
  openBuildPanel(state, beginPlacement);
  syncDockHighlight();
  showToast(`${label} project started.`);
}


function toggleCommerce() {
  if (!state) return;
  clearOpenPanelFlags();
  if (commerceMode) {
    clearExternalFamilyMode();
    renderHudState();
    return;
  }
  if (pendingEtxeOpening) {
    clearExternalFamilyMode();
  }
  closePanel();

  cancelPlacement();
  commerceMode = true;
  clearOtherFamilies(mapContext);
  setCommerceActive(true);
  showCommercePartners(
    mapContext,
    getPartnerFamilies(),
    state.scenarioId,
    state,
    openTradePartner
  );
  renderHudState();
  showToast("Commerce: select another family location on the map.");
}

function clearExternalFamilyMode() {
  commerceMode = false;
  activeTradePartnerId = null;
  pendingEtxeOpening = null;
  setCommerceActive(false);
  clearCommercePartners(mapContext);
  clearRemovalHighlight(mapContext);
  refreshMap();
  syncHudMinimap();
}

function openTradePartner(scenarioId) {
  if (!state || !commerceMode) return;
  const partner = getPartnerFamily(state, scenarioId, STARTING_SCENARIOS);
  if (!partner || partner.id === state.scenarioId) return;
  activeTradePartnerId = partner.id;
  if (Array.isArray(partner.center)) {
    focusResidenceWithPanelOffset(mapContext, partner.center, {
      zoom: Math.max(mapContext.map.getZoom(), 11.5),
      sidePanelOpen: true
    });
    highlightFocusTarget(mapContext, partner.center);
  }
  openCommercePanel(
    state,
    partner,
    {
      onTrade: handleTrade,
      onSelectionChange: handleCommerceSelectionChange,
      onSendGift: handleSendGift
    },
    commerceSelection
  );
  syncHudMinimap();
}

function handleCommerceSelectionChange(giveResource, receiveResource, amount = 1) {
  commerceSelection = { giveResource, receiveResource, amount };
}

function handleSendGift(scenarioId) {
  if (!state) return;
  const partner = getPartnerFamily(state, scenarioId, STARTING_SCENARIOS);
  if (!partner || partner.id === state.scenarioId) return;
  const result = sendGiftToFamily(state, partner);
  showToast(result.message);
  if (result.ok) {
    hasUnsavedChanges = true;
    persistAutosave();
    refresh();
    openCommercePanel(
      state,
      partner,
      {
        onTrade: handleTrade,
        onSelectionChange: handleCommerceSelectionChange,
        onSendGift: handleSendGift
      },
      commerceSelection
    );
  }
}

function handleTrade(scenarioId, giveResource, receiveResource, amount = 1) {
  if (!state) return;
  commerceSelection = { giveResource, receiveResource, amount };
  const partner = getPartnerFamily(state, scenarioId, STARTING_SCENARIOS);
  if (!partner || partner.id === state.scenarioId) return;

  const result = tradeWithFamily(state, partner, giveResource, receiveResource, amount);
  showToast(result.message);
  if (!result.ok) return;

  hasUnsavedChanges = true;
  persistAutosave();
  refresh();
  openCommercePanel(
    state,
    partner,
    {
      onTrade: handleTrade,
      onSelectionChange: handleCommerceSelectionChange,
      onSendGift: handleSendGift
    },
    commerceSelection
  );
}

function handleSlaughter() {
  if (!state) return;
  const result = slaughterAnimal(state);
  showToast(result.message);
  if (result.ok) {
    hasUnsavedChanges = true;
    persistAutosave();
    refresh();
  }
}

function handleExitToMenu() {
  if (!state) return;
  pauseAutoplay();
  persistAutosave({ notifyOnError: false });
  state = null;
  lastSeasonSummary = null;
  placementType = null;
  commerceMode = false;
  pendingEtxeOpening = null;
  familyPanelOpen = false;
  openResidencePanelId = null;
  openPersonPanelId = null;
  openResourcePanelKey = null;
  openAssetPanelId = null;
  openRoadPanelId = null;
  openProjectPanelId = null;
  openFindPanelId = null;
  proposalsPanelOpen = false;
  heirPanelOpen = false;
  voyagesPanelOpen = false;
  defensePanelOpen = false;
  pendingDemolitionTarget = null;
  clearRemovalHighlight(mapContext);
  chronicleOpen = false;
  setCommerceActive(false);
  clearActiveGameLayers(mapContext);
  showScenarioPreviews(mapContext, STARTING_SCENARIOS, startScenario);
  exitToMenuUI(inspectAutosave());
  showToast("Returned to menu. Autosaved game kept.");
}

function handleNewGameFromPanel() {
  if (!state) return;
  const wasRunning = !autoplayPaused;
  if (wasRunning) pauseAutoplay();
  const confirmed = window.confirm(
    `Start a new game? This will clear your current autosaved game (${state.familyName}) so you can choose a new starting family.`
  );
  if (!confirmed) {
    if (wasRunning) toggleAutoplay();
    showToast("Kept current game intact.");
    return;
  }
  clearAutosave();
  autosaveStatus = { ok: null, message: "" };
  state = null;
  lastSeasonSummary = null;
  placementType = null;
  commerceMode = false;
  pendingEtxeOpening = null;
  familyPanelOpen = false;
  openResidencePanelId = null;
  openPersonPanelId = null;
  openResourcePanelKey = null;
  openAssetPanelId = null;
  openRoadPanelId = null;
  openProjectPanelId = null;
  openFindPanelId = null;
  proposalsPanelOpen = false;
  heirPanelOpen = false;
  voyagesPanelOpen = false;
  defensePanelOpen = false;
  pendingDemolitionTarget = null;
  clearRemovalHighlight(mapContext);
  chronicleOpen = false;
  hasUnsavedChanges = false;
  setCommerceActive(false);
  clearActiveGameLayers(mapContext);
  showScenarioPreviews(mapContext, STARTING_SCENARIOS, startScenario);
  exitToMenuUI(inspectAutosave());
  showToast("Choose a starting family for your new game.");
}

function handleOpenSave() {
  if (!state) return;
  clearOpenPanelFlags();
  clearExternalFamilyMode();
  savePanelOpen = true;
  renderHudState();
  openSavePanel(
    state,
    {
      onExitToMenu: handleExitToMenu,
      onNewGame: handleNewGameFromPanel,
      onExportSave: () => {
        handleExportSave();
        handleOpenSave();
      },
      onLoadSave: triggerLoadSavePicker
    },
    { hasUnsavedChanges, autosaveStatus }
  );
}

function handleExportSave() {
  if (!state) return;
  const json = serializeSave(state);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildSaveFilename(state);
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  hasUnsavedChanges = false;
  showToast(`Exported save (${link.download}).`);
}

async function handleLoadSaveFile(file) {
  let rawText = "";
  try {
    rawText = await file.text();
  } catch {
    showToast("Could not read the selected save file.");
    return;
  }

  const parsed = parseAndValidateSave(rawText);
  if (!parsed.ok) {
    showToast(parsed.message);
    return;
  }

  if (state && hasUnsavedChanges) {
    const wasRunning = !autoplayPaused;
    if (wasRunning) pauseAutoplay();
    const confirmed = window.confirm(
      "You have unsaved progress in the current game. Replace it with the loaded save?"
    );
    if (!confirmed) {
      if (wasRunning) toggleAutoplay();
      showToast("Kept current game intact.");
      return;
    }
  }

  restoreGameState(parsed.state, {
    pause: true,
    toastMessage: `Loaded save: ${parsed.state.familyName} (paused).`,
    resetTimer: false
  });
  persistAutosave();
}

function beginTimeAdvanceLock() {
  if (isAdvancingTime) return false;
  isAdvancingTime = true;
  setTimeControlsBusy(true);
  return true;
}

function endTimeAdvanceLock() {
  clearTimeout(timeAdvanceCooldownId);
  const release = () => {
    timeAdvanceCooldownId = setTimeout(() => {
      isAdvancingTime = false;
      setTimeControlsBusy(false);
    }, 180);
  };
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(release);
  } else {
    release();
  }
}

function handleNextYear() {
  if (!state || !beginTimeAdvanceLock()) return;

  try {
    const wasRunning = !autoplayPaused;
    clearTimer();
    deadlineMs = null;

    const yearSummary = advanceYear(state);
    lastSeasonSummary = yearSummary.lastSeasonSummary;
    suppressSeasonFeedback = true;
    hasUnsavedChanges = true;
    persistAutosave();

    const cues = yearSummary.lastSeasonSummary
      ? classifySeasonSummaryCues(yearSummary.lastSeasonSummary, state)
      : [];
    const workedKinds = yearSummary.lastSeasonSummary
      ? extractWorkedBuildingKinds(yearSummary.lastSeasonSummary, state)
      : [];
    soundscape.setScene({
      season: getCurrentSeason(state),
      place: resolvePlaceType(state),
      activeWorkKinds: workedKinds,
      paused: autoplayPaused
    });
    for (const cueType of cues) {
      soundscape.playCue(cueType);
    }
    const hasPriorityCue =
      yearSummary.stoppedEarly ||
      cues.includes("urgent_warning") ||
      cues.includes("construction_complete");
    soundscape.playWorkedBuildings(workedKinds, { hasPriorityCue });

    refresh();

    if (yearSummary.victoryTriggered) {
      pauseAutoplay();
      showVictoryModal(state);
      return;
    }

    if (yearSummary.stoppedEarly) {
      pauseAutoplay();
    } else if (wasRunning) {
      resetAutoplayCountdown();
    }

    if (yearSummary.highlights.length > 0) {
      showToast(yearSummary.highlights.join(" · "), {
        durationMs: 4800,
        variant: "year-summary"
      });
    }
  } finally {
    endTimeAdvanceLock();
  }
}

function handleNextSeason() {
  if (!state || !beginTimeAdvanceLock()) return;

  try {
    const wasRunning = !autoplayPaused;
    suppressSeasonFeedback = false;
    resolveSeason();
    showToast("Season resolved. Results are shown on the map and resource bar.");

    if (wasRunning) resetAutoplayCountdown();
  } finally {
    endTimeAdvanceLock();
  }
}

const invasionHandlers = {
  onOpenDefense() {
    if (!state) return;
    familyPanelOpen = false;
    proposalsPanelOpen = false;
    voyagesPanelOpen = false;
    heirPanelOpen = false;
    openResidencePanelId = null;
    openPersonPanelId = null;
    openResourcePanelKey = null;
    defensePanelOpen = true;
    openDefensePanel(state, getPartnerFamilies(), invasionHandlers);
    renderHudState();
  },
  onMobilizeMilitia() {
    if (!state) return;
    const result = mobilizeMilitia(state);
    showToast(result.message);
    if (result.ok) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onRequestNeighborAid(partnerId) {
    if (!state) return;
    const partner = getPartnerFamily(state, partnerId, STARTING_SCENARIOS);
    const result = requestNeighborDefenseAid(state, partner);
    showToast(result.message);
    if (result.ok) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  }
};

const voyageHandlers = {
  onBuildShip(classId) {
    if (!state) return;
    const result = buildShip(state, classId);
    showToast(result.message);
    if (result.ok) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  },
  onLaunchExpedition(routeId, shipId) {
    if (!state) return;
    const result = launchExpedition(state, routeId, shipId);
    showToast(result.message);
    if (result.ok) {
      hasUnsavedChanges = true;
      persistAutosave();
      refresh();
    }
  }
};

function resolveSeason() {
  lastSeasonSummary = advanceSeason(state);
  hasUnsavedChanges = true;
  persistAutosave();
  const cues = classifySeasonSummaryCues(lastSeasonSummary, state);
  const workedKinds = extractWorkedBuildingKinds(lastSeasonSummary, state);
  soundscape.setScene({
    season: getCurrentSeason(state),
    place: resolvePlaceType(state),
    activeWorkKinds: workedKinds,
    paused: autoplayPaused
  });
  for (const cueType of cues) {
    soundscape.playCue(cueType);
  }
  const hasPriorityCue = cues.includes("urgent_warning") || cues.includes("construction_complete");
  soundscape.playWorkedBuildings(workedKinds, { hasPriorityCue });
  refresh();
  if (lastSeasonSummary?.victoryTriggered) {
    pauseAutoplay();
    showVictoryModal(state);
  }
  return lastSeasonSummary;
}

function resolveSeasonAutomatically() {
  if (!state || autoplayPaused) return;

  clearTimer();
  deadlineMs = null;
  suppressSeasonFeedback = false;
  resolveSeason();
  resetAutoplayCountdown();
}

function toggleAutoplay() {
  if (!state) return;

  if (autoplayPaused) {
    autoplayPaused = false;
    soundscape.setScene({ paused: false });
    startAutoplayTimer(false);
  } else {
    pauseAutoplay();
  }
}

function setAutoplaySeconds(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    renderTimer();
    return;
  }

  autoplaySeconds = Math.min(
    MAX_SEASON_SECONDS,
    Math.max(MIN_SEASON_SECONDS, Math.round(parsed))
  );
  remainingMs = autoplaySeconds * 1000;

  if (autoplayPaused || !state) {
    clearTimer();
    deadlineMs = null;
    renderTimer();
  } else {
    startAutoplayTimer(true);
  }
}

function resetAutoplayCountdown() {
  remainingMs = autoplaySeconds * 1000;

  if (!state || autoplayPaused) {
    clearTimer();
    deadlineMs = null;
    renderTimer();
    return;
  }

  startAutoplayTimer(true);
}

function startAutoplayTimer(resetCountdown) {
  clearTimer();

  if (!state || autoplayPaused) {
    renderTimer();
    return;
  }

  if (resetCountdown || remainingMs <= 0 || remainingMs > autoplaySeconds * 1000) {
    remainingMs = autoplaySeconds * 1000;
  }

  deadlineMs = Date.now() + remainingMs;
  renderTimer();

  timerId = window.setInterval(() => {
    if (!state || autoplayPaused || deadlineMs === null) return;

    remainingMs = Math.max(0, deadlineMs - Date.now());
    renderTimer();

    if (remainingMs <= 0) {
      resolveSeasonAutomatically();
    }
  }, TIMER_TICK_MS);
}

function pauseAutoplay() {
  if (deadlineMs !== null) {
    remainingMs = Math.max(0, deadlineMs - Date.now());
  }

  autoplayPaused = true;
  soundscape.setScene({ paused: true });
  clearTimer();
  deadlineMs = null;
  renderTimer();
}

function clearTimer() {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

function renderTimer() {
  renderSeasonTimer({
    paused: autoplayPaused,
    seconds: autoplaySeconds,
    remainingSeconds: remainingMs / 1000,
    seasonIndex: state?.date?.seasonIndex ?? 0,
    year: state?.date?.year ?? 1100
  });
}

initApp();
