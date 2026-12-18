const API_KEY = "579b464db66ec23bdd00000191d6d5682bd04b26562c4eb5f8b7a592";
const RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070";
const BASE_URL = `https://api.data.gov.in/resource/${RESOURCE_ID}`;

const PAGE_SIZE = 500;      // records per request
const MAX_RECORDS = 5000;   // safety cap when a filter is applied

// How the API names its filters. If a filter seems ignored, see the notes below.
const STATE_FILTER_KEY = "filters[state.keyword]";
const CROP_FILTER_KEY = "filters[commodity]";

const columns = [
  "state", "district", "market", "commodity",
  "variety", "arrival_date", "min_price", "max_price", "modal_price"
];

// Spellings must match the API's data exactly
const STATES = [
  "Andaman and Nicobar", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
  "Chandigarh", "Chattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh",
  "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "NCT of Delhi",
  "Odisha", "Pondicherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu",
  "Telangana", "Tripura", "Uttar Pradesh", "Uttrakhand", "West Bengal"
];

const CROPS = [
  "Wheat", "Rice", "Paddy(Dhan)(Common)", "Maize", "Soyabean", "Mustard",
  "Groundnut", "Cotton", "Onion", "Potato", "Tomato", "Garlic", "Green Chilli",
  "Cauliflower", "Cabbage", "Brinjal", "Banana", "Apple", "Mango", "Lemon"
];

let allRecords = [];
let priceChart = null;

const stateSelect = document.getElementById("state-select");
const cropSelect = document.getElementById("crop-select");
const statusEl = document.getElementById("status");

// ---------- status ----------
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
    .filter(r => r.modal_price > 0 && r.state && r.commodity);
}

// ---------- dropdowns (fixed lists) ----------
function fillDropdown(select, values, allLabel) {
  let html = `<option value="">${allLabel}</option>`;
  for (const v of values) {
    html += `<option value="${v}">${v}</option>`;
  }
  select.innerHTML = html;
}

// ---------- table (first 200 rows only, to stay fast) ----------
function showTable(records) {
  const table = document.getElementById("price-table");
  let html = "<thead><tr>";
  for (const col of columns) {
    html += `<th>${col}</th>`;
  }
  html += "</tr></thead><tbody>";
  for (const record of records.slice(0, 200)) {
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
  const groupField = cropSelect.value === "" ? "commodity" : "market";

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

// ---------- fetching: the API does the filtering ----------
async function fetchFiltered(state, crop) {
  const hasFilter = state !== "" || crop !== "";
  const maxRecords = hasFilter ? MAX_RECORDS : PAGE_SIZE;

  let raw = [];
  let total = 0;

  for (let offset = 0; offset < maxRecords; offset += PAGE_SIZE) {
    const params = new URLSearchParams({
      "api-key": API_KEY,
      format: "json",
      limit: PAGE_SIZE,
      offset: offset
    });
    if (state) params.set(STATE_FILTER_KEY, state);
    if (crop) params.set(CROP_FILTER_KEY, crop);

    const response = await fetch(`${BASE_URL}?${params}`);
    if (!response.ok) {
      throw new Error(`Server replied with status ${response.status}`);
    }
    const data = await response.json();
    total = Number(data.total) || 0;

    if (!data.records || data.records.length === 0) break;
    raw = raw.concat(data.records);
    if (raw.length >= total) break;   // got everything that matches
  }

  return { raw, total };
}

async function loadData() {
  setStatus("Loading prices...");
  setControlsDisabled(true);

  try {
    const { raw, total } = await fetchFiltered(stateSelect.value, cropSelect.value);
    allRecords = cleanRecords(raw);
    console.log(`Matching in full dataset: ${total}, fetched: ${raw.length}, kept: ${allRecords.length}`);

    if (allRecords.length === 0) {
      setStatus("No records match these filters. Try a different combination.");
      showTable([]);
      showChart([]);
      return;
    }

    if (raw.length < total) {
      setStatus(`Showing the first ${allRecords.length} of ${total} matching records. Choose a state or crop to narrow it down.`);
    } else {
      setStatus(`Showing all ${allRecords.length} matching records.`);
    }

    showTable(allRecords);
    showChart(allRecords);
  } catch (error) {
    console.error("Something went wrong:", error);
    setStatus("Could not load prices. Check your internet connection and refresh the page.", true);
  } finally {
    setControlsDisabled(false);
  }
}

// ---------- start ----------
fillDropdown(stateSelect, STATES, "All states");
fillDropdown(cropSelect, CROPS, "All crops");

stateSelect.addEventListener("change", loadData);
cropSelect.addEventListener("change", loadData);

loadData();
