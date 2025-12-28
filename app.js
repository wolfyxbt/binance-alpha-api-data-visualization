const endpoint =
  "https://www.binance.com/bapi/defi/v1/public/wallet-direct/buw/wallet/cex/alpha/all/token/list";

const statusEl = document.getElementById("status");
const columnControls = document.getElementById("column-controls");
const columnList = document.getElementById("column-list");
const thead = document.querySelector("#data-table thead");
const tbody = document.querySelector("#data-table tbody");

let baseRows = [];
let currentRows = [];
let columnsState = [];
const columnVisibility = new Map();
const sortState = { colIndex: null, direction: "asc" };
let imageColumns = new Set();
const imageModeByCol = new Map();

function setStatus(message) {
  statusEl.textContent = message;
}

function findArray(value, depth = 0) {
  if (depth > 6) return null;
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) {
      const found = findArray(value[key], depth + 1);
      if (found) return found;
    }
  }
  return null;
}

function normalizeRows(rows) {
  if (!Array.isArray(rows)) return [];
  if (rows.length === 0) return [];

  const hasObjectRow = rows.some(
    (row) => row && typeof row === "object" && !Array.isArray(row)
  );

  if (hasObjectRow) {
    return rows.map((row) =>
      row && typeof row === "object" && !Array.isArray(row)
        ? row
        : { value: row }
    );
  }

  return rows.map((row) => ({ value: row }));
}

function objectToRows(value) {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).map(([key, val]) => ({ key, value: val }));
}

function extractRows(payload) {
  if (Array.isArray(payload)) return normalizeRows(payload);

  const found = findArray(payload);
  if (found) return normalizeRows(found);

  return objectToRows(payload);
}

function formatValue(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch (error) {
      return String(value);
    }
  }
  return String(value);
}

function isImageUrl(value) {
  if (typeof value !== "string") return false;
  if (value.startsWith("data:image/")) return true;
  return /\.(png|jpe?g|gif|webp|svg)(\?.*)?$/i.test(value);
}

function createImageCell(url, colIndex) {
  const wrapper = document.createElement("div");
  wrapper.className = "image-cell";
  wrapper.dataset.col = String(colIndex);
  wrapper.dataset.mode = imageModeByCol.get(colIndex) || "link";

  const link = document.createElement("a");
  link.href = url;
  link.textContent = url;
  link.className = "image-link";
  link.target = "_blank";
  link.rel = "noopener";

  const image = document.createElement("img");
  image.src = url;
  image.alt = "";
  image.loading = "lazy";
  image.className = "image-preview";
  wrapper.append(link, image);
  return wrapper;
}

function buildColumns(rows) {
  const columns = [];
  const seen = new Set();

  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }

  return columns;
}

function setColumnVisibility(index, visible) {
  columnVisibility.set(index, visible);
  document.querySelectorAll(`[data-col="${index}"]`).forEach((cell) => {
    cell.classList.toggle("is-hidden", !visible);
  });
}

function applyColumnVisibility() {
  columnVisibility.forEach((visible, index) => {
    document.querySelectorAll(`[data-col="${index}"]`).forEach((cell) => {
      cell.classList.toggle("is-hidden", !visible);
    });
  });
}

function renderColumnControls(columns) {
  columnList.innerHTML = "";

  if (!columns.length) {
    columnControls.hidden = true;
    return;
  }

  columnControls.hidden = false;

  columns.forEach((key, index) => {
    const label = document.createElement("label");
    label.className = "control-item";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    const isVisible = columnVisibility.has(index)
      ? columnVisibility.get(index)
      : true;
    checkbox.checked = isVisible;
    if (!columnVisibility.has(index)) {
      columnVisibility.set(index, true);
    }
    checkbox.dataset.col = String(index);
    checkbox.addEventListener("change", (event) => {
      const colIndex = Number(event.target.dataset.col);
      setColumnVisibility(colIndex, event.target.checked);
    });

    const text = document.createElement("span");
    text.textContent = key;

    label.append(checkbox, text);
    columnList.appendChild(label);
  });
}

function detectImageColumns(rows, columns) {
  const result = new Set();
  rows.forEach((row) => {
    columns.forEach((key, index) => {
      if (isImageUrl(row[key])) result.add(index);
    });
  });
  return result;
}

function setImageMode(index, mode) {
  imageModeByCol.set(index, mode);
  document.querySelectorAll(`.image-cell[data-col="${index}"]`).forEach(
    (cell) => {
      cell.dataset.mode = mode;
    }
  );
}

function updateImageButtons() {
  document.querySelectorAll(".image-toggle").forEach((button) => {
    const index = Number(button.dataset.col);
    const mode = imageModeByCol.get(index) || "link";
    button.textContent = mode === "image" ? "图" : "链";
    button.classList.toggle("is-active", mode === "image");
    button.setAttribute("aria-pressed", String(mode === "image"));
  });
}

function normalizeSortValue(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return "";
    const numeric = Number(trimmed);
    if (!Number.isNaN(numeric)) return numeric;
    return trimmed.toLowerCase();
  }
  try {
    return JSON.stringify(value);
  } catch (error) {
    return String(value);
  }
}

function compareValues(a, b) {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "zh-Hans", { numeric: true });
}

function sortRows(rows, key, direction) {
  const multiplier = direction === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({
      row,
      index,
      value: normalizeSortValue(row[key]),
    }))
    .sort((a, b) => {
      const cmp = compareValues(a.value, b.value);
      if (cmp !== 0) return cmp * multiplier;
      return a.index - b.index;
    })
    .map(({ row }) => row);
}

function updateSortButtons() {
  document.querySelectorAll(".sort-button").forEach((button) => {
    const index = Number(button.dataset.col);
    if (sortState.colIndex === index) {
      button.textContent = sortState.direction === "asc" ? "↑" : "↓";
      button.classList.add("is-active");
      button.setAttribute("aria-pressed", "true");
    } else {
      button.textContent = "↕";
      button.classList.remove("is-active");
      button.setAttribute("aria-pressed", "false");
    }
  });
}

function renderHeader(columns) {
  thead.innerHTML = "";
  const headRow = document.createElement("tr");

  columns.forEach((key, index) => {
    const th = document.createElement("th");
    th.dataset.col = String(index);

    const wrapper = document.createElement("div");
    wrapper.className = "header-content";

    const label = document.createElement("span");
    label.textContent = key;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "sort-button";
    button.dataset.col = String(index);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      const nextDirection =
        sortState.colIndex === index && sortState.direction === "asc"
          ? "desc"
          : "asc";
      sortState.colIndex = index;
      sortState.direction = nextDirection;
      currentRows = sortRows(baseRows, columnsState[index], nextDirection);
      renderBody(currentRows);
      updateSortButtons();
      applyColumnVisibility();
      updateImageButtons();
    });

    wrapper.append(label, button);

    if (imageColumns.has(index)) {
      if (!imageModeByCol.has(index)) {
        imageModeByCol.set(index, "link");
      }
      const imageToggle = document.createElement("button");
      imageToggle.type = "button";
      imageToggle.className = "image-toggle";
      imageToggle.dataset.col = String(index);
      imageToggle.addEventListener("click", () => {
        const currentMode = imageModeByCol.get(index) || "link";
        const nextMode = currentMode === "link" ? "image" : "link";
        setImageMode(index, nextMode);
        updateImageButtons();
      });
      wrapper.appendChild(imageToggle);
    }
    th.appendChild(wrapper);
    headRow.appendChild(th);
  });

  thead.appendChild(headRow);
  updateSortButtons();
  updateImageButtons();
}

function renderBody(rows) {
  tbody.innerHTML = "";

  if (!rows.length) {
    setStatus("No data");
    columnControls.hidden = true;
    return;
  }

  rows.forEach((row, index) => {
    const tr = document.createElement("tr");
    const delay = Math.min(index, 24) * 20;
    tr.style.setProperty("--delay", `${delay}ms`);

    columnsState.forEach((key, colIndex) => {
      const td = document.createElement("td");
      const value = row[key];
      if (isImageUrl(value)) {
        td.appendChild(createImageCell(value, colIndex));
      } else {
        td.textContent = formatValue(value);
      }
      td.dataset.col = String(colIndex);
      tr.appendChild(td);
    });

    tbody.appendChild(tr);
  });

  setStatus("");
}

function renderTable(rows) {
  thead.innerHTML = "";
  tbody.innerHTML = "";

  if (!rows.length) {
    setStatus("No data");
    columnControls.hidden = true;
    return;
  }

  columnsState = buildColumns(rows);
  if (!columnsState.length) {
    setStatus("No data");
    columnControls.hidden = true;
    return;
  }

  baseRows = rows;
  currentRows = rows;
  sortState.colIndex = null;
  sortState.direction = "asc";
  imageColumns = detectImageColumns(rows, columnsState);
  imageModeByCol.clear();

  renderColumnControls(columnsState);
  renderHeader(columnsState);
  renderBody(currentRows);
  applyColumnVisibility();
}

async function loadData() {
  setStatus("Loading...");
  columnControls.hidden = true;

  try {
    const response = await fetch(endpoint, {
      headers: { accept: "application/json" },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = await response.json();
    const rows = extractRows(payload);
    renderTable(rows);
  } catch (error) {
    console.error(error);
    setStatus("Failed to load data");
  }
}

loadData();
