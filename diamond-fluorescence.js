((root, factory) => {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.DiamondFluorescence = factory();
  }
})(globalThis, () => {
  const steps = Object.freeze(["N", "F", "MB", "SB", "VSB"]);

  function normalize(value) {
    return typeof value === "string"
      ? value.normalize("NFKC").toUpperCase().replace(/[\s\p{Dash_Punctuation}\u2212]+/gu, "")
      : "";
  }

  const common = new Map();
  function add(rank, color, ...labels) {
    for (const label of labels) common.set(normalize(label), { rank, color });
  }

  add(1, null, "N", "NONE", "NON", "NO", "NIL", "INERT", "NO FLUORESCENCE");
  add(2, null, "F", "FT", "FA", "FNT", "FAINT", "WEAK");
  add(3, null, "M", "MED", "MEDIUM", "MODERATE", "MD");
  add(4, null, "S", "STG", "STRONG", "ST");
  add(5, null, "VS", "VST", "VERY STRONG");

  add(2, "BLUE", "FB", "FtB");
  add(2, "YELLOW", "FtY");
  add(2, "YGN", "FtYGn");
  add(2, "BW", "FBW");
  add(2, "YG", "FYG");
  add(3, "BLUE", "MB");
  add(3, "BW", "MBW");
  add(3, "GREEN", "MGn");
  add(3, "ORANGE", "MO");
  add(3, "WHITE", "MW");
  add(3, "YELLOW", "MY");
  add(3, "YG", "MYG");
  add(3, "YGN", "MYGn");
  add(3, "YW", "MYW");
  add(4, "BLUE", "SB");
  add(4, "BW", "SBW");
  add(4, "ORANGE", "SO");
  add(4, "WHITE", "SW");
  add(4, "WG", "SWG");
  add(4, "YELLOW", "SY");
  add(4, "YG", "SYG");
  add(4, "YGN", "SYGn");
  add(5, "BLUE", "VSB");
  add(5, "BW", "VSBW");
  add(5, "YELLOW", "VSY");
  add(5, "YGN", "VSYGn");

  // Combine complete intensity names with known color names only.
  const colors = [
    "BLUE", "WHITE", "YELLOW", "GREEN", "ORANGE", "RED", "PINK", "PURPLE",
    "BLUE WHITE", "BLUISH WHITE", "YELLOW WHITE", "YELLOWISH WHITE",
    "WHITE GREEN", "GREENISH WHITE", "YELLOW GREEN", "YELLOWISH GREEN",
    "GREENISH YELLOW", "YELLOWISH ORANGE", "ORANGY YELLOW",
  ];
  for (const [intensity, rank] of [
    ["FAINT", 2], ["WEAK", 2], ["MEDIUM", 3], ["MODERATE", 3],
    ["STRONG", 4], ["VERY STRONG", 5],
  ]) {
    for (const color of colors) add(rank, color, `${intensity} ${color}`);
  }
  for (const color of colors) add(null, color, color);

  // Use normalized exact keys under the vendor ID when its definition is documented.
  const marketDefinitions = new Map();

  function getVendor(row) {
    // Historical records without a vendor came from NJ.
    return row.vendor || "NJ";
  }

  function classify(raw, vendor, definitions = marketDefinitions) {
    const normalized = normalize(raw);
    const match = definitions.get(vendor)?.get(normalized) ?? common.get(normalized);
    const rank = match?.rank ?? null;
    return {
      raw,
      normalized,
      rank,
      color: match?.color ?? null,
      status: rank === null ? "unclassified" : "classified",
    };
  }

  function indexRanks(rows, definitions = marketDefinitions) {
    const ranks = new Uint8Array(rows.length);
    const cache = new Map();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const vendor = getVendor(row);
      const raw = row.fluorescence;
      let vendorRanks = cache.get(vendor);
      if (!vendorRanks) {
        vendorRanks = new Map();
        cache.set(vendor, vendorRanks);
      }
      let rank = vendorRanks.get(raw);
      if (rank === undefined) {
        rank = classify(raw, vendor, definitions).rank ?? 0;
        vendorRanks.set(raw, rank);
      }
      ranks[i] = rank;
    }
    return ranks;
  }

  function getRange(from, to) {
    const min = steps.indexOf(from) + 1;
    const max = steps.indexOf(to) + 1;
    if (!min && !max) return null;
    if (min && max && min > max) return [max, min];
    return [min || 1, max || steps.length];
  }

  return { steps, getVendor, classify, indexRanks, getRange };
});
