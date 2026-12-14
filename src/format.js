/**
 * LIBRETA: PURE FORMATTING, SANITIZATION, CSV & WHATSAPP MODULE
 * Zero DOM dependencies — tested directly in Node.js.
 */

export const CURRENCIES = {
  PEN: { code: "PEN", symbol: "S/", locale: "es-PE", label: "Soles (S/)" },
  MXN: { code: "MXN", symbol: "MX$", locale: "es-MX", label: "Pesos MX (MX$)" },
  COP: { code: "COP", symbol: "COP $", locale: "es-CO", label: "Pesos CO (COP $)" },
  ARS: { code: "ARS", symbol: "ARS $", locale: "es-AR", label: "Pesos AR (ARS $)" },
  CLP: { code: "CLP", symbol: "CLP $", locale: "es-CL", label: "Pesos CL (CLP $)" },
  USD: { code: "USD", symbol: "$", locale: "en-US", label: "Dólares ($)" },
  EUR: { code: "EUR", symbol: "€", locale: "es-ES", label: "Euros (€)" }
};

export function getCurrencyMeta(currencyCode = "PEN") {
  return CURRENCIES[currencyCode] || CURRENCIES.PEN;
}

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatCurrency(value, currencyCode = "PEN") {
  const meta = getCurrencyMeta(currencyCode);
  const num = Number(value);
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = Math.abs(safe).toLocaleString(meta.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return `${safe < 0 ? "-" : ""}${meta.symbol} ${formatted}`;
}

export function formatPositiveCurrency(value, currencyCode = "PEN") {
  return formatCurrency(Math.abs(Number(value) || 0), currencyCode);
}

export function buildWhatsAppMessage(client, options = {}) {
  const {
    storeName = "Libreta",
    currencyCode = "PEN",
    paymentPhone = "",
    anonymize = false,
    dateStr = new Date().toLocaleDateString("es-PE")
  } = options;

  const displayName = anonymize ? `Cliente #${client.code || "000"}` : client.name;
  const lines = [
    `*Estado de Cuenta — ${storeName}*`,
    `*Cliente:* ${displayName}`,
    `*Fecha:* ${dateStr}`,
    "-------------------------------------"
  ];

  if (client.balance < 0) {
    lines.push(`*Saldo pendiente:* ${formatPositiveCurrency(client.balance, currencyCode)} (Fiado)`);
  } else if (client.balance > 0) {
    lines.push(`*Saldo a favor:* ${formatPositiveCurrency(client.balance, currencyCode)} (Crédito)`);
  } else {
    lines.push(`*Saldo:* Al día (${formatCurrency(0, currencyCode)})`);
  }

  const history = Array.isArray(client.history) ? client.history : [];
  if (history.length > 0) {
    lines.push("", "*Últimos movimientos:*");
    const recent = history.slice(-5).reverse();
    for (const item of recent) {
      const sign = item.type === "debt" ? "Fió (-)" : "Abonó (+)";
      const datePart = String(item.date || "").split(" ")[0] || "Hoy";
      lines.push(`• ${datePart} - ${item.concept}: ${sign} ${formatPositiveCurrency(item.amount, currencyCode)}`);
    }
  }

  if (client.balance < 0 && paymentPhone) {
    lines.push("", `*Pago rápido (Yape/Plin/Transferencia):* ${paymentPhone}`);
  }

  lines.push("", "_¡Gracias por su confianza!_");
  return lines.join("\n");
}

export function buildCollectionSummary(debtors, options = {}) {
  const {
    storeName = "Mi Bodega",
    currencyCode = "PEN",
    overdueDays = 15,
    nowMs = Date.now()
  } = options;

  const sorted = [...debtors].sort((a, b) => a.balance - b.balance);
  const total = sorted.reduce((acc, c) => acc + Math.abs(c.balance), 0);
  const lines = [
    `*Cuentas por Cobrar — ${storeName}*`,
    `Total pendiente: ${formatCurrency(total, currencyCode)} (${sorted.length} clientes)`,
    "-------------------------------------"
  ];

  for (const c of sorted) {
    const ts = c.lastActivityAt ? Date.parse(c.lastActivityAt) : NaN;
    const days = Number.isFinite(ts) ? Math.max(0, Math.floor((nowMs - ts) / 86400000)) : 0;
    const tag = days >= overdueDays ? ` [Moroso ${days}d]` : "";
    lines.push(`• ${c.name}: ${formatPositiveCurrency(c.balance, currencyCode)}${tag}`);
  }

  return lines.join("\n");
}

function csvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildClientsCsv(clients, currencyCode = "PEN") {
  const headers = [
    "codigo",
    "nombre",
    "telefono",
    "moneda",
    "saldo",
    "limite_fiado",
    "estado",
    "movimientos",
    "ultima_actividad"
  ];
  const rows = [headers.join(",")];

  for (const c of clients) {
    const bal = Math.round((Number(c.balance) || 0) * 100) / 100;
    const status = bal < 0 ? "deuda" : bal > 0 ? "favor" : "al_dia";
    const row = [
      c.code || "",
      c.name || "",
      c.phone || "",
      currencyCode,
      bal.toFixed(2),
      Number(c.creditLimit || 0).toFixed(2),
      status,
      Array.isArray(c.history) ? c.history.length : 0,
      c.lastActivityAt || c.lastActivity || ""
    ].map(csvCell);
    rows.push(row.join(","));
  }

  return "\uFEFF" + rows.join("\r\n");
}
