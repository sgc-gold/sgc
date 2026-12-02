const assert = require("node:assert/strict");
const test = require("node:test");
const { classify, grades, indexRows } = require("../diamond-fancy-color.js");

test("leading grade names are disjoint and follow the approved search order", () => {
  const labels = [
    "FAINT", "VERY LIGHT", "LIGHT", "FANCY LIGHT", "FANCY", "FANCY INTENSE",
    "FANCY VIVID", "FANCY DARK", "FANCY DEEP",
  ];
  assert.deepEqual(grades.map(grade => grade.label), labels);
  labels.forEach((label, index) => assert.equal(classify(label + " YELLOW", "NJ").rank, index + 1));
  assert.equal(classify("　ｆａｎｃｙーlight　pink ", "NJ").rank, null);
  const normalized = classify("　ｆａｎｃｙ－  light　pink ", "NJ");
  assert.equal(normalized.rank, 4);
  assert.equal(normalized.raw, "　ｆａｎｃｙ－  light　pink ");
  for (const raw of ["FANCY LT PINK", "FANCYING PINK", "UNFANCY PINK", "PINK FANCY", "FANTASY"]) {
    assert.equal(classify(raw, "NJ").rank, null, raw);
  }
});

test("hue grammar retains the dominant color, ordered modifiers and compound components", () => {
  const items = [
    ["FANCY GREENISH YELLOW", "YELLOW", ["GREEN"], ["GREEN", "YELLOW"]],
    ["FANCY ORANGY PINK", "PINK", ["ORANGE"], ["ORANGE", "PINK"]],
    ["FANCY BROWNISH ORANGY PINK", "PINK", ["BROWN", "ORANGE"], ["BROWN", "ORANGE", "PINK"]],
    ["FANCY DEEP GREEN BLUE TREATED", "BLUE", ["GREEN"], ["GREEN", "BLUE"]],
    ["FANCY BLUE-GREEN", null, [], ["BLUE", "GREEN"]],
    ["FANCY DARK GRAY-YELLOWISH GREEN", "GREEN", ["GRAY", "YELLOW"], ["GRAY", "YELLOW", "GREEN"]],
    ["FANCY GREY VIOLET", "VIOLET", ["GRAY"], ["GRAY", "VIOLET"]],
  ];
  for (const [raw, primary, modifiers, knownHues] of items) {
    const result = classify(raw, "NJ");
    assert.equal(result.primary, primary, raw);
    assert.deepEqual(result.modifiers, modifiers, raw);
    assert.deepEqual(result.knownHues, knownHues, raw);
  }
});

test("unconfirmed grades, partial hue, notes, and source boundary labels are retained", () => {
  for (const raw of ["", null, undefined, "FLY", "V.L.YELLOW", "F.LT.GR GREEN YELLOW", "PINKISH BROWN"]) {
    assert.equal(classify(raw, "NJ").rank, null, String(raw));
  }
  assert.equal(classify("V.L.YELLOW", "NJ").primary, "YELLOW");
  for (const raw of ["UNDER N(VERY LIGHT YELLOW)", "UNDER S (LIGHT BROWN)"]) {
    assert.equal(classify(raw, "NJ").gradeStatus, "alpha-boundary");
    assert.equal(classify(raw, "NJ").rank, null);
  }
  assert.equal(classify("FANCY INTENSE YEIIOW", "NJ").rank, 6);
  assert.equal(classify("FANCY INTENSE YEIIOW", "NJ").primary, null);
  assert.deepEqual(classify("FANCY VIVID YELLOW*", "MONOBANK").notes, ["*"]);
  assert.deepEqual(classify("FANCY GRAY GREEN (CHAMELEON)", "NJ").notes, ["(CHAMELEON)"]);
});

test("TREATED is an explicit color annotation and can be combined with every grade", () => {
  const explicit = classify("FANCY DEEP YELLOW (TREATED)", "NJ");
  assert.equal(explicit.rank, 9);
  assert.equal(explicit.primary, "YELLOW");
  assert.equal(explicit.treatmentStatus, "explicit");
  for (const annotation of ["", " UNTREATED", " NOT TREATED", " NON-TREATED", " UNDETERMINED", " LI"]) {
    const result = classify("FANCY YELLOW" + annotation, "NJ");
    assert.equal(result.rank, 5);
    assert.equal(result.primary, "YELLOW");
    assert.equal(result.treatmentStatus, "unspecified");
  }
});

test("documented market rules take precedence without altering source rows", () => {
  const definitions = new Map([
    ["MONOBANK", new Map([["AA PINK", { text: "LIGHT PINK" }], ["FANCY PINK", { gradeId: null }]])],
  ]);
  assert.equal(classify("AA PINK", "MONOBANK", definitions).rank, 3);
  assert.equal(classify("AA PINK", "NJ", definitions).rank, null);
  assert.equal(classify("FANCY PINK", "MONOBANK", definitions).rank, null);
  assert.equal(classify("FANCYPINK", "NJ").rank, 5);
  assert.equal(classify("FANCYPINK", "MONOBANK").rank, null);
  const rows = Object.freeze([
    Object.freeze({ colorType: "ALPHA", color: "UNDER N(VERY LIGHT YELLOW)" }),
    Object.freeze({ colorType: "FANCY", color: "FANCYPINK" }),
    Object.freeze({ colorType: "FANCY", color: "FANCYPINK", vendor: "MONOBANK" }),
    Object.freeze({ colorType: "FANCY", color: "FANCYPINK" }),
  ]);
  const index = indexRows(rows, row => row.vendor || "NJ");
  assert.equal(index.has(0), false);
  assert.equal(index.get(1).rank, 5);
  assert.equal(index.get(2).rank, null);
  assert.equal(index.get(3), index.get(1));
  assert.equal(rows[1].color, "FANCYPINK");
});
