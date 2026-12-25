import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";

import { STARTING_SCENARIOS } from "../src/scenarios.js";
import { advanceSeason, advanceYear, createGame } from "../src/simulation.js";
import { parseAndValidateSave, serializeSave } from "../src/save.js";
import { AUTOSAVE_STORAGE_KEY } from "../src/autosave.js";

const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const CHROME = process.env.CHROME_BIN ||
  path.join(os.homedir(), ".cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell");

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Number(sorted[idx].toFixed(2));
}

function summarize(values) {
  if (!values.length) return { count: 0, medianMs: 0, p95Ms: 0, maxMs: 0 };
  return {
    count: values.length,
    medianMs: percentile(values, 50),
    p95Ms: percentile(values, 95),
    maxMs: Number(Math.max(...values).toFixed(2))
  };
}

function buildEarlyFixture() {
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: true });
  for (let i = 0; i < 8; i += 1) advanceSeason(state);
  return state;
}

function buildLargeFixture() {
  const fixturePath = path.join(REPO_ROOT, "docs/mockups/ux-audio-review/fixtures/late-game-1365.json");
  if (fs.existsSync(fixturePath)) {
    const raw = fs.readFileSync(fixturePath, "utf8");
    const parsed = parseAndValidateSave(raw);
    if (parsed.ok) {
      // Ensure all neighbors are present & active for realistic large-save profiling
      if (Array.isArray(parsed.state.neighbors) && parsed.state.neighbors.length > 0) {
        return parsed.state;
      }
    }
  }
  const state = createGame(STARTING_SCENARIOS[0], { includeNeighbors: true });
  for (let i = 0; i < 160; i += 1) advanceSeason(state);
  return state;
}

function runNodeBench(label, baseState) {
  const seasonPlayerMs = [];
  const seasonTotalMs = [];
  const seasonNeighborMs = [];
  const yearMs = [];
  const serializeMs = [];
  const parseMs = [];

  const s1 = structuredClone(baseState);
  for (let i = 0; i < 20; i += 1) {
    const t0 = performance.now();
    advanceSeason(s1, { advanceNeighbors: false });
    const t1 = performance.now();
    seasonPlayerMs.push(t1 - t0);
  }

  const s2 = structuredClone(baseState);
  for (let i = 0; i < 20; i += 1) {
    const t0 = performance.now();
    advanceSeason(s2, { advanceNeighbors: true });
    const t1 = performance.now();
    seasonTotalMs.push(t1 - t0);
    seasonNeighborMs.push(Math.max(0, t1 - t0 - seasonPlayerMs[i]));
  }

  const s3 = structuredClone(baseState);
  for (let i = 0; i < 5; i += 1) {
    const t0 = performance.now();
    advanceYear(s3);
    yearMs.push(performance.now() - t0);
  }

  let sampleSerialized = "";
  for (let i = 0; i < 10; i += 1) {
    const t0 = performance.now();
    sampleSerialized = serializeSave(s2, { exportedAt: "2026-12-25T14:00:00.000Z" });
    serializeMs.push(performance.now() - t0);
  }
  const prettyBytes = Buffer.byteLength(sampleSerialized, "utf8");
  const compactSerialized = JSON.stringify(JSON.parse(sampleSerialized));
  const compactBytes = Buffer.byteLength(compactSerialized, "utf8");

  for (let i = 0; i < 10; i += 1) {
    const t0 = performance.now();
    const res = parseAndValidateSave(sampleSerialized);
    if (!res.ok) throw new Error(`parseAndValidateSave failed: ${res.message}`);
    parseMs.push(performance.now() - t0);
  }

  const memAfter10 = process.memoryUsage().heapUsed;
  const sMem = structuredClone(baseState);
  for (let i = 0; i < 40; i += 1) advanceSeason(sMem);
  const memAfter40 = process.memoryUsage().heapUsed;

  const paritySnapshot = JSON.stringify({
    date: sMem.date,
    rngState: sMem.rngState,
    stores: sMem.stores,
    peopleCount: sMem.people.length,
    livingPeople: sMem.people.filter((p) => p.alive).length,
    residences: sMem.residences.length,
    assets: sMem.assets.length,
    projects: sMem.projects.length,
    roads: sMem.roads.length,
    chronicleCount: sMem.chronicle?.events?.length ?? 0,
    neighborRng: (sMem.neighbors ?? []).map((n) => [n.scenarioId, n.aiRngState, n.stores, n.people.length]),
    historyCount: sMem.history.length
  });

  return {
    label,
    date: `${baseState.date.year}-s${baseState.date.seasonIndex}`,
    entities: {
      residences: baseState.residences.length,
      people: baseState.people.length,
      assets: baseState.assets.length,
      roads: baseState.roads?.length ?? 0,
      neighbors: baseState.neighbors?.length ?? 0,
      chronicle: baseState.chronicle?.events?.length ?? 0
    },
    saveSizeKB: {
      pretty: Number((prettyBytes / 1024).toFixed(1)),
      compact: Number((compactBytes / 1024).toFixed(1))
    },
    advanceSeasonPlayerOnly: summarize(seasonPlayerMs),
    advanceSeasonWithNeighbors: summarize(seasonTotalMs),
    advanceSeasonNeighborsEst: summarize(seasonNeighborMs),
    advanceYear: summarize(yearMs),
    serializeSavePretty: summarize(serializeMs),
    parseAndValidateSave: summarize(parseMs),
    heapMB: {
      afterBaseline: Number((memAfter10 / 1048576).toFixed(2)),
      after40Seasons: Number((memAfter40 / 1048576).toFixed(2))
    },
    paritySnapshot
  };
}

function startStaticServer() {
  const mime = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".mjs": "text/javascript",
    ".css": "text/css",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
    ".wav": "audio/wav"
  };
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      const filePath = path.join(REPO_ROOT, urlPath === "/" ? "index.html" : urlPath);
      if (!fs.existsSync(filePath)) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function runBrowserBench(label, { width, height, mobile, cpuThrottle }, saveJson) {
  if (!fs.existsSync(CHROME)) {
    return { label, skipped: true, reason: `Missing CHROME binary at ${CHROME}` };
  }
  const server = await startStaticServer();
  const port = server.address().port;
  const chrome = spawn(
    CHROME,
    ["--headless", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=0", "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] }
  );
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("timeout waiting for DevTools")), 10000);
    chrome.stderr.on("data", (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
  });

  const targets = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json/list`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 1;
  const pending = new Map();
  const errors = [];
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.text);
    else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      errors.push(msg.params.args.map((a) => a.value || a.description).join(" "));
    }
  });
  const call = (method, params = {}) =>
    new Promise((r) => { const cid = id++; pending.set(cid, r); ws.send(JSON.stringify({ id: cid, method, params })); });

  await call("Runtime.enable");
  await call("Page.enable");
  await call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  if (cpuThrottle > 1) {
    await call("Emulation.setCPUThrottlingRate", { rate: cpuThrottle });
  }

  // Seed localStorage with the save before app script executes so cold load hits real autosave resume
  const evalJs = async (expression) =>
    (await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;

  const coldStart0 = performance.now();
  await call("Page.navigate", { url: `http://127.0.0.1:${port}/` });
  await evalJs(`localStorage.setItem(${JSON.stringify(AUTOSAVE_STORAGE_KEY)}, ${JSON.stringify(saveJson)})`);
  await call("Page.reload");

  for (let i = 0; i < 80; i += 1) {
    const ready = await evalJs(`Boolean(document.querySelector("#next-year-button") && !document.querySelector("#hud-header-bar")?.classList.contains("is-hidden"))`);
    if (ready) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  const coldLoadResumeMs = Number((performance.now() - coldStart0).toFixed(2));

  // Instrument long tasks + run interactive measurements inside the browser
  const metrics = await evalJs(`(async () => {
    const longTasks = [];
    let po = null;
    try {
      po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) longTasks.push(entry.duration);
      });
      po.observe({ type: "longtask", buffered: false });
    } catch {}

    const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const saveKey = ${JSON.stringify(AUTOSAVE_STORAGE_KEY)};
    const autosaveBytes = (localStorage.getItem(saveKey) || "").length;

    // Pause timer if running
    const toggle = document.querySelector("#timer-toggle");
    if (toggle && toggle.textContent.trim() === "Pause") toggle.click();
    await raf();

    const seasonTimes = [];
    for (let i = 0; i < 6; i += 1) {
      const btn = document.querySelector("#next-season-button");
      const t0 = performance.now();
      btn.click();
      await raf();
      seasonTimes.push(performance.now() - t0);
      await sleep(230); // wait past 180ms cooldown
    }

    const yearTimes = [];
    for (let i = 0; i < 3; i += 1) {
      const btn = document.querySelector("#next-year-button");
      const t0 = performance.now();
      btn.click();
      await raf();
      yearTimes.push(performance.now() - t0);
      await sleep(230);
    }

    const panelTimes = [];
    for (let i = 0; i < 4; i += 1) {
      const t0 = performance.now();
      document.querySelector("#family-button")?.click();
      await raf();
      panelTimes.push(performance.now() - t0);
      document.querySelector("#close-panel")?.click();
      await raf();
    }

    // Pan/zoom via keyboard / zoom button if present
    const zoomTimes = [];
    const zoomIn = document.querySelector(".leaflet-control-zoom-in");
    if (zoomIn) {
      for (let i = 0; i < 4; i += 1) {
        const t0 = performance.now();
        (i % 2 === 0 ? zoomIn : document.querySelector(".leaflet-control-zoom-out"))?.click();
        await raf();
        zoomTimes.push(performance.now() - t0);
      }
    }

    const heapMB = performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(2)) : null;
    const savedBytesAfter = (localStorage.getItem(saveKey) || "").length;
    const markerCount = document.querySelectorAll(".leaflet-marker-icon").length;
    po?.disconnect?.();

    return {
      autosaveKBStart: Number((autosaveBytes / 1024).toFixed(1)),
      autosaveKBAfter: Number((savedBytesAfter / 1024).toFixed(1)),
      markerCount,
      seasonTimes,
      yearTimes,
      panelTimes,
      zoomTimes,
      longTaskCount: longTasks.length,
      maxLongTaskMs: longTasks.length ? Number(Math.max(...longTasks).toFixed(2)) : 0,
      heapMB
    };
  })()`);

  ws.close();
  chrome.kill();
  server.close();

  return {
    label,
    viewport: `${width}x${height}`,
    cpuThrottle,
    mobile,
    coldLoadResumeMs,
    autosaveKBStart: metrics.autosaveKBStart,
    autosaveKBAfter: metrics.autosaveKBAfter,
    markerCount: metrics.markerCount,
    seasonAdvance: summarize(metrics.seasonTimes),
    yearAdvance: summarize(metrics.yearTimes),
    panelOpen: summarize(metrics.panelTimes),
    mapZoom: summarize(metrics.zoomTimes),
    longTaskCount: metrics.longTaskCount,
    maxLongTaskMs: metrics.maxLongTaskMs,
    heapMB: metrics.heapMB,
    errors
  };
}

const outPath = process.argv[2] || "/tmp/etxeak-perf-result.json";
const early = buildEarlyFixture();
const large = buildLargeFixture();

const nodeEarly = runNodeBench("early-1102", early);
const nodeLarge = runNodeBench("large-late", large);

const largeSaveJson = serializeSave(large, { exportedAt: "2026-12-25T14:00:00.000Z" });
const browserDesktop = await runBrowserBench(
  "Headless Chromium (desktop 1280x800, 1x CPU)",
  { width: 1280, height: 800, mobile: false, cpuThrottle: 1 },
  largeSaveJson
);
const browserPhone = await runBrowserBench(
  "Headless Chromium mobile emulation (390x844, 4x CPU throttle)",
  { width: 390, height: 844, mobile: true, cpuThrottle: 4 },
  largeSaveJson
);

const report = {
  measuredAt: new Date().toISOString(),
  node: { early: nodeEarly, large: nodeLarge },
  browserLarge: { desktop: browserDesktop, phone: browserPhone }
};
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
