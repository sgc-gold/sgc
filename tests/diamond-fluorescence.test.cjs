const assert = require("node:assert/strict");
const test = require("node:test");
const { steps, classify, getVendor, indexRanks, getRange } = require("../diamond-fluorescence.js");

const basic = [
  ["N"],
  ["F", "FB", "FBW", "FtB", "FtY", "FtYGn", "FYG"],
  ["M", "MB", "MBW", "MD", "MGn", "MO", "MW", "MY", "MYG", "MYGn", "MYW"],
  ["S", "SB", "SBW", "SO", "ST", "SW", "SWG", "SY", "SYG", "SYGn"],
  ["VS", "VSB", "VSBW", "VSY", "VSYGn"],
];
const ambiguous = ["WB", "WYG", "SL", "V", "B", "BL", "BLUE", "GY"];

test("34 specified mappings and 8 unresolved labels for both markets", () => {
  assert.equal(basic.flat().length + ambiguous.length, 42);
  for (const vendor of ["NJ", "MONOBANK"]) {
    basic.forEach((group, index) => {
      for (const label of group) {
        const result = classify(label, vendor);
        assert.equal(result.raw, label);
        assert.equal(result.rank, index + 1, `${vendor} ${label}`);
        assert.equal(result.status, "classified");
      }
    });
    for (const label of ambiguous) {
      const result = classify(label, vendor);
      assert.equal(result.rank, null, `${vendor} ${label}`);
      assert.equal(result.status, "unclassified");
    }
  }
});

test("full names, acronyms, width, case, spacing and hyphen variants", () => {
  const aliases = [
    ["NONE", "NON", "NO", "NIL", "ｎｏｎｅ", "INERT"],
    ["FAINT", "FAINT BLUE", "FNT", "FT", "FA", " weak Blue ", " ｆｔ－ｙ "],
    ["MEDIUM", "MEDIUM BLUE", "MEDIUM YELLOW", "MED", "MODERATE", "Medium — yellow"],
    ["STRONG", "STRONG BLUE", "STRONG YELLOW", "STG", "ｓｂ"],
    ["VERY STRONG", "VERY STRONG BLUE", "VERY STRONG YELLOW", "VST", "　ｖｅｒｙ－ Strong\tBLUE　"],
  ];
  aliases.forEach((group, index) => {
    for (const label of group) assert.equal(classify(label, "NJ").rank, index + 1, label);
  });
  assert.deepEqual(classify("　ｍｅｄｉｕｍ− Ｙｅｌｌｏｗ　", "NJ"), {
    raw: "　ｍｅｄｉｕｍ− Ｙｅｌｌｏｗ　", normalized: "MEDIUMYELLOW",
    rank: 3, color: "YELLOW", status: "classified",
  });
  assert.equal(classify("MB", "NJ").color, "BLUE");
  assert.equal(classify("MY", "NJ").color, "YELLOW");
  assert.equal(classify("MD", "NJ").color, null);
  assert.equal(classify("BLUE", "NJ").color, "BLUE");
});

test("unknown or blank values never inherit a rank from a recognized prefix or color", () => {
  for (const label of [
    "", "　", null, undefined, 0, "SOMETHING", "FANTASY", "MYZ", "VSBXYZ",
    "MEDIUM FOO", "VERY STRONG BLUE EXTRA", "YELLOWISH WHITE", "I", "H&C",
  ]) assert.equal(classify(label, "NJ").rank, null, String(label));
});

test("all 15 inclusive ranges, open ends, unrestricted and reversed bounds", () => {
  const unclassified = ["", null, undefined, "BLUE", "UNKNOWN"];
  const rows = [...basic.flat(), ...unclassified].map(fluorescence => Object.freeze({ fluorescence }));
  const ranks = indexRanks(rows);
  const search = (from, to) => {
    const range = getRange(from, to);
    return rows.filter((_, i) => !range || (ranks[i] >= range[0] && ranks[i] <= range[1]))
      .map(row => row.fluorescence);
  };
  let combinations = 0;
  for (let i = 0; i < steps.length; i++) {
    for (let j = i; j < steps.length; j++) {
      assert.deepEqual(search(steps[i], steps[j]), basic.slice(i, j + 1).flat());
      combinations++;
    }
  }
  assert.equal(combinations, 15);
  assert.deepEqual(search("", ""), [...basic.flat(), ...unclassified]);
  assert.deepEqual(search("", "F"), basic.slice(0, 2).flat());
  assert.deepEqual(search("SB", ""), basic.slice(3).flat());
  assert.deepEqual(search("SB", "F"), basic.slice(1, 4).flat());
});

test("market definitions can override a common alias, unclassify it, or add a local alias", () => {
  // Synthetic definitions exercise precedence without assigning real market codes.
  const definitions = new Map([
    ["NJ", new Map([["XX", { rank: 2, color: "BLUE" }]])],
    ["MONOBANK", new Map([
      ["XX", { rank: 4, color: "BLUE" }],
      ["MB", { rank: null, color: "BLUE" }],
    ])],
  ]);
  const rows = [
    { fluorescence: " ｘ－ｘ " },
    { vendor: "MONOBANK", fluorescence: " ｘ－ｘ " },
    { vendor: "MONOBANK", fluorescence: "MB" },
    { vendor: "NJ", fluorescence: "MB" },
    { vendor: "OTHER", fluorescence: "XX" },
    { vendor: "OTHER", fluorescence: "MB" },
  ];
  assert.equal(getVendor(rows[0]), "NJ");
  assert.deepEqual([...indexRanks(rows, definitions)], [2, 4, 0, 3, 0, 3]);
  assert.equal(classify("MB", "MONOBANK", definitions).status, "unclassified");
  assert.equal(classify("XX", "MONOBANK").rank, null);
});
