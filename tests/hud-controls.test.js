import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();
const indexHtml = fs.readFileSync(path.join(repoRoot, "index.html"), "utf8");
const stylesCss = fs.readFileSync(path.join(repoRoot, "styles.css"), "utf8");

test("Next season button is placed as an arrow inside #time-block and removed from #action-dock", () => {
  const timeBlockMatch = indexHtml.match(/<div id="time-block"[\s\S]*?<section id="resource-bar"/);
  assert.ok(timeBlockMatch, "Expected #time-block section in index.html");
  const timeBlockHtml = timeBlockMatch[0];

  assert.match(timeBlockHtml, /id="date-chip"/);
  assert.match(timeBlockHtml, /id="next-season-button"/);
  assert.match(timeBlockHtml, /aria-label="Next season"/);
  assert.match(timeBlockHtml, /title="Next season"/);
  assert.match(timeBlockHtml, /data-tooltip="Next season"/);
  assert.match(timeBlockHtml, /id="timer-toggle"/);
  assert.match(timeBlockHtml, /id="timer-seconds"/);

  const dockMatch = indexHtml.match(/<nav id="action-dock"[\s\S]*?<\/nav>/);
  assert.ok(dockMatch, "Expected #action-dock nav in index.html");
  assert.doesNotMatch(dockMatch[0], /id="next-season-button"/);
});

test("Next season arrow exposes hover/focus tooltip and comfortable touch target without dock gap", () => {
  assert.match(stylesCss, /\.next-season-arrow:hover::after,\s*\.next-season-arrow:focus-visible::after/);
  assert.match(stylesCss, /\.next-season-arrow::before/);
  assert.match(stylesCss, /\.action-dock\s*\{[\s\S]*?width:\s*fit-content;/);
  assert.doesNotMatch(stylesCss, /\.action-dock\s+#next-season-button/);
});
