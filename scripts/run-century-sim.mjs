import fs from "node:fs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { performance } from "node:perf_hooks";
import {
  buildCenturyCohortTasks,
  finalizeCenturyCohort,
  simulateCenturyVillage
} from "../src/century-sim.js";

if (!isMainThread) {
  const results = workerData.tasks.map((task) => simulateCenturyVillage(task));
  parentPort.postMessage(results);
} else {
  const args = process.argv.slice(2);
  let seedsPerStrategy = 60;
  let outPath = "/tmp/etxeak-century-300.json";
  let workersCount = 1;

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--workers" && args[i + 1]) {
      workersCount = Math.max(1, Math.min(8, Number.parseInt(args[i + 1], 10) || 1));
      i += 1;
    } else if (/^\d+$/.test(args[i])) {
      seedsPerStrategy = Math.max(1, Number.parseInt(args[i], 10) || 60);
    } else if (args[i]) {
      outPath = args[i];
    }
  }

  const tasks = buildCenturyCohortTasks({
    seedsPerStrategy,
    baseSeed: 126000,
    years: 100
  });

  const t0 = performance.now();
  let runs;
  if (workersCount <= 1 || tasks.length < 10) {
    runs = tasks.map((task) => simulateCenturyVillage(task));
  } else {
    const chunks = Array.from({ length: workersCount }, () => []);
    tasks.forEach((task, idx) => chunks[idx % workersCount].push({ idx, task }));
    const partials = await Promise.all(
      chunks.filter((c) => c.length > 0).map(
        (chunk) =>
          new Promise((resolve, reject) => {
            const w = new Worker(new URL(import.meta.url), {
              workerData: { tasks: chunk.map((item) => item.task) }
            });
            w.once("message", (res) => {
              resolve(chunk.map((item, i) => ({ idx: item.idx, run: res[i] })));
            });
            w.once("error", reject);
            w.once("exit", (code) => {
              if (code !== 0) reject(new Error(`Worker exited with code ${code}`));
            });
          })
      )
    );
    runs = partials
      .flat()
      .sort((a, b) => a.idx - b.idx)
      .map((item) => item.run);
  }
  const elapsedMs = performance.now() - t0;

  const report = finalizeCenturyCohort(runs, { elapsedMs, years: 100, baseSeed: 126000 });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

  console.log(`=== Etxeak 100-Year Cohort (${report.meta.totalVillages} villages · ${report.meta.totalSeasons} seasons · ${workersCount} worker(s)) ===`);
  console.log(`Elapsed: ${report.meta.elapsedMs} ms (${(report.meta.elapsedMs / report.meta.totalVillages).toFixed(1)} ms/village)\n`);

  console.log("--- Strategy Comparison (Year 25 vs Year 100) ---");
  console.table(
    report.strategies.map((s) => ({
      strategy: s.strategyId,
      surv: `${s.survivalRatePct}%`,
      backfire: s.backfiredCount,
      pop25: s.avgPop25,
      pop100: s.avgPop100,
      hh25: s.avgActiveHH25,
      hh100: s.avgActiveHH100,
      iron25: s.avgIronTools25,
      iron100: s.avgIronTools100,
      idleIron: `${s.avgIdleIronPct}%`,
      disapp: s.avgDisappearances,
      stalls: s.avgStalls,
      famine: s.avgShortageSeasons
    }))
  );

  console.log("\n--- Why Households Disappeared / Stalled ---");
  console.table(
    report.householdDisappearanceCauses.map((c) => ({
      cause: c.code,
      count: c.count,
      share: `${c.sharePct}%`,
      example: c.example ? `${c.example.strategyId} / ${c.example.baseScenarioId} / seed=${c.example.seed} (y${c.example.year})` : "-"
    }))
  );

  console.log("\n--- Why Iron Mines Stayed Idle ---");
  console.table(
    report.idleIronMineCauses.map((c) => ({
      cause: c.code,
      count: c.count,
      share: `${c.sharePct}%`,
      example: c.example ? `${c.example.strategyId} / ${c.example.baseScenarioId} / seed=${c.example.seed} (y${c.example.year})` : "-"
    }))
  );

  console.log("\n--- Top Short-Term Winner -> Late Backfire Pairs (vs Balanced Steward) ---");
  console.table(
    report.backfirePairs.slice(0, 10).map((p) => ({
      strategy: p.strategyId,
      valley: p.baseScenarioId,
      seed: p.seed,
      earlyIron: `${p.earlyIronDelta >= 0 ? "+" : ""}${p.earlyIronDelta}`,
      earlyPop: `${p.earlyPopDelta >= 0 ? "+" : ""}${p.earlyPopDelta}`,
      earlyHH: `${p.earlyHHDelta >= 0 ? "+" : ""}${p.earlyHHDelta}`,
      latePop: `${p.candidatePop100} vs ${p.baselinePop100}`,
      lateHH: `${p.lateHHDelta >= 0 ? "+" : ""}${p.lateHHDelta}`,
      disapp: `${p.candidateDisappearances} vs ${p.baselineDisappearances}`,
      score: p.score
    }))
  );
}
