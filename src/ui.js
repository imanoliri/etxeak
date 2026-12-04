import {
  BUILD_TYPES,
  ETXE_WORK_RADIUS_KM,
  WORK_AGE,
  getCurrentSeason,
  getLivingPeople,
  getResidenceCapacity,
  getResidencePopulation
} from "./simulation.js";
import { OCCUPATIONS } from "./scenarios.js";
import {
  TRADEABLE_RESOURCES,
  TRADE_BATCH_MAX,
  getResourceLabel,
  getResourceValue,
  getScenarioProducedResources,
  getTradeDistanceKm,
  getTradeQuote,
  getTradeYearsWithFamily,
  getTransportFoodCost
} from "./commerce.js";
import {
  getBridePaymentQuote,
  getBrideRequiredValue,
  getEligibleEtxeFounders,
  getEtxeHouseholdSummary,
  getFamilyEtxeSummaries,
  getMarriageCandidate,
  getMarriagePaymentResources,
  isEligibleFoundingSpouse,
  validateEtxeFounder
} from "./households.js";
import { computeSeasonDialState } from "./season-dial.js";
import { evaluateAllMineralDeposits, evaluateAllPortSites } from "./geography.js";

const els = {
  title: document.querySelector("#game-title"),
  seasonDialWrap: document.querySelector("#season-dial-wrap"),
  seasonDial: document.querySelector("#season-dial"),
  seasonDialWheel: document.querySelector("#season-dial-wheel"),
  seasonDialProgress: document.querySelector("#season-dial-progress"),
  dateChip: document.querySelector("#date-chip"),
  seasonClock: document.querySelector("#season-clock"),
  timerToggle: document.querySelector("#timer-toggle"),
  timerSeconds: document.querySelector("#timer-seconds"),
  timerCountdown: document.querySelector("#timer-countdown"),
  resourceBar: document.querySelector("#resource-bar"),
  seasonFeedback: document.querySelector("#season-feedback"),
  actionDock: document.querySelector("#action-dock"),
  familyButton: document.querySelector("#family-button"),
  buildButton: document.querySelector("#build-button"),
  commerceButton: document.querySelector("#commerce-button"),
  saveButton: document.querySelector("#save-button"),
  setupLoadSaveButton: document.querySelector("#setup-load-save-button"),
  loadSaveInput: document.querySelector("#load-save-input"),
  slaughterButton: document.querySelector("#slaughter-button"),
  nextSeasonButton: document.querySelector("#next-season-button"),
  sidePanel: document.querySelector("#side-panel"),
  panelKicker: document.querySelector("#panel-kicker"),
  panelTitle: document.querySelector("#panel-title"),
  panelContent: document.querySelector("#panel-content"),
  closePanel: document.querySelector("#close-panel"),
  setupOverlay: document.querySelector("#setup-overlay"),
  scenarioList: document.querySelector("#scenario-list"),
  summaryOverlay: document.querySelector("#summary-overlay"),
  summaryTitle: document.querySelector("#summary-title"),
  summaryContent: document.querySelector("#summary-content"),
  closeSummary: document.querySelector("#close-summary"),
  placementBanner: document.querySelector("#placement-banner"),
  placementText: document.querySelector("#placement-text"),
  cancelPlacement: document.querySelector("#cancel-placement"),
  toast: document.querySelector("#toast")
};

let toastTimer = null;

export function bindStaticActions(handlers) {
  els.familyButton.addEventListener("click", handlers.onFamily);
  els.buildButton.addEventListener("click", handlers.onBuild);
  els.commerceButton.addEventListener("click", handlers.onCommerce);
  els.saveButton?.addEventListener("click", handlers.onOpenSave);
  els.setupLoadSaveButton?.addEventListener("click", () => {
    triggerLoadSavePicker();
  });
  els.loadSaveInput?.addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) handlers.onLoadSaveFile?.(file);
  });
  els.slaughterButton.addEventListener("click", handlers.onSlaughter);
  els.nextSeasonButton.addEventListener("click", handlers.onNextSeason);
  els.timerToggle.addEventListener("click", handlers.onToggleAutoplay);
  els.timerSeconds.addEventListener("change", (event) => handlers.onTimerSeconds(event.target.value));
  els.closePanel.addEventListener("click", () => {
    closePanel();
    handlers.onClosePanel?.();
  });
  els.closeSummary.addEventListener("click", () => {
    els.summaryOverlay.classList.add("is-hidden");
    handlers.onCloseSummary?.();
  });
  els.cancelPlacement.addEventListener("click", handlers.onCancelPlacement);
}

export function renderScenarioSelection(scenarios, onChoose) {
  els.scenarioList.innerHTML = "";

  scenarios.forEach((scenario) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "scenario-card";
    const fieldCount = scenario.assets.filter((asset) => asset.type === "field").length;
    card.innerHTML = `
      <span class="scenario-place">${scenario.placeName}</span>
      <strong>${scenario.familyName}</strong>
      <span class="scenario-description">${scenario.description}</span>
      <span class="scenario-stats">
        <span>${scenario.people.length} people</span>
        <span>${fieldCount} field${fieldCount === 1 ? "" : "s"}</span>
        <span>${scenario.stores.livestock} animals</span>
        <span>${scenario.stores.wood} wood</span>
      </span>
    `;
    card.addEventListener("click", () => onChoose(scenario.id));
    els.scenarioList.append(card);
  });
}

export function startGameUI(state) {
  els.setupOverlay.classList.add("is-hidden");
  els.actionDock.classList.remove("is-hidden");
  els.resourceBar.classList.remove("is-hidden");
  els.seasonDialWrap?.classList.remove("is-hidden");
  els.seasonClock.classList.remove("is-hidden");
  renderHud(state);
}

export function setCommerceActive(active) {
  els.commerceButton.setAttribute("aria-pressed", active ? "true" : "false");
  els.commerceButton.classList.toggle("is-active", active);
}

export function renderSeasonTimer({ paused, seconds, remainingSeconds, seasonIndex = 0, year = 1100 }) {
  els.timerSeconds.value = String(seconds);
  els.timerToggle.textContent = paused ? "Play" : "Pause";
  els.timerToggle.setAttribute("aria-pressed", paused ? "true" : "false");
  els.timerCountdown.textContent = paused ? "paused" : `${Math.max(0, remainingSeconds).toFixed(1)}s`;

  const dial = computeSeasonDialState({ seasonIndex, year, seconds, remainingSeconds, paused });
  if (els.seasonDialWheel) {
    els.seasonDialWheel.setAttribute("transform", `rotate(${dial.wheelRotationDeg} 60 88)`);
  }
  if (els.seasonDialProgress) {
    els.seasonDialProgress.setAttribute("stroke-dashoffset", String(dial.rimDashOffset));
  }
  if (els.seasonDial) {
    els.seasonDial.setAttribute("aria-label", `${dial.label} (${Math.round(dial.seasonProgress * 100)}% elapsed)`);
  }
}

export function renderHud(state, seasonSummary = null) {
  els.title.textContent = state.familyName;
  els.dateChip.textContent = `${getCurrentSeason(state)} · ${state.date.year}`;

  const resources = [
    { key: "food", icon: "🌾", label: "Food", value: state.stores.food },
    { key: "wood", icon: "🪵", label: "Wood", value: state.stores.wood },
    { key: "stone", icon: "🪨", label: "Stone", value: state.stores.stone },
    { key: "livestock", icon: "🐑", label: "Animals", value: state.stores.livestock },
    { key: "people", icon: "👥", label: "People", value: getLivingPeople(state).length },
    { key: "etxeak", icon: "🏠", label: "Etxeak", value: state.residences.length }
  ];

  els.resourceBar.innerHTML = resources
    .map(({ key, icon, label, value }) => {
      const delta = seasonSummary?.resourceDeltas?.[key] ?? 0;
      const deltaText = delta === 0 ? "" : `${delta > 0 ? "+" : ""}${delta}`;
      const deltaClass = delta > 0 ? "is-positive" : delta < 0 ? "is-negative" : "";
      return `
        <div class="resource-item">
          <span class="resource-label"><span class="resource-emoji" aria-hidden="true">${icon}</span>${label}</span>
          <span class="resource-value">${value}</span>
          <span class="resource-delta ${deltaClass}">${deltaText}</span>
        </div>
      `;
    })
    .join("");

  renderSeasonFeedback(seasonSummary);
  els.slaughterButton.classList.toggle("is-hidden", getCurrentSeason(state) !== "Autumn");
}

function renderSeasonFeedback(summary) {
  if (!summary) {
    els.seasonFeedback.classList.add("is-hidden");
    els.seasonFeedback.innerHTML = "";
    return;
  }

  const messages = summary.messages.filter((message) => !isRoutineEconomicMessage(message));

  if (messages.length === 0) {
    els.seasonFeedback.classList.add("is-hidden");
    els.seasonFeedback.innerHTML = "";
    return;
  }

  els.seasonFeedback.innerHTML = `
    <strong>${summary.season} ${summary.year}</strong>
    <div class="season-feedback-items">
      ${messages.map((message) => `<span class="season-feedback-item">${message}</span>`).join("")}
    </div>
  `;
  els.seasonFeedback.classList.remove("is-hidden");
}

function isRoutineEconomicMessage(message) {
  return (
    message.startsWith("Household consumption:") ||
    message.includes(": sown (") ||
    message.includes(": could not be sown") ||
    message.includes(": crop tended.") ||
    message.includes(": harvested +") ||
    message.includes(": harvest was lost") ||
    /: \+\d+ wood\.$/.test(message) ||
    /: \+\d+ stone\.$/.test(message) ||
    message.includes(": livestock increased by ") ||
    message.includes("food from animal products") ||
    message.includes("construction work.")
  );
}

export function openFamilyPanel(state, handlers, options = {}) {
  els.panelKicker.textContent = "FAMILY";
  els.panelTitle.textContent = state.familyName;

  const genealogy = genealogyHtml(state);
  const etxeSummaries = getFamilyEtxeSummaries(state);
  const selectedId = etxeSummaries.some((entry) => entry.residence.id === options.selectedResidenceId)
    ? options.selectedResidenceId
    : etxeSummaries[0]?.residence.id;
  const selectedSummary = etxeSummaries.find((entry) => entry.residence.id === selectedId) ?? null;

  const etxeTabsHtml = etxeSummaries
    .map(({ residence, population, capacity, opened }) => {
      const selected = residence.id === selectedId;
      return `
        <button
          type="button"
          class="etxe-tab ${selected ? "is-selected" : ""}"
          data-select-etxe="${residence.id}"
          aria-pressed="${selected ? "true" : "false"}"
        >
          <strong>${residence.name}</strong>
          <span>${opened ? `${population}/${capacity}` : "unopened"}</span>
        </button>
      `;
    })
    .join("");

  let selectedRosterHtml = '<p class="muted">No etxeak recorded.</p>';
  if (selectedSummary) {
    const { residence, residents, capacity, population, opened } = selectedSummary;
    const rosterRows = residents.length
      ? residents.map((person) => personRow(state, person)).join("")
      : `<p class="muted">${opened ? "No current living residents in this etxe." : "Built, not yet opened. Open this etxe with a founding couple so people can live here."}</p>`;
    const openAction = !opened
      ? `<button type="button" class="primary wide" data-open-etxe="${residence.id}">Open ${residence.name}</button>`
      : "";
    selectedRosterHtml = `
      <div class="etxe-roster-card">
        <div class="etxe-head">
          <strong>${residence.name}</strong>
          <span>${opened ? `${population}/${capacity} residents` : "Unopened"}</span>
        </div>
        <span class="muted">Founded ${residence.foundedYear} · ${ETXE_WORK_RADIUS_KM} km work radius</span>
        ${openAction}
      </div>
      <div class="etxe-roster-list">${rosterRows}</div>
    `;
  }

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <h3>Etxeak &amp; current households</h3>
      <div class="etxe-picker" role="tablist" aria-label="Family etxeak">${etxeTabsHtml}</div>
      ${selectedRosterHtml}
    </section>
    <section class="panel-section">
      <h3>Family tree &amp; kinship</h3>
      ${genealogy}
    </section>
  `;

  els.panelContent.querySelectorAll("[data-select-etxe]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onSelectEtxe?.(button.dataset.selectEtxe);
    });
  });

  els.panelContent.querySelectorAll("[data-open-etxe]").forEach((button) => {
    button.addEventListener("click", () => {
      handlers.onOpenResidence?.(button.dataset.openEtxe);
    });
  });

  els.panelContent.querySelectorAll("[data-occupation]").forEach((select) => {
    select.addEventListener("change", (event) => {
      handlers.onOccupation(event.target.dataset.occupation, event.target.value);
    });
  });

  els.panelContent.querySelectorAll("[data-residence]").forEach((select) => {
    select.addEventListener("change", (event) => {
      handlers.onMovePerson(event.target.dataset.residence, event.target.value);
    });
  });

  els.sidePanel.classList.remove("is-hidden");
}

function genealogyHtml(state) {
  const heads = state.people.filter((person) => person.role === "head").slice(0, 2);
  const headIds = new Set(heads.map((person) => person.id));
  const children = state.people
    .filter((person) => person.parentIds?.some((parentId) => headIds.has(parentId)))
    .sort((a, b) => b.age - a.age);

  const personLabel = (person) => `
    <span class="genealogy-person ${person.alive ? "" : "is-deceased"}">
      <strong>${person.givenName} ${person.surname}</strong>
      <small>${person.alive ? `${person.age} years` : `died at ${person.age}`}</small>
    </span>
  `;

  const branchResidences = state.residences.filter(
    (residence) => residence.id !== "etxe-1" && residence.opened && (residence.headPersonIds?.length ?? 0) > 0
  );
  const branchHtml = branchResidences.length
    ? `<div class="genealogy-branches">${branchResidences
        .map((residence) => {
          const branchHeads = residence.headPersonIds
            .map((id) => state.people.find((person) => person.id === id))
            .filter(Boolean);
          const branchHeadIds = new Set(branchHeads.map((person) => person.id));
          const branchChildren = state.people
            .filter((person) => person.parentIds?.some((parentId) => branchHeadIds.has(parentId)))
            .sort((a, b) => b.age - a.age);
          return `
            <div class="genealogy-tree">
              <span class="muted">${residence.name} (est. ${residence.openedYear ?? residence.foundedYear})</span>
              <div class="genealogy-couple">
                ${branchHeads.map(personLabel).join('<span class="genealogy-link">×</span>')}
              </div>
              ${branchChildren.length ? `<div class="genealogy-stem" aria-hidden="true"></div><div class="genealogy-children">${branchChildren.map(personLabel).join("")}</div>` : ""}
            </div>
          `;
        })
        .join("")}</div>`
    : "";

  return `
    <div class="genealogy-tree">
      <div class="genealogy-couple">
        ${heads.map(personLabel).join('<span class="genealogy-link">×</span>')}
      </div>
      <div class="genealogy-stem" aria-hidden="true"></div>
      <div class="genealogy-children">
        ${children.map(personLabel).join("") || '<span class="muted">No children recorded.</span>'}
      </div>
    </div>
    ${branchHtml}
  `;
}

function personRow(state, person) {
  const child = person.age < WORK_AGE;
  const occupationOptions = OCCUPATIONS.map(
    (occupation) =>
      `<option value="${occupation}" ${occupation === person.occupation ? "selected" : ""}>${occupation}</option>`
  ).join("");
  const residenceOptions = state.residences
    .map((residence) => {
      const residents = getResidencePopulation(state, residence.id);
      const capacity = getResidenceCapacity(residence);
      const isCurrent = residence.id === person.residenceId;
      const full = residents >= capacity && !isCurrent;
      const closed = !residence.opened && !isCurrent;
      return `<option value="${residence.id}" ${isCurrent ? "selected" : ""} ${full || closed ? "disabled" : ""}>${residence.name} (${residents}/${capacity})${closed ? " — unopened" : full ? " — full" : ""}</option>`;
    })
    .join("");

  return `
    <div class="person-row">
      <div class="person-head">
        <strong>${person.givenName} ${person.surname}</strong>
        <span>${person.age}</span>
      </div>
      <span class="person-meta">${person.headOfResidenceId ? "Head of " + (state.residences.find((residence) => residence.id === person.headOfResidenceId)?.name ?? "etxe") : child ? "Child" : "Family member"}</span>
      <div class="person-controls">
        <label>
          Occupation
          <select data-occupation="${person.id}" ${child ? "disabled" : ""}>
            ${occupationOptions}
          </select>
        </label>
        <label>
          Residence
          <select data-residence="${person.id}" ${person.headOfResidenceId ? "disabled" : ""}>
            ${residenceOptions}
          </select>
        </label>
      </div>
    </div>
  `;
}


export function openCommercePanel(state, partnerScenario, handlers, selection = {}) {
  const produced = getScenarioProducedResources(partnerScenario);
  const distanceKm = getTradeDistanceKm(state, partnerScenario);
  const transportFoodCost = getTransportFoodCost(distanceKm);
  const tradeYears = getTradeYearsWithFamily(state, partnerScenario.id);

  els.panelKicker.textContent = "COMMERCE";
  els.panelTitle.textContent = partnerScenario.familyName;

  if (produced.length === 0) {
    els.panelContent.innerHTML =
      '<section class="panel-section"><p class="muted">This family has no tradable production.</p></section>';
    els.sidePanel.classList.remove("is-hidden");
    return;
  }

  const defaultReceive = produced.includes(selection.receiveResource)
    ? selection.receiveResource
    : produced[0];
  const defaultGive = TRADEABLE_RESOURCES.includes(selection.giveResource)
    ? selection.giveResource
    : TRADEABLE_RESOURCES.find((resource) => resource !== defaultReceive) ??
      TRADEABLE_RESOURCES[0];
  const requestedAmount = Number(selection.amount);
  const defaultAmount = Number.isInteger(requestedAmount)
    ? Math.min(TRADE_BATCH_MAX, Math.max(1, requestedAmount))
    : 1;
  const amountButtons = Array.from({ length: TRADE_BATCH_MAX }, (_, index) => {
    const amount = index + 1;
    return `<button class="trade-amount-cell" data-trade-amount="${amount}" type="button" aria-label="Trade amount ${amount}">${amount}</button>`;
  }).join("");

  const giveOptions = TRADEABLE_RESOURCES.map(
    (resource) =>
      `<option value="${resource}" ${resource === defaultGive ? "selected" : ""}>${getResourceLabel(resource)} (${state.stores[resource] ?? 0}) · value ${getResourceValue(resource)}</option>`
  ).join("");
  const receiveOptions = produced.map(
    (resource) =>
      `<option value="${resource}" ${resource === defaultReceive ? "selected" : ""}>${getResourceLabel(resource)} · value ${getResourceValue(resource)}</option>`
  ).join("");

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="trade-summary">
        <strong>${partnerScenario.placeName}</strong>
        <span>${distanceKm.toFixed(1)} km from your nearest etxe</span>
        <span>Produces: ${produced.map((resource) => getResourceLabel(resource)).join(", ")}</span>
        <span>Trade relationship: ${tradeYears} year${tradeYears === 1 ? "" : "s"}</span>
      </div>
    </section>
    <section class="panel-section">
      <h3>Trade</h3>
      <p class="muted">Resource values: food 1 · wood 2 · stone 3 · livestock 3. Barter is equal-value: the received amount sets the target value, then payment is rounded up to a whole unit of the resource you give, so any rounding loss is yours. Transport is separate and always consumes ${transportFoodCost} food here (1 per started 50 km).</p>
      <div class="trade-controls">
        <label>Give<select id="trade-give">${giveOptions}</select></label>
        <label>Receive<select id="trade-receive">${receiveOptions}</select></label>
      </div>
      <div class="trade-amount-block">
        <div class="trade-amount-heading">
          <span>Amount</span>
          <strong id="trade-amount-label">${defaultAmount}</strong>
        </div>
        <div class="trade-amount-grid" role="group" aria-label="Trade amount">${amountButtons}</div>
      </div>
      <div id="trade-quote" class="trade-quote"></div>
      <button id="trade-confirm" class="primary wide" type="button">Trade</button>
    </section>
  `;

  const giveSelect = els.panelContent.querySelector("#trade-give");
  const receiveSelect = els.panelContent.querySelector("#trade-receive");
  const quote = els.panelContent.querySelector("#trade-quote");
  const confirm = els.panelContent.querySelector("#trade-confirm");
  const amountLabel = els.panelContent.querySelector("#trade-amount-label");
  const amountCells = [...els.panelContent.querySelectorAll("[data-trade-amount]")];
  let currentAmount = defaultAmount;

  const paintAmountCells = () => {
    amountLabel.textContent = String(currentAmount);
    amountCells.forEach((cell) => {
      const amount = Number(cell.dataset.tradeAmount);
      cell.dataset.resource = giveSelect.value;
      cell.classList.toggle("is-filled", amount <= currentAmount);
      cell.classList.toggle("is-selected", amount === currentAmount);
      cell.setAttribute("aria-pressed", amount === currentAmount ? "true" : "false");
    });
  };

  const updateQuote = () => {
    const current = getTradeQuote(
      state,
      partnerScenario,
      giveSelect.value,
      receiveSelect.value,
      currentAmount
    );

    if (!current.ok) {
      quote.textContent = current.message;
      confirm.disabled = true;
      return;
    }

    const totalFood =
      current.transportFoodCost +
      (giveSelect.value === "food" ? current.giveAmount : 0);
    const receiveLabel = getResourceLabel(receiveSelect.value).toLowerCase();
    const giveLabel = getResourceLabel(giveSelect.value).toLowerCase();

    const transportDisplay = current.seaTradeFree
      ? `0 food (free sea trade — both families have ports; normally ${current.normalTransportFoodCost} food)`
      : `${current.transportFoodCost} food · ${distanceKm.toFixed(1)} km`;

    quote.innerHTML = `
      <div><strong>Receive:</strong> ${current.receiveAmount} ${receiveLabel} · value ${current.targetValue}</div>
      <div><strong>Pay:</strong> ${current.giveAmount} ${giveLabel} · value ${current.giveValuePaid}</div>
      <div><strong>Rounding loss:</strong> ${current.overpayValue} value</div>
      <div><strong>Transport:</strong> ${transportDisplay}</div>
      ${giveSelect.value === "food" ? `<div><strong>Total food deducted:</strong> ${totalFood}</div>` : ""}
    `;
    confirm.disabled = false;
    confirm.textContent = `Trade ${current.receiveAmount}`;
  };

  giveSelect.addEventListener("change", () => {
    paintAmountCells();
    handlers.onSelectionChange?.(giveSelect.value, receiveSelect.value, currentAmount);
    updateQuote();
  });
  receiveSelect.addEventListener("change", () => {
    handlers.onSelectionChange?.(giveSelect.value, receiveSelect.value, currentAmount);
    updateQuote();
  });
  amountCells.forEach((cell) => {
    cell.addEventListener("click", () => {
      currentAmount = Number(cell.dataset.tradeAmount);
      paintAmountCells();
      handlers.onSelectionChange?.(giveSelect.value, receiveSelect.value, currentAmount);
      updateQuote();
    });
  });
  confirm.addEventListener("click", () =>
    handlers.onTrade(
      partnerScenario.id,
      giveSelect.value,
      receiveSelect.value,
      currentAmount
    )
  );
  paintAmountCells();
  handlers.onSelectionChange?.(giveSelect.value, receiveSelect.value, currentAmount);
  updateQuote();
  els.sidePanel.classList.remove("is-hidden");
}

export function openBuildPanel(state, onStartPlacement) {
  els.panelKicker.textContent = "BUILD";
  els.panelTitle.textContent = "Develop the family";

  const projectHtml =
    state.projects.length === 0
      ? '<p class="muted">No active projects.</p>'
      : state.projects
          .map((project) => {
            const percent = Math.round((project.progress / project.workRequired) * 100);
            return `
              <div class="project-row">
                <div class="project-head"><strong>${project.name}</strong><span>${project.progress}/${project.workRequired}</span></div>
                <div class="progress-track"><div class="progress-value" style="width:${percent}%"></div></div>
              </div>
            `;
          })
          .join("");

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <h3>New project</h3>
      ${buildButton("etxe", state)}
      ${buildButton("field", state)}
      ${buildButton("mine", state)}
      ${buildButton("port", state)}
      <p class="muted">Projects only progress when at least one working-age family member has the Builder occupation.</p>
    </section>
    <section class="panel-section">
      <h3>Active projects</h3>
      ${projectHtml}
    </section>
  `;

  els.panelContent.querySelectorAll("[data-build]").forEach((button) => {
    button.addEventListener("click", () => onStartPlacement(button.dataset.build));
  });

  els.sidePanel.classList.remove("is-hidden");
}

function buildButton(type, state) {
  const definition = BUILD_TYPES[type];
  const cost = Object.entries(definition.cost)
    .map(([resource, amount]) => `${amount} ${resource}`)
    .join(" · ");

  let depositNote = "";
  if (type === "mine") {
    const evaluations = evaluateAllMineralDeposits(state, ETXE_WORK_RADIUS_KM);
    const eligible = evaluations.filter((entry) => entry.eligible);
    if (eligible.length > 0) {
      depositNote = `<span class="muted">Reachable: ${eligible.map((entry) => entry.deposit.name).join(", ")}.</span>`;
    } else if (evaluations.length > 0) {
      const nearest = [...evaluations].sort((a, b) => a.centerDistanceKm - b.centerDistanceKm)[0];
      depositNote = `<span class="muted">No deposit within ${ETXE_WORK_RADIUS_KM} km (nearest: ${nearest.deposit.name}, ${nearest.centerDistanceKm.toFixed(1)} km).</span>`;
    }
  } else if (type === "port") {
    const evaluations = evaluateAllPortSites(state, ETXE_WORK_RADIUS_KM);
    const eligible = evaluations.filter((entry) => entry.eligible);
    if (eligible.length > 0) {
      depositNote = `<span class="muted">Reachable port sites: ${eligible.map((entry) => entry.site.name).join(", ")}.</span>`;
    } else if (evaluations.length > 0) {
      const nearest = [...evaluations].sort((a, b) => a.centerDistanceKm - b.centerDistanceKm)[0];
      depositNote = `<span class="muted">No port site within ${ETXE_WORK_RADIUS_KM} km (nearest: ${nearest.site.name}, ${nearest.centerDistanceKm.toFixed(1)} km).</span>`;
    }
  }

  const requirementText =
    type === "field"
      ? "Needs drained, gently sloped valley land."
      : type === "mine"
        ? "Needs an exposed mineral deposit."
        : type === "port"
          ? "Needs a predefined open-sea port site (e.g. San Sebastián, Getaria)."
          : "Needs stable, drained ground with a manageable slope.";

  return `
    <div class="asset-row">
      <div class="asset-head"><strong>${definition.label}</strong><span>${definition.workRequired} work</span></div>
      <span class="muted">Cost: ${cost}</span>
      <span class="muted">${requirementText}</span>
      ${depositNote}
      <button type="button" data-build="${type}">Choose location</button>
    </div>
  `;
}

export function openResidencePanel(state, residenceId, handlers = {}) {
  const residence = state.residences.find((entry) => entry.id === residenceId);
  if (!residence) return;

  const residents = getLivingPeople(state).filter(
    (person) => person.residenceId === residence.id
  );
  const capacity = getResidenceCapacity(residence);
  const assets = state.assets.filter((asset) => asset.residenceId === residence.id);
  const heads = (residence.headPersonIds ?? [])
    .map((personId) => state.people.find((person) => person.id === personId && person.alive))
    .filter(Boolean);

  els.panelKicker.textContent = residence.opened ? "ETXE" : "NEW ETXE";
  els.panelTitle.textContent = residence.name;

  if (!residence.opened) {
    const eligible = getEligibleEtxeFounders(state);
    const options = eligible
      .map(
        (person) =>
          `<option value="${person.id}">${person.givenName} ${person.surname} · ${person.age} · ${person.occupation}</option>`
      )
      .join("");

    els.panelContent.innerHTML = `
      <section class="panel-section">
        <div class="etxe-capacity-card">
          <strong>Built, not yet opened</strong>
          <span>This etxe needs a founding couple before people can move into it.</span>
          <small>Capacity: ${capacity} · Work radius: ${ETXE_WORK_RADIUS_KM} km</small>
        </div>
      </section>
      <section class="panel-section">
        <h3>Open this etxe</h3>
        <p class="muted">Choose a working-age unmarried man from your family who is not already head of another etxe. Then choose a wife family from the regional commerce map.</p>
        ${eligible.length
          ? `<label>Founding man<select id="etxe-founder">${options}</select></label>
             <button id="choose-wife-family" class="primary wide" type="button">Choose wife family</button>`
          : '<p class="muted">No eligible man is currently available.</p>'}
      </section>
    `;

    const button = els.panelContent.querySelector("#choose-wife-family");
    const select = els.panelContent.querySelector("#etxe-founder");
    button?.addEventListener("click", () =>
      handlers.onBeginOpening?.(residence.id, select.value)
    );
    els.sidePanel.classList.remove("is-hidden");
    return;
  }

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="etxe-capacity-card">
        <strong>👥 ${residents.length}/${capacity}</strong>
        <span>${residents.length >= capacity ? "Full — no births or additional residents" : `${capacity - residents.length} spaces available`}</span>
        <small>Work radius: ${ETXE_WORK_RADIUS_KM} km</small>
      </div>
    </section>
    <section class="panel-section">
      <h3>Heads</h3>
      ${heads.map((person) => `<div class="asset-row"><strong>${person.givenName} ${person.surname}</strong><span class="muted">${person.age} · ${person.occupation}</span></div>`).join("") || '<p class="muted">No heads recorded.</p>'}
    </section>
    <section class="panel-section">
      <h3>Residents</h3>
      ${residents.map((person) => `<div class="asset-row"><strong>${person.givenName} ${person.surname}</strong><span class="muted">${person.age} · ${person.occupation}</span></div>`).join("") || '<p class="muted">No residents yet.</p>'}
    </section>
    <section class="panel-section">
      <h3>Assets</h3>
      ${assets.map((asset) => `<div class="asset-row"><strong>${asset.name}</strong><span class="muted">${asset.type}</span></div>`).join("") || '<p class="muted">No attached productive assets.</p>'}
    </section>
  `;
  els.sidePanel.classList.remove("is-hidden");
}

export function openMarriagePanel(
  state,
  residenceId,
  manId,
  partnerScenario,
  handlers = {}
) {
  const residence = state.residences.find((entry) => entry.id === residenceId);
  const man = getLivingPeople(state).find((person) => person.id === manId);
  const founderCheck = validateEtxeFounder(man);
  const candidate = getMarriageCandidate(state, partnerScenario);
  if (!residence || !founderCheck.ok || !isEligibleFoundingSpouse(candidate)) return;

  const tradeYears = getTradeYearsWithFamily(state, partnerScenario.id);
  const requiredValue = getBrideRequiredValue(state, partnerScenario.id);
  const paymentResources = getMarriagePaymentResources();

  els.panelKicker.textContent = "OPEN ETXE";
  els.panelTitle.textContent = partnerScenario.familyName;

  const paymentOptions = paymentResources
    .map(
      (resource) =>
        `<option value="${resource}">${getResourceLabel(resource)} (${state.stores[resource] ?? 0}) · value ${getResourceValue(resource)}</option>`
    )
    .join("");

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="trade-summary">
        <strong>${candidate.givenName} ${candidate.surname}</strong>
        <span>${candidate.age} years · from ${partnerScenario.familyName}</span>
        <span>Will found ${residence.name} with ${man.givenName} ${man.surname}</span>
      </div>
    </section>
    <section class="panel-section">
      <h3>Marriage payment</h3>
      <p class="muted">Base value 10, reduced by 1 for each distinct year you have traded with this family. You have traded in ${tradeYears} year${tradeYears === 1 ? "" : "s"}, so the required value is ${requiredValue}. Minimum value is 3.</p>
      <p class="muted">Food = 1 · wood = 2 · stone = 3 · livestock = 3. If the chosen resource cannot match the required value exactly, the next whole unit is charged.</p>
      <label>Pay with<select id="marriage-payment">${paymentOptions}</select></label>
      <div id="marriage-quote" class="trade-quote"></div>
      <button id="marriage-confirm" class="primary wide" type="button">Open etxe and marry</button>
    </section>
  `;

  const payment = els.panelContent.querySelector("#marriage-payment");
  const quoteEl = els.panelContent.querySelector("#marriage-quote");
  const confirm = els.panelContent.querySelector("#marriage-confirm");

  const updateQuote = () => {
    const quote = getBridePaymentQuote(
      state,
      partnerScenario.id,
      payment.value
    );
    if (!quote.ok) {
      quoteEl.textContent = quote.message;
      confirm.disabled = true;
      return;
    }
    const extra =
      quote.overpayValue > 0
        ? ` Exact value cannot be matched, so ${quote.paidValue} value is paid.`
        : "";
    quoteEl.textContent =
      `Pay ${quote.amount} ${getResourceLabel(payment.value).toLowerCase()} for required value ${quote.requiredValue}.${extra}`;
    confirm.disabled = !quote.affordable;
  };

  payment.addEventListener("change", updateQuote);
  confirm.addEventListener("click", () =>
    handlers.onConfirmMarriage?.(
      residenceId,
      manId,
      partnerScenario.id,
      payment.value
    )
  );
  updateQuote();
  els.sidePanel.classList.remove("is-hidden");
}

export function triggerLoadSavePicker() {
  if (!els.loadSaveInput) return;
  els.loadSaveInput.value = "";
  els.loadSaveInput.click();
}

export function openSavePanel(state, handlers = {}, options = {}) {
  els.panelKicker.textContent = "SAVE GAME";
  els.panelTitle.textContent = "Export or load";

  const living = getLivingPeople(state).length;
  const seasonLabel = `${getCurrentSeason(state)} ${state.date.year}`;
  const unsavedLabel = options.hasUnsavedChanges
    ? "Unsaved changes since last export/load."
    : "Up to date with last export/load.";

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="etxe-roster-card">
        <div class="etxe-head">
          <strong>${state.familyName}</strong>
          <span>${seasonLabel}</span>
        </div>
        <span class="muted">${state.residences.length} etxe${state.residences.length === 1 ? "" : "ak"} · ${living} people · ${state.projects.length} active project${state.projects.length === 1 ? "" : "s"}</span>
        <span class="muted">${unsavedLabel}</span>
      </div>
    </section>
    <section class="panel-section">
      <h3>Portable save file</h3>
      <p class="muted">Export downloads a versioned JSON save including your family, neighbors, active projects, animals, and deterministic RNG state. Loading validates the file locally first.</p>
      <div class="save-panel-actions">
        <button id="panel-export-save" class="primary wide" type="button">Export save</button>
        <button id="panel-load-save" class="wide" type="button">Load save</button>
      </div>
    </section>
  `;

  els.panelContent.querySelector("#panel-export-save")?.addEventListener("click", () => {
    handlers.onExportSave?.();
  });
  els.panelContent.querySelector("#panel-load-save")?.addEventListener("click", () => {
    handlers.onLoadSave?.();
  });

  els.sidePanel.classList.remove("is-hidden");
}

export function openAssetPanel(state, assetId) {
  const asset = state.assets.find((entry) => entry.id === assetId);
  if (!asset) return;

  const residence = state.residences.find((entry) => entry.id === asset.residenceId);
  els.panelKicker.textContent = asset.type;
  els.panelTitle.textContent = asset.name;

  let detail = "";
  if (asset.type === "field") {
    detail = `Sown: ${asset.state.sown ? "yes" : "no"} · Tended: ${asset.state.tended ? "yes" : "no"}`;
  }

  els.panelContent.innerHTML = `
    <section class="panel-section">
      <div class="asset-row">
        <strong>${asset.type}</strong>
        <span class="muted">Attached to ${residence?.name ?? "unknown etxe"}</span>
        ${detail ? `<span class="muted">${detail}</span>` : ""}
      </div>
    </section>
  `;
  els.sidePanel.classList.remove("is-hidden");
}

export function closePanel() {
  els.sidePanel.classList.add("is-hidden");
}

export function showPlacement(type, state = null) {
  if (type === "field") {
    els.placementText.textContent = `Tap within ${ETXE_WORK_RADIUS_KM} km of one of your etxeak to clear a field.`;
  } else if (type === "mine") {
    const evaluations = state ? evaluateAllMineralDeposits(state, ETXE_WORK_RADIUS_KM) : [];
    const eligible = evaluations.filter((entry) => entry.eligible);
    if (state && eligible.length === 0) {
      const nearest = [...evaluations].sort((a, b) => a.centerDistanceKm - b.centerDistanceKm)[0];
      els.placementText.textContent = nearest
        ? `No mineral deposit within ${ETXE_WORK_RADIUS_KM} km (nearest: ${nearest.deposit.name}, ${nearest.centerDistanceKm.toFixed(1)} km away). Expand an etxe closer.`
        : `No active mineral deposit within ${ETXE_WORK_RADIUS_KM} km of your etxeak.`;
    } else {
      els.placementText.textContent = `Tap inside a highlighted green mineral deposit within ${ETXE_WORK_RADIUS_KM} km of an etxe.`;
    }
  } else if (type === "port") {
    const evaluations = state ? evaluateAllPortSites(state, ETXE_WORK_RADIUS_KM) : [];
    const eligible = evaluations.filter((entry) => entry.eligible);
    if (state && eligible.length === 0) {
      const nearest = [...evaluations].sort((a, b) => a.centerDistanceKm - b.centerDistanceKm)[0];
      els.placementText.textContent = nearest
        ? `No predefined open-sea port site within ${ETXE_WORK_RADIUS_KM} km (nearest: ${nearest.site.name}, ${nearest.centerDistanceKm.toFixed(1)} km away).`
        : `No predefined open-sea port site within ${ETXE_WORK_RADIUS_KM} km of your etxeak.`;
    } else {
      els.placementText.textContent = `Tap a highlighted green predefined open-sea port site within ${ETXE_WORK_RADIUS_KM} km of an etxe.`;
    }
  } else {
    els.placementText.textContent = `Tap within ${ETXE_WORK_RADIUS_KM} km of an existing etxe so builders can reach the site.`;
  }
  els.placementBanner.classList.remove("is-hidden");
  closePanel();
}

export function hidePlacement() {
  els.placementBanner.classList.add("is-hidden");
}

export function showSummary(summary) {
  els.summaryTitle.textContent = `${summary.season} ${summary.year}`;
  els.summaryContent.innerHTML = (
    summary.messages.length ? summary.messages : ["Nothing notable happened this season."]
  )
    .map((message) => `<div class="summary-line">${message}</div>`)
    .join("");
  els.summaryOverlay.classList.remove("is-hidden");
}

export function showToast(message) {
  clearTimeout(toastTimer);
  els.toast.textContent = message;
  els.toast.classList.remove("is-hidden");
  toastTimer = setTimeout(() => els.toast.classList.add("is-hidden"), 2600);
}
