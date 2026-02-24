const STORAGE_KEY = "jacob_tikonim_records";
const EMAIL_KEY = "jacob_tikonim_google_email";
const SHEET_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbzpTl5-gbHstKmJRXThBVAl802y36NTxlH1qbFs33fvhElMV27hc3opgRlhLBU-TkkR5A/exec";

const form = document.getElementById("record-form");
const customerInput = document.getElementById("customer-name");
const amountInput = document.getElementById("amount");
const dateInput = document.getElementById("date");
const tableBody = document.getElementById("records-body");
const emptyState = document.getElementById("empty-state");

const googleEmailInput = document.getElementById("google-email");
const saveEmailBtn = document.getElementById("save-email");
const openGoogleBtn = document.getElementById("open-google");
const openSheetBtn = document.getElementById("open-sheet");
const downloadCsvBtn = document.getElementById("download-csv");
const downloadJsonBtn = document.getElementById("download-json");

let records = loadRecords();
loadEmail();
renderTable();
setTodayIfEmpty();

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const customer = customerInput.value.trim();
  const amount = Number(amountInput.value);
  const date = dateInput.value;

  if (!customer || Number.isNaN(amount) || amount < 0 || !date) {
    return;
  }

  const record = {
    id: crypto.randomUUID(),
    customer,
    amount,
    date,
    createdAt: new Date().toISOString(),
  };

  records.unshift(record);

  saveRecords();
  renderTable();
  form.reset();
  setTodayIfEmpty();
  customerInput.focus();

  sendToGoogleSheet(record).catch((error) => {
    console.error("Failed to sync record to Google Sheet:", error);
  });
});

saveEmailBtn.addEventListener("click", () => {
  const email = googleEmailInput.value.trim();
  localStorage.setItem(EMAIL_KEY, email);
});

openGoogleBtn.addEventListener("click", () => {
  const url = buildGoogleUrl("https://www.google.com/");
  window.open(url, "_blank", "noopener,noreferrer");
});

openSheetBtn.addEventListener("click", () => {
  const url = buildGoogleUrl("https://docs.google.com/spreadsheets/create");
  window.open(url, "_blank", "noopener,noreferrer");
});

downloadCsvBtn.addEventListener("click", () => {
  const csv = toCsv(records);
  downloadFile(csv, "jacob-tikonim-records.csv", "text/csv;charset=utf-8");
});

downloadJsonBtn.addEventListener("click", () => {
  const json = JSON.stringify(records, null, 2);
  downloadFile(json, "jacob-tikonim-records.json", "application/json;charset=utf-8");
});

tableBody.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLButtonElement)) {
    return;
  }

  const id = target.dataset.id;
  if (!id) {
    return;
  }

  records = records.filter((item) => item.id !== id);
  saveRecords();
  renderTable();
});

function loadRecords() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return [];
  }

  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

function loadEmail() {
  const email = localStorage.getItem(EMAIL_KEY) || "";
  googleEmailInput.value = email;
}

function buildGoogleUrl(continueUrl) {
  const email = googleEmailInput.value.trim();
  if (!email) {
    return continueUrl;
  }

  const params = new URLSearchParams({
    Email: email,
    continue: continueUrl,
  });

  return `https://accounts.google.com/AccountChooser?${params.toString()}`;
}

function renderTable() {
  tableBody.innerHTML = records
    .map((record) => {
      const amount = Number(record.amount || 0).toFixed(2);
      const created = new Date(record.createdAt).toLocaleString();

      return `
        <tr>
          <td>${escapeHtml(record.customer)}</td>
          <td>$${amount}</td>
          <td>${escapeHtml(record.date)}</td>
          <td>${escapeHtml(created)}</td>
          <td><button type="button" data-id="${record.id}">Delete</button></td>
        </tr>
      `;
    })
    .join("");

  emptyState.style.display = records.length === 0 ? "block" : "none";
}

function escapeHtml(value) {
  const text = String(value ?? "");
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function toCsv(items) {
  const header = ["Customer", "Amount", "Date", "Created At"];
  const rows = items.map((item) => [
    item.customer,
    Number(item.amount || 0).toFixed(2),
    item.date,
    item.createdAt,
  ]);

  return [header, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\n");
}

function csvCell(value) {
  const text = String(value ?? "").replaceAll('"', '""');
  return `"${text}"`;
}

function downloadFile(content, fileName, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  link.click();

  URL.revokeObjectURL(url);
}

function setTodayIfEmpty() {
  if (!dateInput.value) {
    dateInput.value = new Date().toISOString().slice(0, 10);
  }
}

async function sendToGoogleSheet(record) {
  const webhookUrl = SHEET_WEBHOOK_URL.trim();
  if (!webhookUrl || webhookUrl.includes("https://docs.google.com/spreadsheets/d/1TlmzlTWEqIeIag4zjouDDBJr9tbpLYsmKZ67T2eCWDg/edit?usp=sharing")) {
    return;
  }

  const payload = {
    customer: record.customer,
    amount: record.amount,
    date: record.date,
    createdAt: record.createdAt,
  };

  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Google Sheet sync failed with status ${response.status}`);
  }
}
