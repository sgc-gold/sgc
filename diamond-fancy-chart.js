(() => {
  const positions = [
    [3, 5, 22, 15], [10, 25, 23, 16], [19, 46, 23, 16],
    [36, 19, 22, 21], [45, 45, 21, 20], [68, 35, 22, 22],
    [76, 6, 22, 22], [24, 76, 25, 20], [62, 75, 26, 21],
  ];
  const colors = {
    YELLOW: [46, 82], PINK: [330, 56], BLUE: [217, 68], GREEN: [143, 49],
    BROWN: [27, 45], ORANGE: [26, 82], PURPLE: [278, 50], VIOLET: [255, 61],
    RED: [353, 65], GRAY: [215, 9], WHITE: [39, 12], BLACK: [220, 5],
  };
  const lightness = [94, 90, 85, 79, 72, 68, 76, 29, 34];
  const saturation = [0.35, 0.48, 0.62, 0.75, 0.8, 0.98, 1, 0.42, 0.85];

  function mount(plot, grades, onToggle) {
    const cells = grades.map((grade, index) => {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "fancy-chart-cell";
      cell.dataset.grade = grade.id;
      cell.textContent = grade.label.replace(/^FANCY /, "FANCY\n");
      const [left, top, width, height] = positions[index];
      Object.assign(cell.style, {
        left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`,
      });
      cell.addEventListener("click", () => onToggle(grade.id));
      plot.appendChild(cell);
      return cell;
    });
    let previousHue;

    return (mode, selected, hue) => {
      const paletteChanged = hue !== previousHue;
      previousHue = hue;
      const [angle, chroma] = Object.hasOwn(colors, hue) ? colors[hue] : [213, 10];
      cells.forEach((cell, index) => {
        const active = selected.has(grades[index].id);
        cell.classList.toggle("is-selected", active);
        cell.disabled = mode !== "individual";
        if (cell.disabled) {
          cell.removeAttribute("aria-pressed");
          cell.setAttribute("aria-label", `${grades[index].label}${active ? " 選択中" : ""}`);
        } else {
          cell.setAttribute("aria-label", grades[index].label);
          cell.setAttribute("aria-pressed", String(active));
        }
        if (paletteChanged) {
          cell.style.backgroundColor =
            `hsl(${angle} ${chroma * saturation[index]}% ${lightness[index]}%)`;
        }
      });
    };
  }

  window.DiamondFancyChart = { mount };
})();
