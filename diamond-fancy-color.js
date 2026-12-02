((root, factory) => {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DiamondFancyColor = factory();
})(globalThis, () => {
  const grades = Object.freeze([
    "FAINT", "VERY LIGHT", "LIGHT", "FANCY LIGHT", "FANCY",
    "FANCY INTENSE", "FANCY VIVID", "FANCY DARK", "FANCY DEEP",
  ].map((label, index) => Object.freeze({
    id: label.toLowerCase().replaceAll(" ", "-"), label, rank: index + 1,
  })));
  const gradeById = new Map(grades.map(grade => [grade.id, grade]));
  const gradeByLabel = new Map(grades.map(grade => [grade.label, grade]));
  const gradePattern = new RegExp(
    "^(" + [...gradeByLabel.keys()].sort((a, b) => b.length - a.length)
      .map(label => label.replaceAll(" ", "[ -]+")).join("|") + ")(?=$|[ -])"
  );
  const hues = Object.freeze([
    "YELLOW", "PINK", "BLUE", "GREEN", "BROWN", "ORANGE",
    "PURPLE", "VIOLET", "RED", "GRAY", "WHITE", "BLACK",
  ]);
  const hueSet = new Set(hues);
  const spelling = new Map([["GREY", "GRAY"]]);
  const modifierHues = new Map(Object.entries({
    YELLOWISH: "YELLOW", PINKISH: "PINK", BLUISH: "BLUE", GREENISH: "GREEN",
    BROWNISH: "BROWN", ORANGY: "ORANGE", ORANGISH: "ORANGE", PURPLISH: "PURPLE",
    VIOLETISH: "VIOLET", REDDISH: "RED", GRAYISH: "GRAY", GREYISH: "GRAY",
    WHITISH: "WHITE", BLACKISH: "BLACK",
  }));

  // Exact market rules must carry an explicit classification or canonical spelling.
  const marketDefinitions = new Map([
    ["NJ", new Map([
      ["FANCYPINK", { text: "FANCY PINK" }],
      ["FANCY ORENGY PINK", { gradeId: "fancy" }],
      ["FANCY YEIIOW GREEN", { gradeId: "fancy" }],
    ])],
  ]);
  const boundaryPattern = /^UNDER ([NS])(?=$|[ (])/;
  const gradeAbbreviation = /^(?:F\.LT\.(?:GR(?= |$))?|F\.L\.|V\.L\.) *(?=\S|$)/;
  const treatmentPattern = /(^|[ (])((?:(?:NOT|NON)[ -]+|UN[ -]*)?TREATED)(?=$|[ )])/;
  const suffixPattern = /(?: \(CHAMELEON\)| UNDETERMINED| LI|\*)$/;

  function normalize(raw) {
    return typeof raw === "string"
      ? raw.normalize("NFKC").toUpperCase().replace(/[‐‑‒–—−]/g, "-").trim().replace(/\s+/g, " ")
      : "";
  }

  function splitHues(text) {
    const words = [...text.matchAll(/[A-Z]+/g)].map(([word]) => spelling.get(word) ?? word);
    const knownHues = [...new Set(words.map(word => modifierHues.get(word) ?? word).filter(word => hueSet.has(word)))];
    const unknown = [...new Set(words.filter(word => !hueSet.has(word) && !modifierHues.has(word)))];
    if (/[^A-Z -]/.test(text)) unknown.push("UNRECOGNIZED_SEPARATOR");

    const compound = /\b([A-Z]+) *- *([A-Z]+)\b/g;
    let joinedBases = false;
    for (const [, left, right] of text.matchAll(compound)) {
      if (hueSet.has(spelling.get(left) ?? left) && hueSet.has(spelling.get(right) ?? right)) joinedBases = true;
    }
    const last = words.at(-1);
    const primary = !joinedBases && hueSet.has(last) ? last : null;
    const modifiers = primary
      ? knownHues.filter(hue => hue !== primary)
      : [...new Set(words.map(word => modifierHues.get(word)).filter(Boolean))];
    const status = knownHues.length === 0 ? "unclassified"
      : joinedBases ? "compound"
      : !primary || unknown.length > 0 ? "partial" : "classified";
    return { primary, modifiers, knownHues, status, unknown };
  }

  function classify(raw, vendor, definitions = marketDefinitions) {
    const normalized = normalize(raw);
    const boundary = normalized.match(boundaryPattern);
    if (boundary) {
      return {
        raw, normalized,
        gradeId: null, rank: null, gradeStatus: "alpha-boundary",
        primary: null, modifiers: [], knownHues: [], hueStatus: "alpha-boundary",
        treated: false, treatmentStatus: "unspecified", notes: [],
      };
    }
    const rule = definitions.get(vendor)?.get(normalized);
    let text = rule?.text ?? normalized;
    const notes = [];
    const treatment = text.match(treatmentPattern);
    const treated = treatment?.[2] === "TREATED";
    if (treatment) {
      if (!treated) notes.push(treatment[2]);
      text = text.replace(treatmentPattern, "$1")
        .replace(/\( *\)/g, "").replace(/\s+/g, " ").trim();
    }
    let suffix;
    while ((suffix = text.match(suffixPattern))) {
      notes.unshift(suffix[0].trim());
      text = text.slice(0, suffix.index).trim();
    }
    const match = text.match(gradePattern);
    let grade = match && gradeByLabel.get(match[1].replace(/[ -]+/g, " "));
    let gradeStatus = "unclassified";
    if (match) {
      text = text.slice(match[1].length).replace(/^[ -]+/, "");
    } else if (text === "FLY" || gradeAbbreviation.test(text)) {
      gradeStatus = "unverified-abbreviation";
      text = text === "FLY" ? "" : text.replace(gradeAbbreviation, "");
    }
    const color = splitHues(text);
    if (grade?.id === "fancy" && (!color.knownHues.length || color.unknown.length)) grade = null;
    if (rule && Object.hasOwn(rule, "gradeId")) grade = gradeById.get(rule.gradeId);
    if (grade) gradeStatus = rule ? "market-rule" : "classified";
    if (color.unknown.length) notes.push(...color.unknown);
    return {
      raw, normalized,
      gradeId: grade?.id ?? null, rank: grade?.rank ?? null, gradeStatus,
      primary: color.primary, modifiers: color.modifiers, knownHues: color.knownHues,
      hueStatus: color.status, treated, treatmentStatus: treated ? "explicit" : "unspecified", notes,
    };
  }

  function indexRows(rows, getVendor) {
    const cache = new Map();
    const byIndex = new Map();
    for (let index = 0; index < rows.length; index++) {
      const row = rows[index];
      if (row.colorType !== "FANCY") continue;
      const vendor = getVendor(row);
      if (!cache.has(vendor)) cache.set(vendor, new Map());
      const market = cache.get(vendor);
      if (!market.has(row.color)) market.set(row.color, classify(row.color, vendor));
      byIndex.set(index, market.get(row.color));
    }
    return byIndex;
  }

  function idsInRange(from, to) {
    const low = gradeById.get(from)?.rank;
    const high = gradeById.get(to)?.rank;
    if (!low && !high) return [];
    const start = low ?? 1;
    const end = high ?? grades.length;
    return grades.slice(Math.min(start, end) - 1, Math.max(start, end)).map(grade => grade.id);
  }

  function gradeSpan(ids) {
    const ordered = grades.filter(grade => ids.has(grade.id));
    if (!ordered.length) return { from: "", to: "", continuous: true };
    const first = ordered[0];
    const last = ordered.at(-1);
    return { from: first.id, to: last.id, continuous: last.rank - first.rank + 1 === ordered.length };
  }

  function matches(classification, { gradeIds, hue, includeModifiers, treatedOnly }) {
    return (!gradeIds.size || gradeIds.has(classification.gradeId)) &&
      (!hue || (includeModifiers ? classification.knownHues.includes(hue) : classification.primary === hue)) &&
      (!treatedOnly || classification.treated);
  }

  return { grades, hues, classify, indexRows, idsInRange, gradeSpan, matches };
});
