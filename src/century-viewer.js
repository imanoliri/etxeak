// In-app 100-Year Village Simulator, Causal Diagnostics & Timeline/Replay Viewer (#130).
// Renders inside #century-overlay using pure HTML/SVG with zero external dependencies.

import { STARTING_SCENARIOS } from "./scenarios.js";
import { createFoundingHeraldry } from "./heraldry.js";
import { renderShieldSvg } from "./heraldry-svg.js";
import {
  CENTURY_START_YEAR,
  CLERK_STRATEGIES,
  CLERK_STRATEGY_BY_ID,
  HOUSEHOLD_LOSS_CAUSES,
  IRON_MINE_IDLE_CAUSES,
  buildCenturyCohortTasks,
  finalizeCenturyCohort,
  simulateCenturyVillage
} from "./century-sim.js";

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getMetricValue(snap, metric) {
  if (!snap) return 0;
  if (metric === "population") return snap.population ?? 0;
  if (metric === "households") return snap.activeHouseholds ?? 0;
  if (metric === "ironTools") return (snap.cumulativeIronProduced ?? 0) + (snap.cumulativeToolsProduced ?? 0);
  if (metric === "food") return snap.stores?.food ?? 0;
  return 0;
}

const CHART_SERIES = [
  { id: "population", label: "Pop", color: "#2d5f3e" },
  { id: "households", label: "Active Hearths", color: "#9c3e52" },
  { id: "food", label: "Food", color: "#b68526" },
  { id: "ironTools", label: "Iron+Tools (cumul.)", color: "#465878" }
];

function renderTimelineSvg(primaryRun, compareRun, scrubYear, activeMetric) {
  const width = 680;
  const height = 220;
  const padL = 44;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const snaps = primaryRun?.snapshots ?? [];
  const compareSnaps = compareRun?.snapshots ?? [];
  if (snaps.length < 2) {
    return '<div class="muted century-empty">Run a simulation to view the 100-year trajectory.</div>';
  }

  const startYear = snaps[0].year;
  const endYear = snaps[snaps.length - 1].year;
  const yearSpan = Math.max(1, endYear - startYear);

  let maxVal = 4;
  for (const s of snaps) {
    maxVal = Math.max(maxVal, getMetricValue(s, activeMetric));
  }
  for (const s of compareSnaps) {
    maxVal = Math.max(maxVal, getMetricValue(s, activeMetric));
  }
  const yMax = Math.ceil(maxVal * 1.12);

  const xOf = (year) => padL + ((year - startYear) / yearSpan) * innerW;
  const yOf = (val) => padT + innerH - (val / yMax) * innerH;

  const buildPath = (list) =>
    list
      .map((s, i) => `${i === 0 ? "M" : "L"}${xOf(s.year).toFixed(1)},${yOf(getMetricValue(s, activeMetric)).toFixed(1)}`)
      .join(" ");

  // Subtle horizontal gridlines (0%, 50%, 100%)
  const gridLines = [0, 0.5, 1]
    .map((frac) => {
      const y = padT + innerH * (1 - frac);
      const val = Math.round(yMax * frac);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" class="century-grid-line" />
              <text x="${padL - 6}" y="${(y + 4).toFixed(1)}" class="century-axis-label" text-anchor="end">${val}</text>`;
    })
    .join("");

  // Year ticks every 20 years
  const yearTicks = [];
  for (let yr = startYear; yr <= endYear; yr += 20) {
    const x = xOf(yr);
    yearTicks.push(
      `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + innerH}" class="century-year-line" />
       <text x="${x.toFixed(1)}" y="${height - 8}" class="century-axis-label" text-anchor="middle">${yr}</text>`
    );
  }

  // Idle iron mine bands along bottom of chart
  const bandW = Math.max(2, innerW / snaps.length);
  const idleBands = snaps
    .filter((s) => (s.idleIronSeasonsYear ?? 0) > 0)
    .map((s) => {
      const opacity = Math.min(0.45, 0.1 + (s.idleIronSeasonsYear / 4) * 0.35);
      return `<rect x="${(xOf(s.year) - bandW * 0.5).toFixed(1)}" y="${padT + innerH - 7}" width="${bandW.toFixed(1)}" height="7" fill="#a8332c" opacity="${opacity.toFixed(2)}" />`;
    })
    .join("");

  const comparePath = compareSnaps.length
    ? `<path d="${buildPath(compareSnaps)}" fill="none" stroke="${CLERK_STRATEGY_BY_ID[compareRun.meta.strategyId]?.color ?? "#666"}" stroke-width="2" stroke-dasharray="5 4" opacity="0.82" />`
    : "";

  const primaryColor = CLERK_STRATEGY_BY_ID[primaryRun.meta.strategyId]?.color ?? "#2d5f3e";
  const primaryPath = `<path d="${buildPath(snaps)}" fill="none" stroke="${primaryColor}" stroke-width="2.6" />`;

  // Turning point pins
  const pins = (primaryRun.turningPoints ?? [])
    .slice(0, 14)
    .map((tp) => {
      const snap = snaps.find((s) => s.year === tp.year) ?? snaps[0];
      const cx = xOf(tp.year);
      const cy = yOf(getMetricValue(snap, activeMetric));
      const color =
        tp.category === "extinction" || tp.category === "backfire"
          ? "#a8332c"
          : tp.category === "household_loss"
            ? "#b3541e"
            : tp.category === "famine"
              ? "#c68b2c"
              : "#465878";
      return `<g class="century-pin" data-century-jump-year="${tp.year}" role="button" tabindex="0">
        <title>${esc(`${tp.year}: ${tp.title}`)}</title>
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5" fill="${color}" stroke="#fffaf0" stroke-width="1.5" />
      </g>`;
    })
    .join("");

  // Active scrub cursor
  const scrubSnap = snaps.find((s) => s.year === scrubYear) ?? snaps[0];
  const sx = xOf(scrubSnap.year);
  const sy = yOf(getMetricValue(scrubSnap, activeMetric));

  return `<svg class="century-chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="100-year simulation chart">
    ${gridLines}
    ${yearTicks.join("")}
    ${idleBands}
    ${comparePath}
    ${primaryPath}
    ${pins}
    <line x1="${sx.toFixed(1)}" y1="${padT}" x2="${sx.toFixed(1)}" y2="${padT + innerH}" class="century-scrub-line" />
    <circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="5.5" fill="${primaryColor}" stroke="#ffffff" stroke-width="2" />
  </svg>`;
}

function renderCauseBars(causes, emptyMessage, { onInspectLabel = "Inspect example" } = {}) {
  if (!causes || causes.length === 0) {
    return `<p class="muted">${esc(emptyMessage)}</p>`;
  }
  const maxShare = Math.max(...causes.map((c) => c.sharePct), 1);
  return `<div class="century-cause-bars">
    ${causes
      .map((c) => {
        const w = Math.max(4, Math.round((c.sharePct / maxShare) * 100));
        const exBtn = c.example
          ? `<button type="button" class="century-link-btn" data-century-example-strategy="${esc(c.example.strategyId)}" data-century-example-valley="${esc(c.example.baseScenarioId)}" data-century-example-seed="${c.example.seed}" data-century-example-year="${c.example.year}">${esc(onInspectLabel)} (${c.example.year})</button>`
          : "";
        return `<div class="century-cause-row">
          <div class="century-cause-meta">
            <strong>${esc(c.label)}</strong>
            <span>${c.count} (${c.sharePct}%)</span>
          </div>
          <div class="century-cause-track">
            <span style="width:${w}%;background:${esc(c.color)}"></span>
          </div>
          <div class="century-cause-foot">
            <small class="muted">${esc(c.explanation)}</small>
            ${exBtn}
          </div>
        </div>`;
      })
      .join("")}
  </div>`;
}

function renderSingleRunCauses(causeMap, metadata, emptyMessage) {
  const total = Object.values(causeMap ?? {}).reduce((s, v) => s + v, 0);
  if (total === 0) return `<p class="muted">${esc(emptyMessage)}</p>`;
  const ranked = Object.entries(causeMap)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([code, count]) => ({
      code,
      label: metadata[code]?.label ?? code,
      color: metadata[code]?.color ?? "#666",
      explanation: metadata[code]?.explanation ?? "",
      count,
      sharePct: Number(((count / total) * 100).toFixed(1)),
      example: null
    }));
  return renderCauseBars(ranked, emptyMessage);
}

export function createCenturyViewerController({
  overlayEl,
  contentEl,
  closeBtnEl,
  scenarios = [],
  onPlayScenario = null,
  onPlayCustom = null,
  onClose = null
} = {}) {
  const state = {
    open: false,
    tab: "replay",
    strategyId: scenarios[0]?.strategyId ?? "iron_rush",
    compareStrategyId: "balanced_steward",
    baseScenarioId: scenarios[0]?.baseScenarioId ?? "aizpea-goierri",
    seed: scenarios[0]?.seed ?? 126137,
    metric: "population",
    scrubYear: CENTURY_START_YEAR,
    playing: false,
    speed: 1,
    playTimer: null,
    primaryRun: null,
    compareRun: null,
    cohortSeeds: 20,
    cohortBaseSeed: 126000,
    cohortRunning: false,
    cohortProgress: { done: 0, total: 0 },
    cohortReport: null,
    cohortTimer: null,
    scenarioPreviews: new Map()
  };

  function stopReplayTimer() {
    if (state.playTimer !== null) {
      window.clearInterval(state.playTimer);
      state.playTimer = null;
    }
    state.playing = false;
  }

  function stopCohortJob() {
    if (state.cohortTimer !== null) {
      window.clearTimeout(state.cohortTimer);
      state.cohortTimer = null;
    }
    state.cohortRunning = false;
  }

  function runSelectedReplay() {
    stopReplayTimer();
    state.primaryRun = simulateCenturyVillage({
      baseScenarioId: state.baseScenarioId,
      seed: state.seed,
      strategyId: state.strategyId,
      years: 100
    });
    state.compareRun =
      state.compareStrategyId && state.compareStrategyId !== "none" && state.compareStrategyId !== state.strategyId
        ? simulateCenturyVillage({
            baseScenarioId: state.baseScenarioId,
            seed: state.seed,
            strategyId: state.compareStrategyId,
            years: 100,
            keepHearths: false
          })
        : null;
    state.scrubYear = Math.max(
      state.primaryRun.meta.startYear,
      Math.min(state.primaryRun.meta.startYear + state.primaryRun.meta.years, state.scrubYear)
    );
  }

  function ensureScenarioPreviews() {
    for (const sc of scenarios) {
      if (!state.scenarioPreviews.has(sc.id)) {
        state.scenarioPreviews.set(
          sc.id,
          simulateCenturyVillage({
            baseScenarioId: sc.baseScenarioId,
            seed: sc.seed,
            strategyId: sc.strategyId,
            years: 100,
            keepHearths: false
          })
        );
      }
    }
  }

  function startCohortRun() {
    stopCohortJob();
    const tasks = buildCenturyCohortTasks({
      seedsPerStrategy: state.cohortSeeds,
      baseSeed: state.cohortBaseSeed,
      years: 100
    });
    const runs = [];
    let index = 0;
    const t0 = performance.now();
    state.cohortRunning = true;
    state.cohortProgress = { done: 0, total: tasks.length };
    render();

    const step = () => {
      if (!state.cohortRunning) return;
      const chunkStart = performance.now();
      while (index < tasks.length && performance.now() - chunkStart < 45) {
        runs.push(simulateCenturyVillage(tasks[index]));
        index += 1;
      }
      state.cohortProgress = { done: index, total: tasks.length };
      if (index < tasks.length) {
        renderProgressOnly();
        state.cohortTimer = window.setTimeout(step, 0);
      } else {
        state.cohortRunning = false;
        state.cohortTimer = null;
        state.cohortReport = finalizeCenturyCohort(runs, {
          elapsedMs: performance.now() - t0,
          years: 100,
          baseSeed: state.cohortBaseSeed
        });
        render();
      }
    };
    state.cohortTimer = window.setTimeout(step, 0);
  }

  function renderProgressOnly() {
    const bar = contentEl?.querySelector("[data-cohort-progress-bar]");
    const label = contentEl?.querySelector("[data-cohort-progress-label]");
    if (bar && label) {
      const pct = state.cohortProgress.total
        ? Math.round((state.cohortProgress.done / state.cohortProgress.total) * 100)
        : 0;
      bar.style.width = `${pct}%`;
      label.textContent = `Simulating ${state.cohortProgress.done} / ${state.cohortProgress.total} villages (${pct}%)…`;
    }
  }

  function togglePlay() {
    if (!state.primaryRun) return;
    if (state.playing) {
      stopReplayTimer();
      render();
      return;
    }
    const endYear = state.primaryRun.meta.startYear + state.primaryRun.meta.years;
    if (state.scrubYear >= endYear) {
      state.scrubYear = state.primaryRun.meta.startYear;
    }
    state.playing = true;
    const intervalMs = state.speed >= 4 ? 120 : 420;
    state.playTimer = window.setInterval(() => {
      if (!state.playing || !state.primaryRun) return;
      if (state.scrubYear >= endYear) {
        stopReplayTimer();
        render();
        return;
      }
      state.scrubYear += 1;
      render();
    }, intervalMs);
    render();
  }

  function jumpTurningPoint(dir) {
    const tps = state.primaryRun?.turningPoints ?? [];
    if (!tps.length) return;
    const years = [...new Set(tps.map((tp) => tp.year))].sort((a, b) => a - b);
    if (dir > 0) {
      const next = years.find((y) => y > state.scrubYear) ?? years[years.length - 1];
      state.scrubYear = next;
    } else {
      const prev = [...years].reverse().find((y) => y < state.scrubYear) ?? years[0];
      state.scrubYear = prev;
    }
    render();
  }

  function renderReplayTab() {
    if (!state.primaryRun) runSelectedReplay();
    const run = state.primaryRun;
    const cmp = state.compareRun;
    const snaps = run.snapshots;
    const startYear = run.meta.startYear;
    const endYear = startYear + run.meta.years;
    const snap = snaps.find((s) => s.year === state.scrubYear) ?? snaps[0];
    const cmpSnap = cmp?.snapshots.find((s) => s.year === state.scrubYear) ?? null;
    const s = run.summary;

    const strategyOptions = CLERK_STRATEGIES.map(
      (st) => `<option value="${esc(st.id)}" ${state.strategyId === st.id ? "selected" : ""}>${esc(st.name)}</option>`
    ).join("");
    const compareOptions = [
      `<option value="none" ${state.compareStrategyId === "none" ? "selected" : ""}>No comparison</option>`,
      ...CLERK_STRATEGIES.map(
        (st) => `<option value="${esc(st.id)}" ${state.compareStrategyId === st.id ? "selected" : ""}>vs ${esc(st.shortLabel)}</option>`
      )
    ].join("");
    const valleyOptions = STARTING_SCENARIOS.map(
      (v) => `<option value="${esc(v.id)}" ${state.baseScenarioId === v.id ? "selected" : ""}>${esc(v.placeName)} (${esc(v.familyName.split(" ")[0])})</option>`
    ).join("");

    const metricPills = CHART_SERIES.map(
      (m) => `<button type="button" class="chronicle-tab${state.metric === m.id ? " is-active" : ""}" data-century-metric="${m.id}">${esc(m.label)}</button>`
    ).join("");

    const presetButtons = scenarios
      .map(
        (sc) => `<button type="button" class="century-preset-btn${state.baseScenarioId === sc.baseScenarioId && state.strategyId === sc.strategyId && state.seed === sc.seed ? " is-active" : ""}" data-century-preset="${esc(sc.id)}">${esc(sc.title)}</button>`
      )
      .join("");

    const hearthCards = (snap.hearths ?? [])
      .map((h) => {
        const icon = h.kind === "herri" || h.kind === "hiri" ? "🏘️" : "🏠";
        const capText = h.capacity ? `${h.population}/${h.capacity}` : `${h.population} ppl`;
        return `<div class="century-hearth-chip is-${esc(h.status)}">
          <span>${icon} <strong>${esc(h.name)}</strong></span>
          <small>${esc(capText)} · ${esc(h.status)}</small>
        </div>`;
      })
      .join("");

    const idleReasonLabel = snap.dominantIdleIronCause
      ? IRON_MINE_IDLE_CAUSES[snap.dominantIdleIronCause]?.label ?? snap.dominantIdleIronCause
      : "Worked cleanly";

    const turningPointsHtml = run.turningPoints.length
      ? run.turningPoints
          .map(
            (tp) => `<button type="button" class="century-tp-item${tp.year === state.scrubYear ? " is-active" : ""}" data-century-jump-year="${tp.year}">
              <span class="century-tp-year">${tp.year}</span>
              <span class="century-tp-body">
                <strong>${esc(tp.title)}</strong>
                <small>${esc(tp.detail)}</small>
              </span>
            </button>`
          )
          .join("")
      : '<p class="muted">No dramatic turning points recorded for this run.</p>';

    const matchingScenario = scenarios.find(
      (sc) => sc.baseScenarioId === state.baseScenarioId && sc.strategyId === state.strategyId && sc.seed === state.seed
    );

    const outcomeClass =
      s.outcomeTag === "extinct" || s.outcomeTag === "backfired"
        ? "is-backfire"
        : s.outcomeTag === "thriving"
          ? "is-good"
          : "is-neutral";

    return `
      <section class="century-controls">
        <div class="century-control-row">
          <label>Strategy <select data-century-strategy>${strategyOptions}</select></label>
          <label>Compare <select data-century-compare>${compareOptions}</select></label>
          <label>Valley <select data-century-valley>${valleyOptions}</select></label>
          <label>Seed <input type="number" data-century-seed value="${state.seed}" step="1" /></label>
          <button type="button" class="primary" data-century-run>Run 100y</button>
        </div>
        <div class="century-preset-row">
          <span class="muted">Curated cases:</span>
          ${presetButtons}
        </div>
      </section>

      <section class="century-kpi-strip">
        <div class="century-kpi"><small>Outcome</small><strong class="century-badge ${outcomeClass}">${esc(s.outcomeTag)}</strong></div>
        <div class="century-kpi"><small>Y25 → Y100 Pop</small><strong>${s.year25.population} → ${s.year100.population}</strong></div>
        <div class="century-kpi"><small>Y25 → Y100 Hearths</small><strong>${s.year25.activeHouseholds} → ${s.year100.activeHouseholds}</strong></div>
        <div class="century-kpi"><small>Iron + Tools</small><strong>${s.cumulativeIronProduced + s.cumulativeToolsProduced}</strong></div>
        <div class="century-kpi"><small>Idle Iron Mine</small><strong>${(s.idleIronRate * 100).toFixed(1)}%</strong></div>
        <div class="century-kpi"><small>Disappearances / Famine</small><strong>${s.householdDisappearances} / ${s.shortageSeasonsTotal}s</strong></div>
      </section>

      <section class="century-section">
        <div class="century-chart-head">
          <div class="chronicle-group-tabs" role="group" aria-label="Chart metric">${metricPills}</div>
          <div class="century-legend-inline">
            <span><i style="background:${esc(CLERK_STRATEGY_BY_ID[run.meta.strategyId]?.color ?? "#2d5f3e")}"></i>${esc(run.meta.strategyShortLabel)}</span>
            ${cmp ? `<span><i class="is-dashed" style="border-color:${esc(CLERK_STRATEGY_BY_ID[cmp.meta.strategyId]?.color ?? "#666")}"></i>${esc(cmp.meta.strategyShortLabel)}</span>` : ""}
            <span><i class="is-band"></i>Idle iron</span>
          </div>
        </div>
        <div class="century-chart-wrap">${renderTimelineSvg(run, cmp, state.scrubYear, state.metric)}</div>
        <div class="century-scrubber">
          <button type="button" data-century-play>${state.playing ? "Pause" : "Play"}</button>
          <button type="button" data-century-speed>${state.speed}×</button>
          <button type="button" data-century-tp-prev title="Previous turning point">◀ TP</button>
          <input type="range" min="${startYear}" max="${endYear}" value="${state.scrubYear}" data-century-slider aria-label="Replay year" />
          <button type="button" data-century-tp-next title="Next turning point">TP ▶</button>
          <strong class="century-scrub-year">${snap.year} · ${esc(snap.eraLabel)}</strong>
        </div>
      </section>

      <section class="century-inspector">
        <div class="century-inspector-head">
          <div>
            <h3>Year ${snap.year} Snapshot (${esc(run.meta.placeName)})</h3>
            <small class="muted">Pop ${snap.population} (${snap.workers} workers) · Active hearths ${snap.activeHouseholds} · Stalled ${snap.stalledHouseholds} · Vacant ${snap.vacantHouseholds}${cmpSnap ? ` · ${esc(cmp.meta.strategyShortLabel)} pop ${cmpSnap.population} (${cmpSnap.activeHouseholds} hearths)` : ""}</small>
          </div>
          <button type="button" class="primary" data-century-play-live="${esc(matchingScenario?.id ?? "")}">
            ${matchingScenario ? `Play "${esc(matchingScenario.title)}"` : "Play this Era 3 village"}
          </button>
        </div>
        <div class="century-resource-ribbon">
          <span>🌾 ${snap.stores.food}</span>
          <span>🌲 ${snap.stores.wood}</span>
          <span>⛰️ ${snap.stores.stone}</span>
          <span>🐑 ${snap.stores.livestock}</span>
          <span>⚒️ ${snap.stores.iron}</span>
          <span>🛠️ ${snap.stores.tools}</span>
          <span>💰 ${snap.stores.gold}</span>
          <span class="century-mine-chip${snap.idleIronSeasonsYear > 0 ? " is-idle" : ""}">
            Iron mine: ${snap.workedIronSeasonsYear}/4 worked${snap.idleIronSeasonsYear > 0 ? ` · ${esc(idleReasonLabel)}` : ""}
          </span>
        </div>
        <div class="century-hearth-grid">${hearthCards || '<span class="muted">No opened hearths.</span>'}</div>
      </section>

      <div class="century-two-col">
        <section class="century-section">
          <h3>Key turning points</h3>
          <div class="century-tp-list">${turningPointsHtml}</div>
        </section>
        <section class="century-section">
          <h3>Why households disappeared / stalled</h3>
          ${renderSingleRunCauses(s.householdCauses, HOUSEHOLD_LOSS_CAUSES, "No household disappearances or stalls in this run.")}
          <h3 style="margin-top:14px">Why the iron mine stayed idle</h3>
          ${renderSingleRunCauses(s.ironMineCauses, IRON_MINE_IDLE_CAUSES, "Iron mine stayed active every season.")}
        </section>
      </div>
    `;
  }

  function renderCohortTab() {
    const report = state.cohortReport;
    const pct = state.cohortProgress.total
      ? Math.round((state.cohortProgress.done / state.cohortProgress.total) * 100)
      : 0;

    const progressHtml = state.cohortRunning
      ? `<div class="century-progress">
          <div class="century-progress-track"><span data-cohort-progress-bar style="width:${pct}%"></span></div>
          <small data-cohort-progress-label>Simulating ${state.cohortProgress.done} / ${state.cohortProgress.total} villages (${pct}%)…</small>
        </div>`
      : "";

    if (!report) {
      return `
        <section class="century-controls">
          <div class="century-control-row">
            <label>Cohort size
              <select data-cohort-seeds>
                <option value="10" ${state.cohortSeeds === 10 ? "selected" : ""}>50 villages (10 / strategy)</option>
                <option value="20" ${state.cohortSeeds === 20 ? "selected" : ""}>100 villages (20 / strategy)</option>
                <option value="40" ${state.cohortSeeds === 40 ? "selected" : ""}>200 villages (40 / strategy)</option>
                <option value="60" ${state.cohortSeeds === 60 ? "selected" : ""}>300 villages (60 / strategy)</option>
              </select>
            </label>
            <label>Base seed <input type="number" data-cohort-base-seed value="${state.cohortBaseSeed}" step="1" /></label>
            <button type="button" class="primary" data-cohort-run ${state.cohortRunning ? "disabled" : ""}>Run Cohort</button>
          </div>
          ${progressHtml}
        </section>
        <p class="muted" style="margin:14px 0">Run 100–300 deterministic 100-year village simulations directly in your browser (chunked so the UI stays responsive) to compare Era 3 Clerk strategies at Year 25 vs Year 100 and trace causal bottlenecks.</p>
      `;
    }

    const rowsHtml = report.strategies
      .map(
        (st) => `<tr>
          <td><span class="century-swatch" style="background:${esc(st.color)}"></span><strong>${esc(st.shortLabel)}</strong></td>
          <td>${st.survivalRatePct}%</td>
          <td>${st.avgPop25} → <strong>${st.avgPop100}</strong></td>
          <td>${st.avgActiveHH25} → <strong>${st.avgActiveHH100}</strong></td>
          <td>${st.avgIronTools25} → <strong>${st.avgIronTools100}</strong></td>
          <td>${st.avgIdleIronPct}%</td>
          <td>${st.avgDisappearances}</td>
          <td>${st.avgShortageSeasons}</td>
        </tr>`
      )
      .join("");

    const backfireHtml = report.backfirePairs.length
      ? `<div class="century-backfire-list">
          ${report.backfirePairs
            .slice(0, 5)
            .map(
              (p) => `<div class="century-backfire-card">
                <div>
                  <span class="century-badge is-backfire">Short-Term Winner → Late Backfire</span>
                  <strong>${esc(p.strategyShortLabel)} · ${esc(p.placeName)} (seed ${p.seed})</strong>
                  <small class="muted">Y25 vs Balanced: ${p.earlyPopDelta >= 0 ? "+" : ""}${p.earlyPopDelta} pop, ${p.earlyHHDelta >= 0 ? "+" : ""}${p.earlyHHDelta} hearths, ${p.earlyIronDelta >= 0 ? "+" : ""}${p.earlyIronDelta} iron+tools → Y100: ${p.candidatePop100} vs ${p.baselinePop100} pop (${p.candidateDisappearances} vs ${p.baselineDisappearances} disappearances)</small>
                </div>
                <button type="button" data-century-example-strategy="${esc(p.strategyId)}" data-century-example-valley="${esc(p.baseScenarioId)}" data-century-example-seed="${p.seed}" data-century-example-year="1285">Inspect replay</button>
              </div>`
            )
            .join("")}
        </div>`
      : '<p class="muted">No backfire pairs detected in this sample.</p>';

    return `
      <section class="century-controls">
        <div class="century-control-row">
          <label>Cohort size
            <select data-cohort-seeds>
              <option value="10" ${state.cohortSeeds === 10 ? "selected" : ""}>50 villages (10 / strategy)</option>
              <option value="20" ${state.cohortSeeds === 20 ? "selected" : ""}>100 villages (20 / strategy)</option>
              <option value="40" ${state.cohortSeeds === 40 ? "selected" : ""}>200 villages (40 / strategy)</option>
              <option value="60" ${state.cohortSeeds === 60 ? "selected" : ""}>300 villages (60 / strategy)</option>
            </select>
          </label>
          <label>Base seed <input type="number" data-cohort-base-seed value="${state.cohortBaseSeed}" step="1" /></label>
          <button type="button" class="primary" data-cohort-run ${state.cohortRunning ? "disabled" : ""}>Run Again</button>
        </div>
        ${progressHtml}
        <small class="muted">${report.meta.totalVillages} villages · ${report.meta.totalSeasons.toLocaleString()} seasons · ${(report.meta.elapsedMs / 1000).toFixed(1)}s</small>
      </section>

      <section class="century-section">
        <h3>Strategy Comparison: Year 25 → Year 100</h3>
        <div class="century-table-wrap">
          <table class="century-cohort-table">
            <thead>
              <tr><th>Strategy</th><th>Survive</th><th>Pop</th><th>Hearths</th><th>Iron+Tools</th><th>Idle Iron</th><th>Disapp.</th><th>Famine</th></tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </section>

      <section class="century-section">
        <h3>Short-Term Winners That Backfired Later (vs Balanced Steward)</h3>
        ${backfireHtml}
      </section>

      <div class="century-two-col">
        <section class="century-section">
          <h3>Why Households Disappear</h3>
          ${renderCauseBars(report.householdDisappearanceCauses, "No household disappearances recorded.")}
        </section>
        <section class="century-section">
          <h3>Why Iron Mines Stay Idle</h3>
          ${renderCauseBars(report.idleIronMineCauses, "No idle iron mine seasons recorded.")}
        </section>
      </div>
    `;
  }

  function renderScenariosTab() {
    ensureScenarioPreviews();
    const cards = scenarios
      .map((sc) => {
        const base = STARTING_SCENARIOS.find((v) => v.id === sc.baseScenarioId) ?? STARTING_SCENARIOS[0];
        const preview = state.scenarioPreviews.get(sc.id);
        const s = preview?.summary;
        const crestHtml = renderShieldSvg(createFoundingHeraldry(base), { width: 38, height: 46, compact: true });
        const badgeCls = sc.highlightType === "backfire" ? "is-backfire" : "is-neutral";
        return `<article class="century-scenario-card">
          <div class="century-scenario-head">
            ${crestHtml}
            <div>
              <span class="century-badge ${badgeCls}">${esc(sc.badge)}</span>
              <h3>${esc(sc.title)}</h3>
              <small class="muted">${esc(base.placeName)} · 1260 Era 3 · Seed ${sc.seed}</small>
            </div>
          </div>
          <p>${esc(sc.description)}</p>
          <p class="century-lesson"><strong>Why it matters:</strong> ${esc(sc.lesson)}</p>
          ${s ? `<div class="century-scenario-metrics">
            <span>Y25: ${s.year25.population} ppl · ${s.year25.activeHouseholds} hearths</span>
            <span>Y100: ${s.year100.population} ppl · ${s.year100.activeHouseholds} hearths</span>
            <span>Idle iron: ${(s.idleIronRate * 100).toFixed(1)}%</span>
            <span>Disapp.: ${s.householdDisappearances}</span>
          </div>` : ""}
          <div class="century-scenario-actions">
            <button type="button" class="primary" data-century-play-scenario="${esc(sc.id)}">Play scenario</button>
            <button type="button" data-century-inspect-scenario="${esc(sc.id)}">Inspect 100y replay</button>
          </div>
        </article>`;
      })
      .join("");
    return `<div class="century-scenarios-grid">${cards}</div>`;
  }

  function render() {
    if (!contentEl) return;
    const bodyHtml =
      state.tab === "cohort"
        ? renderCohortTab()
        : state.tab === "scenarios"
          ? renderScenariosTab()
          : renderReplayTab();

    contentEl.innerHTML = `
      <nav class="century-tabs" role="tablist" aria-label="100-year simulator views">
        <button type="button" role="tab" aria-selected="${state.tab === "replay"}" class="century-tab-btn${state.tab === "replay" ? " is-active" : ""}" data-century-tab="replay">Replay Viewer</button>
        <button type="button" role="tab" aria-selected="${state.tab === "cohort"}" class="century-tab-btn${state.tab === "cohort" ? " is-active" : ""}" data-century-tab="cohort">Strategy Cohort</button>
        <button type="button" role="tab" aria-selected="${state.tab === "scenarios"}" class="century-tab-btn${state.tab === "scenarios" ? " is-active" : ""}" data-century-tab="scenarios">3 Clerk Scenarios</button>
      </nav>
      <div class="century-body">${bodyHtml}</div>
    `;
    bindEvents();
  }

  function bindEvents() {
    contentEl.querySelectorAll("[data-century-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopReplayTimer();
        state.tab = btn.dataset.centuryTab;
        render();
      });
    });

    const stratSel = contentEl.querySelector("[data-century-strategy]");
    if (stratSel) stratSel.addEventListener("change", () => { state.strategyId = stratSel.value; runSelectedReplay(); render(); });
    const cmpSel = contentEl.querySelector("[data-century-compare]");
    if (cmpSel) cmpSel.addEventListener("change", () => { state.compareStrategyId = cmpSel.value; runSelectedReplay(); render(); });
    const valSel = contentEl.querySelector("[data-century-valley]");
    if (valSel) valSel.addEventListener("change", () => { state.baseScenarioId = valSel.value; runSelectedReplay(); render(); });
    const seedInput = contentEl.querySelector("[data-century-seed]");
    if (seedInput) seedInput.addEventListener("change", () => { state.seed = Number.parseInt(seedInput.value, 10) || CENTURY_START_YEAR; });
    const runBtn = contentEl.querySelector("[data-century-run]");
    if (runBtn) runBtn.addEventListener("click", () => {
      if (seedInput) state.seed = Number.parseInt(seedInput.value, 10) || CENTURY_START_YEAR;
      runSelectedReplay();
      state.scrubYear = state.primaryRun.meta.startYear;
      render();
    });

    contentEl.querySelectorAll("[data-century-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sc = scenarios.find((item) => item.id === btn.dataset.centuryPreset);
        if (!sc) return;
        state.strategyId = sc.strategyId;
        state.compareStrategyId = sc.compareStrategyId ?? "balanced_steward";
        state.baseScenarioId = sc.baseScenarioId;
        state.seed = sc.seed;
        runSelectedReplay();
        state.scrubYear = sc.defaultScrubYear ?? sc.startYear ?? CENTURY_START_YEAR;
        render();
      });
    });

    contentEl.querySelectorAll("[data-century-metric]").forEach((btn) => {
      btn.addEventListener("click", () => { state.metric = btn.dataset.centuryMetric; render(); });
    });

    const slider = contentEl.querySelector("[data-century-slider]");
    if (slider) {
      slider.addEventListener("input", () => {
        stopReplayTimer();
        state.scrubYear = Number.parseInt(slider.value, 10) || CENTURY_START_YEAR;
        render();
      });
    }

    contentEl.querySelector("[data-century-play]")?.addEventListener("click", togglePlay);
    contentEl.querySelector("[data-century-speed]")?.addEventListener("click", () => {
      state.speed = state.speed >= 4 ? 1 : 4;
      if (state.playing) { stopReplayTimer(); togglePlay(); }
      else render();
    });
    contentEl.querySelector("[data-century-tp-prev]")?.addEventListener("click", () => jumpTurningPoint(-1));
    contentEl.querySelector("[data-century-tp-next]")?.addEventListener("click", () => jumpTurningPoint(1));

    contentEl.querySelectorAll("[data-century-jump-year]").forEach((el) => {
      el.addEventListener("click", () => {
        stopReplayTimer();
        state.scrubYear = Number.parseInt(el.dataset.centuryJumpYear, 10) || CENTURY_START_YEAR;
        render();
      });
    });

    contentEl.querySelector("[data-century-play-live]")?.addEventListener("click", (e) => {
      const scenarioId = e.currentTarget.dataset.centuryPlayLive;
      close();
      if (scenarioId && onPlayScenario) {
        onPlayScenario(scenarioId);
      } else if (onPlayCustom) {
        onPlayCustom({
          baseScenarioId: state.baseScenarioId,
          seed: state.seed,
          strategyId: state.strategyId
        });
      }
    });

    const cSeeds = contentEl.querySelector("[data-cohort-seeds]");
    if (cSeeds) cSeeds.addEventListener("change", () => { state.cohortSeeds = Number.parseInt(cSeeds.value, 10) || 20; });
    const cBase = contentEl.querySelector("[data-cohort-base-seed]");
    if (cBase) cBase.addEventListener("change", () => { state.cohortBaseSeed = Number.parseInt(cBase.value, 10) || 126000; });
    contentEl.querySelector("[data-cohort-run]")?.addEventListener("click", startCohortRun);

    contentEl.querySelectorAll("[data-century-example-strategy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        stopReplayTimer();
        state.tab = "replay";
        state.strategyId = btn.dataset.centuryExampleStrategy;
        state.compareStrategyId = state.strategyId === "balanced_steward" ? "iron_rush" : "balanced_steward";
        state.baseScenarioId = btn.dataset.centuryExampleValley;
        state.seed = Number.parseInt(btn.dataset.centuryExampleSeed, 10) || 126000;
        runSelectedReplay();
        state.scrubYear = Number.parseInt(btn.dataset.centuryExampleYear, 10) || CENTURY_START_YEAR;
        render();
      });
    });

    contentEl.querySelectorAll("[data-century-play-scenario]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.centuryPlayScenario;
        close();
        onPlayScenario?.(id);
      });
    });

    contentEl.querySelectorAll("[data-century-inspect-scenario]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sc = scenarios.find((item) => item.id === btn.dataset.centuryInspectScenario);
        if (!sc) return;
        state.tab = "replay";
        state.strategyId = sc.strategyId;
        state.compareStrategyId = sc.compareStrategyId ?? "balanced_steward";
        state.baseScenarioId = sc.baseScenarioId;
        state.seed = sc.seed;
        runSelectedReplay();
        state.scrubYear = sc.defaultScrubYear ?? CENTURY_START_YEAR;
        render();
      });
    });
  }

  function open(opts = {}) {
    if (!overlayEl) return;
    if (opts.scenarioId) {
      const sc = scenarios.find((item) => item.id === opts.scenarioId);
      if (sc) {
        state.strategyId = sc.strategyId;
        state.compareStrategyId = sc.compareStrategyId ?? "balanced_steward";
        state.baseScenarioId = sc.baseScenarioId;
        state.seed = sc.seed;
        state.scrubYear = sc.defaultScrubYear ?? CENTURY_START_YEAR;
        runSelectedReplay();
      }
    } else if (!state.primaryRun) {
      runSelectedReplay();
    }
    if (opts.tab) state.tab = opts.tab;
    state.open = true;
    overlayEl.classList.remove("is-hidden");
    render();
  }

  function close() {
    if (!overlayEl || !state.open) return;
    stopReplayTimer();
    stopCohortJob();
    state.open = false;
    overlayEl.classList.add("is-hidden");
    onClose?.();
  }

  closeBtnEl?.addEventListener("click", close);
  overlayEl?.addEventListener("click", (event) => {
    if (event.target === overlayEl) close();
  });

  return {
    open,
    close,
    isOpen: () => state.open
  };
}
