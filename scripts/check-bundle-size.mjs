// FO-058: fails when the JavaScript a first visit downloads is over budget.
// Target (project plan, section 13): initial JavaScript under 250 KB gzip.
//
//   npm run build -w @fieldops/web
//   npm run check:bundle
//
// "Initial" is what index.html loads: its module scripts and their modulepreload links.
// Chunks loaded later with dynamic import() (code-split routes) do not count.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const dist = "apps/web/dist";
const budgetKb = 250;

const html = readFileSync(join(dist, "index.html"), "utf8");
const files = [
  ...html.matchAll(/<script\b[^>]*\ssrc="\/([^"]+\.js)"/g),
  ...html.matchAll(/<link\b[^>]*\shref="\/([^"]+\.js)"/g),
].map((match) => match[1]);

if (files.length === 0) {
  console.error(`No module scripts found in ${dist}/index.html. Was the web app built?`);
  process.exit(1);
}

const kb = (bytes) => Math.round((bytes / 1024) * 10) / 10;
const rows = files.map((file) => {
  const content = readFileSync(join(dist, file));
  return { file, "raw KB": kb(content.length), "gzip KB": kb(gzipSync(content).length) };
});
const totalGzip = Math.round(rows.reduce((sum, row) => sum + row["gzip KB"], 0) * 10) / 10;

console.table(rows);
console.log(`Initial JavaScript: ${totalGzip} KB gzip (budget ${budgetKb} KB)`);
if (totalGzip > budgetKb) {
  console.error(`Over budget by ${Math.round((totalGzip - budgetKb) * 10) / 10} KB.`);
  process.exit(1);
}
