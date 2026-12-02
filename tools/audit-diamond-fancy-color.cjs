const fs = require("node:fs");
const path = require("node:path");
const { getVendor } = require("../diamond-fluorescence.js");
const { classify } = require("../diamond-fancy-color.js");

const dataDir = process.argv[2] ?? path.join(__dirname, "..", "data");
const files = fs.readdirSync(dataDir).filter(name => /^diamonds_\d{4}\.json$/.test(name)).sort();
if (!files.length) throw new Error("No diamonds_YYYY.json files found");

const counts = new Map();
for (const file of files) {
  const year = Number(file.match(/\d{4}/)[0]);
  const rows = JSON.parse(fs.readFileSync(path.join(dataDir, file), "utf8"));
  for (const row of rows) {
    if (row.colorType !== "FANCY") continue;
    const vendor = getVendor(row);
    const rawType = row.color === undefined ? "missing" : row.color === null ? "null" : typeof row.color;
    const key = JSON.stringify([year, vendor, rawType, row.color]);
    let entry = counts.get(key);
    if (!entry) {
      entry = { year, vendor, rawType, ...classify(row.color, vendor), count: 0 };
      counts.set(key, entry);
    }
    entry.count++;
  }
}

const values = [...counts.values()].sort((a, b) =>
  a.year - b.year || a.vendor.localeCompare(b.vendor) ||
  (a.rank ?? 10) - (b.rank ?? 10) || a.normalized.localeCompare(b.normalized)
);
const total = values.reduce((sum, entry) => sum + entry.count, 0);
const gradeCounts = {};
for (const { gradeStatus, gradeId, count } of values) {
  const key = gradeId ?? gradeStatus;
  gradeCounts[key] = (gradeCounts[key] ?? 0) + count;
}
process.stdout.write(JSON.stringify({ files, total, gradeCounts, values }, null, 2) + "\n");
