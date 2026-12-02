const assert = require("node:assert/strict");
const test = require("node:test");
const { grades, classify, idsInRange, gradeSpan, matches } = require("../diamond-fancy-color.js");

const ids = grades.map(grade => grade.id);
const samples = [...grades.map(grade => grade.label + " GREENISH YELLOW"), "FLY"]
  .map(raw => classify(raw, "NJ"));
const search = (selection, filters = {}) =>
  samples.filter(sample => matches(sample, { gradeIds: new Set(selection), ...filters }))
    .map(sample => sample.rank);

test("all 45 inclusive grade ranges and open or reversed endpoints", () => {
  let checked = 0;
  for (let i = 0; i < grades.length; i++) {
    for (let j = i; j < grades.length; j++) {
      assert.deepEqual(search(idsInRange(ids[i], ids[j])), grades.slice(i, j + 1).map(grade => grade.rank));
      checked++;
    }
  }
  assert.equal(checked, 45);
  assert.deepEqual(search(idsInRange("", "")), [1, 2, 3, 4, 5, 6, 7, 8, 9, null]);
  assert.deepEqual(search(idsInRange("", "light")), [1, 2, 3]);
  assert.deepEqual(search(idsInRange("fancy-intense", "")), [6, 7, 8, 9]);
  assert.deepEqual(search(idsInRange("fancy-deep", "fancy-dark")), [8, 9]);
});

test("individual grade membership and range conversion support explicit non-contiguous choices", () => {
  const chosen = ["fancy", "fancy-intense", "fancy-deep"];
  assert.deepEqual(search(chosen), [5, 6, 9]);
  assert.deepEqual(gradeSpan(new Set(chosen)), { from: "fancy", to: "fancy-deep", continuous: false });
  const continuous = idsInRange("fancy-dark", "fancy-deep");
  assert.deepEqual(gradeSpan(new Set(continuous)), { from: "fancy-dark", to: "fancy-deep", continuous: true });
  assert.deepEqual(gradeSpan(new Set()), { from: "", to: "", continuous: true });
  assert.equal(search(ids).length, 9);
  assert.equal(search([]).length, 10);
});

test("hue and treatment are independent and narrower than substring filtering", () => {
  const data = [
    "FANCY GREENISH YELLOW", "FANCY GREEN TREATED", "FANCY BLUE-GREEN",
    "FANCY DEEP GREEN", "V.L.GREEN",
  ].map(raw => classify(raw, "NJ"));
  const query = { gradeIds: new Set(["fancy"]), hue: "GREEN" };
  const matched = options => data.filter(row => matches(row, { ...query, ...options })).map(row => row.raw);
  assert.deepEqual(matched({}), ["FANCY GREEN TREATED"]);
  assert.deepEqual(matched({ includeModifiers: true }), [
    "FANCY GREENISH YELLOW", "FANCY GREEN TREATED", "FANCY BLUE-GREEN",
  ]);
  assert.deepEqual(matched({ includeModifiers: true, treatedOnly: true }), ["FANCY GREEN TREATED"]);
  assert.ok(matched({ gradeIds: new Set() }).includes("V.L.GREEN"));
});
