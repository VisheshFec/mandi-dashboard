const API_KEY = "579b464db66ec23bdd00000191d6d5682bd04b26562c4eb5f8b7a592";
const RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070";
const API_URL = `https://api.data.gov.in/resource/${RESOURCE_ID}?api-key=${API_KEY}&format=json&limit=500`;

// Use the field names you saw in your console
const columns = [
  "state", "district", "market", "commodity",
  "variety", "arrival_date", "min_price", "max_price", "modal_price"
];
const STATE_FIELD = "state";
const CROP_FIELD = "commodity";

let allRecords = [];
let priceChart = null;

const stateSelect = document.getElementById("state-select");
const cropSelect = document.getElementById("crop-select");
const statusEl = document.getElementById("status");

// ---------- status messages ----------
function setStatus(message, isError = false) {
  statusEl.textContent = message;
  statusEl.className = isError ? "error" : "";
}

function setControlsDisabled(disabled) {
  stateSelect.disabled = disabled;
  cropSelect.disabled = disabled;
}

// ---------- cleaning ----------
function cleanRecords(records) {
  return records
    .map(r => ({
      ...r,
      state: (r.state || "").trim(),
      market: (r.market || "").trim(),
      commodity: (r.commodity || "").trim(),
      min_price: Number(r.min_price),
      max_price: Number(r.max_price),
      modal_price: Number(r.modal_price)
    }))
    // drop rows with no usable price or missing names
    .filter(r => r.modal_price > 0 && r.state && r.commodity);
}

// ---------- dropdowns ----------
function fillDropdown(select, field, allLabel) {
  const values = [...new Set(allRecords.map(r => r[field]))].sort();
  let html = `<option value="">${allLabel}</option>`;
  for (const v of values) {
    html += `<option value="${v}">${v}</option>`;
  }
  select.innerHTML = html;
}

// ---------- table ----------
function showTable(records) {
  const table = document.getElementById("price-table");
  let html = "<thead><tr>";
  for (const col of columns) {
    html += `<th>${col}</th>`;
  }
  html += "</tr></thead><tbody>";
  for (const record of records) {
    html += "<tr>";
    for (const col of columns) {
      html += `<td>${record[col]}</td>`;
    }
    html += "</tr>";
  }
  html += "</tbody>";
  table.innerHTML = html;
}

// ---------- chart ----------
function showChart(records) {
  const groupField = cropSelect.value === "" ? CROP_FIELD : "market";

  const groups = {};
  for (const r of records) {
    const price = Number(r.modal_price);
    if (!price) continue;
    const key = r[groupField];
    if (!groups[key]) groups[key] = { total: 0, count: 0 };
    groups[key].total += price;
    groups[key].count += 1;
  }

  const rows = Object.entries(groups)
    .map(([name, g]) => ({ name: name, avg: Math.round(g.total / g.count) }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 15);

  if (priceChart) priceChart.destroy();

  priceChart = new Chart(document.getElementById("price-chart"), {
    type: "bar",
    data: {
      labels: rows.map(r => r.name),
      datasets: [{
        label: "Average modal price (₹ per quintal)",
        data: rows.map(r => r.avg)
      }]
    },
    options: { maintainAspectRatio: false }
  });
}

// ---------- filtering ----------
function applyFilters() {
  const state = stateSelect.value;
  const crop = cropSelect.value;

  const filtered = allRecords.filter(r => {
    const stateOk = state === "" || r[STATE_FIELD] === state;
    const cropOk = crop === "" || r[CROP_FIELD] === crop;
    return stateOk && cropOk;
  });

  if (filtered.length === 0) {
    setStatus("No records match these filters. Try a different combination.");
  } else {
    setStatus(`Showing ${filtered.length} of ${allRecords.length} records`);
  }

  showTable(filtered);
  showChart(filtered);
}

// ---------- fetching ----------
async function fetchPrices() {
  setStatus("Loading prices...");
  setControlsDisabled(true);

  try {
    let raw = [];
    for (let offset = 0; offset < 2000; offset += 500) {
      const response = await fetch(`${API_URL}&offset=${offset}`);
      if (!response.ok) {
        throw new Error(`Server replied with status ${response.status}`);
      }
      const data = await response.json();
      if (!data.records || data.records.length === 0) break;
      raw = raw.concat(data.records);
    }

    allRecords = cleanRecords(raw);
    console.log(`Fetched ${raw.length}, kept ${allRecords.length} after cleaning`);

    if (allRecords.length === 0) {
      setStatus("No price data came back. Please try again later.", true);
      return;
    }

    fillDropdown(stateSelect, STATE_FIELD, "All states");
    fillDropdown(cropSelect, CROP_FIELD, "All crops");
    applyFilters();
    setControlsDisabled(false);
  } catch (error) {
    console.error("Something went wrong:", error);
    setStatus("Could not load prices. Check your internet connection and refresh the page.", true);
  }
}

stateSelect.addEventListener("change", applyFilters);
cropSelect.addEventListener("change", applyFilters);

fetchPrices();