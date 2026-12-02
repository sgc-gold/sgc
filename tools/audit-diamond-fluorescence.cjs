const fs = require("node:fs");
const path = require("node:path");
const { classify, getVendor } = require("../diamond-fluorescence.js");

const dataDir = process.argv[2] ?? path.join(__dirname, "..", "data");
const files = fs.readdirSync(dataDir).filter(name => /^diamonds_\d{4}\.json$/.test(name)).sort();
if (!files.length) throw new Error("No diamonds_YYYY.json files found");

const counts = new Map();
for (const file of files) {
  const year = Number(file.match(/\d{4}/)[0]);
  const rows = JSON.parse(fs.readFileSync(path.join(dataDir, file), "utf8"));
  for (const row of rows) {
    const vendor = getVendor(row);
    const raw = row.fluorescence;
    const rawType = raw === undefined ? "missing" : raw === null ? "null" : typeof raw;
    const key = JSON.stringify([year, vendor, rawType, raw]);
    let entry = counts.get(key);
    if (!entry) {
      entry = { year, vendor, ...classify(raw, vendor), rawType, count: 0 };
      counts.set(key, entry);
    }
    entry.count++;
  }
}

const report = [...counts.values()].sort((a, b) =>
  a.year - b.year || a.vendor.localeCompare(b.vendor) ||
  a.normalized.localeCompare(b.normalized) || String(a.raw).localeCompare(String(b.raw))
);
const total = report.reduce((sum, entry) => sum + entry.count, 0);
process.stdout.write(JSON.stringify({ total, files, values: report }, null, 2) + "\n");
