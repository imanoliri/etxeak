import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const indexHtml = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8");
const stylesCss = fs.readFileSync(path.join(repoRoot, "styles.css"), "utf8");

test("Next year is the primary arrow inside #time-block and Next season remains accessible in #season-clock", () => {
  const timeBlockMatch = indexHtml.match(/<div id="time-block"[\s\S]*?<section id="resource-bar"/);
  assert.ok(timeBlockMatch, "Expected #time-block section in index.html");
  const timeBlockHtml = timeBlockMatch[0];

  assert.match(timeBlockHtml, /id="date-chip"/);
  assert.match(timeBlockHtml, /id="next-year-button"/);
  assert.match(timeBlockHtml, /aria-label="Next year"/);
  assert.match(timeBlockHtml, /title="Next year \(4 seasons\)"/);
  assert.match(timeBlockHtml, /data-tooltip="Next year"/);

  const seasonClockMatch = timeBlockHtml.match(/<div id="season-clock"[\s\S]*?<\/div>/);
  assert.ok(seasonClockMatch, "Expected #season-clock inside #time-block");
  assert.match(seasonClockMatch[0], /id="next-season-button"/);
  assert.match(seasonClockMatch[0], /aria-label="Next season"/);
  assert.match(seasonClockMatch[0], /id="timer-toggle"/);
  assert.match(seasonClockMatch[0], /id="timer-seconds"/);

  const dockMatch = indexHtml.match(/<nav id="action-dock"[\s\S]*?<\/nav>/);
  assert.ok(dockMatch, "Expected #action-dock nav in index.html");
  assert.doesNotMatch(dockMatch[0], /id="next-year-button"/);
  assert.doesNotMatch(dockMatch[0], /id="next-season-button"/);
});

test("Next year arrow exposes hover/focus tooltip and toast stays non-blocking without covering time controls", () => {
  assert.match(stylesCss, /\.next-season-arrow:hover::after,\s*\.next-season-arrow:focus-visible::after/);
  assert.match(stylesCss, /\.next-season-arrow::before/);
  assert.match(stylesCss, /\.action-dock\s*\{[\s\S]*?width:\s*fit-content;/);
  assert.match(stylesCss, /\.toast\s*\{[\s\S]*?pointer-events:\s*none;/);
  assert.doesNotMatch(stylesCss, /\.action-dock\s+#next-season-button/);
});
