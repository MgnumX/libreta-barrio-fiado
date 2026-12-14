/**
 * LIBRETA: MODULAR UI CONTROLLER
 * Zero external CDNs, zero blocking alert/confirm, full XSS escaping.
 */

import { parseCommandString } from '../parser.js';
import { icon, hydrateIcons } from './icons.js';
import {
  getCurrencyMeta,
  escapeHtml,
  formatCurrency,
  formatPositiveCurrency,
  buildWhatsAppMessage,
  buildCollectionSummary,
  buildClientsCsv
} from './format.js';
import {
  addTransaction,
  deleteTransaction,
  daysSinceActivity,
  isOverLimit,
  isOverdue,
  filterClients,
  summarizePortfolio
} from './ledger.js';
import {
  DEFAULT_SETTINGS,
  ClientRepository,
  SettingsRepository,
  exportDatabaseBackup,
  importDatabaseBackup,
  loadDemoDatabase
} from './store.js';

let clientsCache = [];
let activeClientId = null;
let activeFilter = "all";
let settings = { ...DEFAULT_SETTINGS };
let pendingConfirmFn = null;
let undoSnapshot = null;
let undoTimer = null;

const $ = (id) => document.getElementById(id);

function getAvatarLetters(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function showToast(message, undoFn = null) {
  clearTimeout(undoTimer);
  const toast = $("toastUndo");
  const msgEl = $("toastMessage");
  const undoBtn = $("btnUndoAction");
  const bar = $("toastProgressBar");

  msgEl.textContent = message;
  undoSnapshot = undoFn;

  if (undoFn) {
    undoBtn.classList.remove("hidden");
  } else {
    undoBtn.classList.add("hidden");
  }

  toast.classList.remove("hidden");
  if (bar) {
    bar.style.transition = "none";
    bar.style.width = "100%";
    requestAnimationFrame(() => {
      bar.style.transition = "width 5500ms linear";
      bar.style.width = "0%";
    });
  }

  undoTimer = setTimeout(() => {
    toast.classList.add("hidden");
    undoSnapshot = null;
  }, 5500);
}

function openConfirmAction(title, message, onApprove, confirmLabel = "Confirmar") {
  $("confirmActionTitle").textContent = title;
  $("confirmActionMessage").textContent = message;
  $("btnApproveConfirmAction").textContent = confirmLabel;
  pendingConfirmFn = onApprove;
  $("modalConfirmAction").classList.remove("hidden");
}

function closeAllModals() {
  document.querySelectorAll(".modal-overlay").forEach((m) => m.classList.add("hidden"));
  $("commandGuide").classList.add("hidden");
  pendingConfirmFn = null;
}

function downloadBlob(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function applySettingsToChrome() {
  const cur = getCurrencyMeta(settings.currency_code);
  $("storeBadge").textContent = settings.store_name || "Mi Bodega";
  $("receiptStoreName").textContent = settings.store_name || "Mi Bodega";
  $("transAmountLabel").textContent = `Monto (${cur.symbol})`;
  $("newClientLimitLabel").textContent = `Límite de Fiado (${cur.symbol})`;
  document.querySelectorAll(".guide-currency").forEach((el) => {
    el.textContent = cur.symbol;
  });
}

async function refreshState(keepSelectedId = activeClientId) {
  clientsCache = await ClientRepository.getAll();
  settings = await SettingsRepository.getAll();
  applySettingsToChrome();
  renderGlobalSummary();
  renderFilterCounts();
  renderClientsList();

  if (keepSelectedId && clientsCache.some((c) => c.id === keepSelectedId)) {
    await selectClient(keepSelectedId, false);
  } else {
    activeClientId = null;
    $("activeDetailContainer").classList.add("hidden");
    $("emptyDetailState").classList.remove("hidden");
    $("emptyCtaGroup").classList.toggle("hidden", clientsCache.length > 0);
  }
}

function renderGlobalSummary() {
  const summary = summarizePortfolio(clientsCache, {
    globalCreditLimit: settings.credit_limit,
    overdueDays: settings.overdue_days
  });
  $("globalDebt").textContent = formatCurrency(summary.totalDebt, settings.currency_code);
  $("globalClientsCount").textContent = String(summary.activeCount);
  $("globalOverdueCount").textContent = String(summary.overdueCount);
}

function renderFilterCounts() {
  const summary = summarizePortfolio(clientsCache, {
    globalCreditLimit: settings.credit_limit,
    overdueDays: settings.overdue_days
  });
  $("countAll").textContent = String(summary.activeCount);
  $("countDebt").textContent = String(summary.debtorsCount);
  $("countOverlimit").textContent = String(summary.overLimitCount);
  $("countOverdue").textContent = String(summary.overdueCount);

  document.querySelectorAll(".filter-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.filter === activeFilter);
  });
}

function renderClientsList() {
  const container = $("clientsList");
  const rawQuery = $("searchInput").value;
  const isCommand = rawQuery.trim().startsWith("+") || /\s[+-]\s*\d/.test(rawQuery);
  const query = isCommand ? "" : rawQuery;

  const filtered = filterClients(clientsCache, {
    filter: activeFilter,
    query,
    globalCreditLimit: settings.credit_limit,
    overdueDays: settings.overdue_days
  });

  if (filtered.length === 0) {
    const emptyMsg = clientsCache.length === 0
      ? "Tu libreta está vacía. Carga la demo o crea un cliente."
      : "No hay clientes que coincidan con el filtro.";
    const demoBtn = clientsCache.length === 0
      ? `<button type="button" class="btn btn-primary btn-sm" id="btnLoadDemoList" style="margin-top:10px;">${icon("sparkles")} Cargar bodega demo</button>`
      : "";
    container.innerHTML = `
      <div class="empty-list-state">
        ${icon("search", "empty-icon")}
        <p>${escapeHtml(emptyMsg)}</p>
        ${demoBtn}
      </div>
    `;
    return;
  }

  const cur = settings.currency_code;
  container.innerHTML = filtered
    .map((c) => {
      const over = isOverLimit(c, settings.credit_limit);
      const overdue = isOverdue(c, settings.overdue_days);
      const days = daysSinceActivity(c);
      const isSelected = c.id === activeClientId;

      let badgeClass = "zero";
      let badgeText = formatCurrency(0, cur);
      if (c.balance < 0) {
        badgeClass = "debt";
        badgeText = formatPositiveCurrency(c.balance, cur);
      } else if (c.balance > 0) {
        badgeClass = "credit";
        badgeText = `+${formatPositiveCurrency(c.balance, cur)}`;
      }

      const avatarTone = c.balance < 0 ? "has-debt" : c.balance > 0 ? "has-credit" : "";
      const overdueTag = overdue ? `<span class="row-overdue-pill">${days}d</span>` : "";
      const alertIcon = over ? icon("alert-triangle", "row-alert-icon") : "";

      return `
        <div class="client-row ${isSelected ? "active" : ""} ${over ? "debt-warning-row" : ""}" data-client-id="${escapeHtml(c.id)}">
          <div class="client-row-left">
            <div class="row-avatar ${avatarTone} ${over ? "critical" : ""}">${escapeHtml(getAvatarLetters(c.name))}</div>
            <div class="row-info">
              <h4 class="client-row-name">${escapeHtml(c.name)} ${alertIcon}${overdueTag}</h4>
              <p>${escapeHtml(c.phone || "Sin celular")}</p>
            </div>
          </div>
          <span class="row-balance-badge ${badgeClass}">${escapeHtml(badgeText)}</span>
        </div>
      `;
    })
    .join("");
}

async function selectClient(id, switchMobileTab = true) {
  const client = clientsCache.find((c) => c.id === id);
  if (!client) return;

  activeClientId = id;
  $("emptyDetailState").classList.add("hidden");
  $("activeDetailContainer").classList.remove("hidden");

  $("clientAvatar").textContent = getAvatarLetters(client.name);
  $("clientName").textContent = client.name;
  $("clientLastActivity").textContent = client.lastActivity
    ? `Último movimiento: ${client.lastActivity}`
    : "Sin movimientos aún";

  const cur = settings.currency_code;
  const limit = Number(client.creditLimit) || settings.credit_limit;
  $("clientLimitStatus").textContent = `Límite fiado: ${formatCurrency(limit, cur)}`;

  const over = isOverLimit(client, settings.credit_limit);
  const overdue = isOverdue(client, settings.overdue_days);
  const days = daysSinceActivity(client);

  const banner = $("creditAlertBanner");
  if (over || overdue) {
    const parts = [];
    if (over) {
      parts.push(`Superó el límite (${formatPositiveCurrency(client.balance, cur)} / ${formatCurrency(limit, cur)}).`);
    }
    if (overdue) {
      parts.push(`Cuenta sin abonos hace ${days} días.`);
    }
    $("creditAlertText").textContent = parts.join(" ");
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }

  const widget = $("balanceWidget");
  const balEl = $("clientBalance");
  const indEl = $("balanceIndicator");
  widget.classList.remove("debt-critical-active");

  if (client.balance < 0) {
    balEl.textContent = `Debe ${formatPositiveCurrency(client.balance, cur)}`;
    balEl.className = "text-danger";
    indEl.innerHTML = icon(over ? "alert-octagon" : "alert-triangle", "indicator-icon");
    if (over) widget.classList.add("debt-critical-active");
  } else if (client.balance > 0) {
    balEl.textContent = `A favor ${formatPositiveCurrency(client.balance, cur)}`;
    balEl.className = "text-success";
    indEl.innerHTML = icon("arrow-down-left", "indicator-icon");
  } else {
    balEl.textContent = formatCurrency(0, cur);
    balEl.className = "";
    indEl.innerHTML = icon("check-circle", "indicator-icon");
  }

  const ratio = client.balance < 0 && limit > 0 ? Math.min(100, Math.round((Math.abs(client.balance) / limit) * 100)) : 0;
  const fill = $("limitProgressFill");
  fill.style.width = `${ratio}%`;
  fill.style.backgroundColor = ratio >= 100 ? "var(--danger)" : ratio >= 70 ? "var(--warning)" : "var(--primary)";

  renderTransactionHistory(client.history || []);
  renderClientsList();

  if (switchMobileTab && window.innerWidth <= 768) {
    $("sidebarPanel").classList.add("mobile-hidden");
    $("detailPanel").classList.add("mobile-visible");
    $("tabClients").classList.remove("active");
    $("tabDetail").classList.add("active");
  }
}

function renderTransactionHistory(history) {
  const listEl = $("historyList");
  if (!history.length) {
    listEl.innerHTML = `<div class="empty-history"><p>No hay movimientos registrados.</p></div>`;
    return;
  }

  const cur = settings.currency_code;
  const reversed = [...history].reverse();
  listEl.innerHTML = reversed
    .map((item) => {
      const isDebt = item.type === "debt";
      const sign = isDebt ? "-" : "+";
      const cls = isDebt ? "text-danger" : "text-success";
      return `
        <div class="history-item">
          <div class="history-item-left">
            <span class="history-concept">${escapeHtml(item.concept)}</span>
            <span class="history-date">${escapeHtml(item.date)} · ${escapeHtml(item.createdBy || "Caja")}</span>
          </div>
          <div class="history-item-actions">
            <span class="history-value ${cls}">${sign}${escapeHtml(formatPositiveCurrency(item.amount, cur))}</span>
            <button type="button" class="btn-del-tx" data-del-tx="${escapeHtml(item.id)}" aria-label="Eliminar movimiento" title="Eliminar movimiento">
              ${icon("trash-2")}
            </button>
          </div>
        </div>
      `;
    })
    .join("");
}

async function applyTransaction(type, amount, concept, client) {
  const previous = structuredClone(client);
  const { client: updated } = addTransaction(client, {
    type,
    amount,
    concept,
    createdBy: settings.active_seller || "Caja"
  });
  await ClientRepository.save(updated);
  await refreshState(updated.id);

  $("transAmount").value = "";
  $("transConcept").value = "";

  const label = type === "debt" ? "Fiado registrado" : "Abono registrado";
  showToast(`${label} (${client.name})`, async () => {
    await ClientRepository.save(previous);
    await refreshState(previous.id);
    showToast("Movimiento deshecho");
  });
}

async function handleFormTransaction(type) {
  if (!activeClientId) return;
  const client = clientsCache.find((c) => c.id === activeClientId);
  if (!client) return;

  const amount = parseFloat($("transAmount").value);
  if (!Number.isFinite(amount) || amount <= 0) {
    showToast("Ingresa un monto válido mayor a 0");
    $("transAmount").focus();
    return;
  }

  const concept = $("transConcept").value.trim();
  const limit = Number(client.creditLimit) || settings.credit_limit;
  if (type === "debt" && amount >= limit) {
    $("confirmTxTypeLabel").textContent = "fiado";
    $("confirmTxAmount").textContent = formatPositiveCurrency(amount, settings.currency_code);
    $("confirmTxClientName").textContent = client.name;
    $("confirmTxConcept").textContent = concept || "Fiado rápido";
    $("modalConfirmTx").classList.remove("hidden");
    $("btnApproveTx").onclick = async () => {
      $("modalConfirmTx").classList.add("hidden");
      await applyTransaction(type, amount, concept, client);
    };
    return;
  }

  await applyTransaction(type, amount, concept, client);
}

async function executeCommandConsole(rawInput) {
  const cmd = parseCommandString(rawInput);

  if (cmd.isClientCreate) {
    const cleanName = cmd.clientName.trim();
    const exists = clientsCache.find((c) => c.name.toLowerCase() === cleanName.toLowerCase());
    if (exists) {
      showToast(`"${cleanName}" ya existe`);
      await selectClient(exists.id);
      $("searchInput").value = "";
      renderClientsList();
      return;
    }

    const nextNum = clientsCache.reduce((m, c) => Math.max(m, parseInt(c.code, 10) || 0), 0) + 1;
    const newClient = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      phone: "",
      balance: 0,
      creditLimit: settings.credit_limit,
      code: String(nextNum).padStart(3, "0"),
      history: [],
      lastActivity: "Sin movimientos",
      lastActivityAt: new Date().toISOString()
    };

    await ClientRepository.save(newClient);
    $("searchInput").value = "";
    await refreshState(newClient.id);
    showToast(`Cliente "${cleanName}" creado`);
    return;
  }

  if (cmd.isTransaction && cmd.amount > 0) {
    const matches = filterClients(clientsCache, { query: cmd.clientName });
    if (matches.length === 0) {
      showToast(`No se encontró cliente "${cmd.clientName}"`);
      return;
    }
    const txType = cmd.action === "-" ? "debt" : "pay";
    if (matches.length === 1) {
      $("searchInput").value = "";
      await applyTransaction(txType, cmd.amount, cmd.concept, matches[0]);
      return;
    }

    const list = $("ambiguityList");
    list.innerHTML = matches
      .map((c) => `
        <button type="button" class="ambiguity-item" data-pick-id="${escapeHtml(c.id)}">
          <strong>${escapeHtml(c.name)}</strong>
          <div style="font-size:0.8rem;color:var(--muted);">
            ${escapeHtml(c.phone || "Sin celular")} · ${escapeHtml(formatCurrency(c.balance, settings.currency_code))}
          </div>
        </button>
      `)
      .join("");

    list.querySelectorAll("[data-pick-id]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const picked = matches.find((m) => m.id === btn.dataset.pickId);
        $("modalAmbiguity").classList.add("hidden");
        $("searchInput").value = "";
        if (picked) {
          await applyTransaction(txType, cmd.amount, cmd.concept, picked);
        }
      });
    });

    $("modalAmbiguity").classList.remove("hidden");
    return;
  }

  showToast("Formato: +Nombre o Nombre -monto detalle");
}

function openClientModal(client = null) {
  $("editClientId").value = client ? client.id : "";
  $("clientModalTitle").textContent = client ? "Editar Cliente" : "Nuevo Cliente";
  $("newClientName").value = client ? client.name : "";
  $("newClientPhone").value = client ? (client.phone || "") : "";
  $("newClientLimit").value = client ? (client.creditLimit || settings.credit_limit) : settings.credit_limit;
  $("newClientInitialBalance").value = "0";
  $("initialBalanceGroup").classList.toggle("hidden", !!client);
  $("modalAddClient").classList.remove("hidden");
  $("newClientName").focus();
}

function renderShareReceipt(client) {
  const anonymize = $("chkAnonymizeReceipt").checked;
  const cur = settings.currency_code;
  $("receiptStoreName").textContent = settings.store_name || "Mi Bodega";
  $("receiptDate").textContent = `Fecha: ${new Date().toLocaleDateString("es-PE")}`;
  $("receiptClientName").textContent = anonymize ? `Cliente #${client.code || "000"}` : client.name;

  const dueEl = $("receiptTotalDue");
  if (client.balance < 0) {
    $("receiptStatusSummary").textContent = "Deuda acumulada actual:";
    dueEl.className = "receipt-total-due text-danger";
    dueEl.textContent = formatPositiveCurrency(client.balance, cur);
  } else if (client.balance > 0) {
    $("receiptStatusSummary").textContent = "Saldo a favor (Crédito):";
    dueEl.className = "receipt-total-due text-success";
    dueEl.textContent = formatPositiveCurrency(client.balance, cur);
  } else {
    $("receiptStatusSummary").textContent = "Cuenta al día:";
    dueEl.className = "receipt-total-due";
    dueEl.textContent = formatCurrency(0, cur);
  }

  const qrBox = $("qrContainer");
  const qrGraphic = $("qrCodeGraphic");
  if (client.balance < 0 && (settings.yape_qr_image || settings.yape_phone)) {
    qrBox.classList.remove("hidden");
    if (settings.yape_qr_image) {
      qrGraphic.innerHTML = `<img src="${escapeHtml(settings.yape_qr_image)}" alt="QR de pago" style="width:100%;height:100%;object-fit:contain;">`;
    } else {
      qrGraphic.innerHTML = icon("qr-code", "ill-icon");
    }
    $("receiptPaymentInstructions").textContent = settings.yape_phone
      ? `Yape / Plin / Pago: ${settings.yape_phone}`
      : "Escanea el QR del negocio";
  } else {
    qrBox.classList.add("hidden");
  }
}

function openReportsModal() {
  const debtors = clientsCache.filter((c) => c.balance < 0).sort((a, b) => a.balance - b.balance);
  const summary = summarizePortfolio(clientsCache, {
    globalCreditLimit: settings.credit_limit,
    overdueDays: settings.overdue_days
  });

  $("reportTotalOutstanding").textContent = formatCurrency(summary.totalDebt, settings.currency_code);
  $("reportDebtorsCount").textContent = String(summary.debtorsCount);
  $("reportOverdueCount").textContent = String(summary.overdueCount);

  const list = $("reportListContainer");
  if (debtors.length === 0) {
    list.innerHTML = `<div class="empty-history"><p>No hay cuentas por cobrar pendientes.</p></div>`;
  } else {
    list.innerHTML = debtors
      .map((c) => {
        const days = daysSinceActivity(c);
        const overdue = isOverdue(c, settings.overdue_days);
        const over = isOverLimit(c, settings.credit_limit);
        return `
          <div class="report-row">
            <div class="report-row-info" data-open-client="${escapeHtml(c.id)}">
              <h4>${escapeHtml(c.name)} ${overdue ? `<span class="row-overdue-pill">${days}d sin abono</span>` : ""}</h4>
              <span>${escapeHtml(c.phone || "Sin celular")} ${over ? "· Límite superado" : ""}</span>
            </div>
            <div class="report-row-right">
              <strong class="text-danger">${escapeHtml(formatPositiveCurrency(c.balance, settings.currency_code))}</strong>
              <button type="button" class="btn btn-outline btn-sm" data-wa-client="${escapeHtml(c.id)}" title="Cobrar por WhatsApp">
                ${icon("message-square")}
              </button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  $("modalReports").classList.remove("hidden");
}

function openSettingsModal() {
  $("settingStoreName").value = settings.store_name || "Mi Bodega";
  $("settingCurrency").value = settings.currency_code || "PEN";
  $("settingCreditLimit").value = String(settings.credit_limit || 200);
  $("settingOverdueDays").value = String(settings.overdue_days || 15);
  $("settingPaymentPhone").value = settings.yape_phone || "";
  const thumb = $("qrThumbnailPreview");
  if (settings.yape_qr_image) {
    thumb.innerHTML = `<img src="${escapeHtml(settings.yape_qr_image)}" class="qr-thumb" alt="Vista previa de QR">`;
  } else {
    thumb.innerHTML = "";
  }
  $("modalSettings").classList.remove("hidden");
}

function bindEvents() {
  $("clientsList").addEventListener("click", async (e) => {
    if (e.target.closest("#btnLoadDemoList")) {
      await loadDemoDatabase();
      await refreshState("demo-3");
      showToast("Bodega demo cargada (5 clientes)");
      return;
    }
    const row = e.target.closest("[data-client-id]");
    if (row) await selectClient(row.dataset.clientId);
  });

  $("filterChipsRow").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-filter]");
    if (!chip) return;
    activeFilter = chip.dataset.filter;
    renderFilterCounts();
    renderClientsList();
  });

  $("searchInput").addEventListener("keydown", async (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const val = $("searchInput").value.trim();
      if (val) await executeCommandConsole(val);
    }
  });

  $("searchInput").addEventListener("input", () => renderClientsList());

  $("btnHelpTooltip").addEventListener("click", (e) => {
    e.stopPropagation();
    $("commandGuide").classList.toggle("hidden");
  });

  document.addEventListener("click", (e) => {
    const guide = $("commandGuide");
    if (!guide.classList.contains("hidden") && !guide.contains(e.target) && !e.target.closest("#btnHelpTooltip")) {
      guide.classList.add("hidden");
    }
  });

  $("btnLoadDemoEmpty").addEventListener("click", async () => {
    await loadDemoDatabase();
    await refreshState("demo-3");
    showToast("Bodega demo cargada (5 clientes)");
  });

  $("btnAddFirstClient").addEventListener("click", () => openClientModal());
  $("btnOpenAddClient").addEventListener("click", () => openClientModal());
  $("btnCloseAddClient").addEventListener("click", () => $("modalAddClient").classList.add("hidden"));
  $("btnCancelAddClient").addEventListener("click", () => $("modalAddClient").classList.add("hidden"));

  $("btnEditClient").addEventListener("click", () => {
    const client = clientsCache.find((c) => c.id === activeClientId);
    if (client) openClientModal(client);
  });

  $("addClientForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const editId = $("editClientId").value.trim();
    const name = $("newClientName").value.trim();
    const phone = $("newClientPhone").value.trim();
    const limit = parseFloat($("newClientLimit").value) || settings.credit_limit;
    if (!name) return;

    if (editId) {
      const existing = clientsCache.find((c) => c.id === editId);
      if (!existing) return;
      await ClientRepository.save({ ...existing, name, phone, creditLimit: limit });
      $("modalAddClient").classList.add("hidden");
      await refreshState(editId);
      showToast("Cliente actualizado");
      return;
    }

    const dup = clientsCache.find((c) => c.name.toLowerCase() === name.toLowerCase());
    if (dup) {
      $("modalAddClient").classList.add("hidden");
      await selectClient(dup.id);
      showToast(`"${name}" ya existe`);
      return;
    }

    const initVal = parseFloat($("newClientInitialBalance").value) || 0;
    const initType = $("newClientInitialType").value;
    const nextNum = clientsCache.reduce((m, c) => Math.max(m, parseInt(c.code, 10) || 0), 0) + 1;
    let newClient = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      phone,
      balance: 0,
      creditLimit: limit,
      code: String(nextNum).padStart(3, "0"),
      history: [],
      lastActivity: "Sin movimientos",
      lastActivityAt: new Date().toISOString()
    };

    if (initVal > 0) {
      newClient = addTransaction(newClient, {
        type: initType,
        amount: initVal,
        concept: initType === "debt" ? "Saldo inicial (Fiado)" : "Saldo inicial (Abono)",
        createdBy: settings.active_seller || "Caja"
      }).client;
    }

    await ClientRepository.save(newClient);
    $("modalAddClient").classList.add("hidden");
    await refreshState(newClient.id);
    showToast(`Cliente "${name}" creado`);
  });

  document.querySelectorAll(".amount-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const curr = parseFloat($("transAmount").value) || 0;
      $("transAmount").value = (curr + parseFloat(chip.dataset.amt)).toFixed(2);
      $("transAmount").focus();
    });
  });

  $("btnRegisterPay").addEventListener("click", () => handleFormTransaction("pay"));
  $("btnRegisterDebt").addEventListener("click", () => handleFormTransaction("debt"));

  $("historyList").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-del-tx]");
    if (!btn || !activeClientId) return;
    const client = clientsCache.find((c) => c.id === activeClientId);
    if (!client) return;
    const previous = structuredClone(client);
    const { removed, client: updated } = deleteTransaction(client, btn.dataset.delTx);
    if (!removed) return;
    await ClientRepository.save(updated);
    await refreshState(updated.id);
    showToast("Movimiento eliminado", async () => {
      await ClientRepository.save(previous);
      await refreshState(previous.id);
      showToast("Movimiento restaurado");
    });
  });

  $("btnClearHistory").addEventListener("click", () => {
    const client = clientsCache.find((c) => c.id === activeClientId);
    if (!client) return;
    openConfirmAction(
      "Borrar historial",
      `¿Vaciar los movimientos de ${client.name} y dejar su saldo en 0?`,
      async () => {
        const previous = structuredClone(client);
        await ClientRepository.save({ ...client, history: [], balance: 0, lastActivity: "Historial reiniciado" });
        await refreshState(client.id);
        showToast("Historial borrado", async () => {
          await ClientRepository.save(previous);
          await refreshState(previous.id);
        });
      },
      "Sí, vaciar"
    );
  });

  $("btnDeleteClient").addEventListener("click", () => {
    const client = clientsCache.find((c) => c.id === activeClientId);
    if (!client) return;
    openConfirmAction(
      "Eliminar cliente",
      `¿Eliminar a ${client.name} y todo su historial?`,
      async () => {
        const previous = structuredClone(client);
        await ClientRepository.delete(client.id);
        await refreshState(null);
        showToast(`"${client.name}" eliminado`, async () => {
          await ClientRepository.save(previous);
          await refreshState(previous.id);
        });
      },
      "Sí, eliminar"
    );
  });

  $("btnUndoAction").addEventListener("click", async () => {
    if (undoSnapshot) {
      const fn = undoSnapshot;
      undoSnapshot = null;
      $("toastUndo").classList.add("hidden");
      await fn();
    }
  });

  $("btnShareReceipt").addEventListener("click", () => {
    const client = clientsCache.find((c) => c.id === activeClientId);
    if (!client) return;
    $("chkAnonymizeReceipt").checked = false;
    renderShareReceipt(client);
    $("modalShareReceipt").classList.remove("hidden");
  });

  $("chkAnonymizeReceipt").addEventListener("change", () => {
    const client = clientsCache.find((c) => c.id === activeClientId);
    if (client) renderShareReceipt(client);
  });

  $("btnShareWhatsApp").addEventListener("click", () => {
    const client = clientsCache.find((c) => c.id === activeClientId);
    if (!client) return;
    const msg = buildWhatsAppMessage(client, {
      storeName: settings.store_name,
      currencyCode: settings.currency_code,
      paymentPhone: settings.yape_phone,
      anonymize: $("chkAnonymizeReceipt").checked
    });
    const cleanPhone = String(client.phone || "").replace(/[^\d]/g, "");
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  });

  $("btnCopyReceiptText").addEventListener("click", async () => {
    const client = clientsCache.find((c) => c.id === activeClientId);
    if (!client) return;
    const msg = buildWhatsAppMessage(client, {
      storeName: settings.store_name,
      currencyCode: settings.currency_code,
      paymentPhone: settings.yape_phone,
      anonymize: $("chkAnonymizeReceipt").checked
    });
    await navigator.clipboard.writeText(msg);
    showToast("Resumen copiado");
  });

  $("btnPrintReceipt").addEventListener("click", () => window.print());
  $("btnCloseShareReceipt").addEventListener("click", () => $("modalShareReceipt").classList.add("hidden"));

  $("btnOpenReports").addEventListener("click", openReportsModal);
  $("btnCloseReports").addEventListener("click", () => $("modalReports").classList.add("hidden"));

  $("reportListContainer").addEventListener("click", async (e) => {
    const openTarget = e.target.closest("[data-open-client]");
    if (openTarget) {
      $("modalReports").classList.add("hidden");
      await selectClient(openTarget.dataset.openClient);
      return;
    }
    const waTarget = e.target.closest("[data-wa-client]");
    if (waTarget) {
      const client = clientsCache.find((c) => c.id === waTarget.dataset.waClient);
      if (!client) return;
      const msg = buildWhatsAppMessage(client, {
        storeName: settings.store_name,
        currencyCode: settings.currency_code,
        paymentPhone: settings.yape_phone
      });
      const cleanPhone = String(client.phone || "").replace(/[^\d]/g, "");
      const url = cleanPhone
        ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`
        : `https://wa.me/?text=${encodeURIComponent(msg)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    }
  });

  $("btnCopyCollectionSummary").addEventListener("click", async () => {
    const debtors = clientsCache.filter((c) => c.balance < 0);
    const summaryText = buildCollectionSummary(debtors, {
      storeName: settings.store_name,
      currencyCode: settings.currency_code,
      overdueDays: settings.overdue_days
    });
    await navigator.clipboard.writeText(summaryText);
    showToast("Resumen de cobro copiado");
  });

  const handleExportCsv = () => {
    const csv = buildClientsCsv(clientsCache, settings.currency_code);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(`libreta-clientes-${stamp}.csv`, csv, "text/csv;charset=utf-8");
    showToast("CSV exportado");
  };

  $("btnExportCsvReport").addEventListener("click", handleExportCsv);
  $("btnExportCsvSettings").addEventListener("click", handleExportCsv);

  $("btnOpenSettings").addEventListener("click", openSettingsModal);
  $("btnCloseSettings").addEventListener("click", () => $("modalSettings").classList.add("hidden"));

  $("settingQrFile").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      await SettingsRepository.set("yape_qr_image", reader.result);
      settings.yape_qr_image = reader.result;
      $("qrThumbnailPreview").innerHTML = `<img src="${escapeHtml(reader.result)}" class="qr-thumb" alt="Vista previa de QR">`;
      showToast("QR guardado localmente");
    };
    reader.readAsDataURL(file);
  });

  $("btnClearQr").addEventListener("click", async () => {
    await SettingsRepository.set("yape_qr_image", "");
    settings.yape_qr_image = "";
    $("qrThumbnailPreview").innerHTML = "";
    $("settingQrFile").value = "";
    showToast("QR eliminado");
  });

  $("settingsForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    await SettingsRepository.set("store_name", $("settingStoreName").value.trim() || "Mi Bodega");
    await SettingsRepository.set("currency_code", $("settingCurrency").value || "PEN");
    await SettingsRepository.set("credit_limit", Math.max(1, parseFloat($("settingCreditLimit").value) || 200));
    await SettingsRepository.set("overdue_days", Math.max(1, parseInt($("settingOverdueDays").value, 10) || 15));
    await SettingsRepository.set("yape_phone", $("settingPaymentPhone").value.trim());
    $("modalSettings").classList.add("hidden");
    await refreshState(activeClientId);
    showToast("Ajustes guardados");
  });

  $("btnExportBackup").addEventListener("click", async () => {
    const json = await exportDatabaseBackup();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(`libreta-respaldo-${stamp}.json`, json, "application/json");
    showToast("Respaldo JSON descargado");
  });

  $("btnImportBackupFile").addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importDatabaseBackup(text);
      $("modalSettings").classList.add("hidden");
      await refreshState(null);
      showToast("Copia restaurada");
    } catch (err) {
      showToast(err.message || "Error al restaurar copia");
    } finally {
      e.target.value = "";
    }
  });

  $("btnLoadDemoSettings").addEventListener("click", async () => {
    await loadDemoDatabase();
    $("modalSettings").classList.add("hidden");
    await refreshState("demo-3");
    showToast("Bodega demo cargada (5 clientes)");
  });

  $("btnClearAllDb").addEventListener("click", () => {
    $("modalSettings").classList.add("hidden");
    openConfirmAction(
      "Vaciar cuaderno",
      "¿Eliminar todos los clientes y movimientos de este navegador?",
      async () => {
        await ClientRepository.clearAll();
        await refreshState(null);
        showToast("Cuaderno vaciado");
      },
      "Sí, vaciar todo"
    );
  });

  $("btnCloseConfirmTx").addEventListener("click", () => $("modalConfirmTx").classList.add("hidden"));
  $("btnCancelTx").addEventListener("click", () => $("modalConfirmTx").classList.add("hidden"));
  $("btnCloseConfirmAction").addEventListener("click", () => $("modalConfirmAction").classList.add("hidden"));
  $("btnCancelConfirmAction").addEventListener("click", () => $("modalConfirmAction").classList.add("hidden"));
  $("btnApproveConfirmAction").addEventListener("click", async () => {
    const fn = pendingConfirmFn;
    pendingConfirmFn = null;
    $("modalConfirmAction").classList.add("hidden");
    if (fn) await fn();
  });
  $("btnCloseAmbiguity").addEventListener("click", () => $("modalAmbiguity").classList.add("hidden"));

  const showMobileList = () => {
    $("sidebarPanel").classList.remove("mobile-hidden");
    $("detailPanel").classList.remove("mobile-visible");
    $("tabClients").classList.add("active");
    $("tabDetail").classList.remove("active");
  };

  $("btnBackToList").addEventListener("click", showMobileList);
  $("btnMobileBackToList1").addEventListener("click", showMobileList);
  $("tabClients").addEventListener("click", showMobileList);
  $("tabDetail").addEventListener("click", () => {
    $("sidebarPanel").classList.add("mobile-hidden");
    $("detailPanel").classList.add("mobile-visible");
    $("tabClients").classList.remove("active");
    $("tabDetail").classList.add("active");
  });

  document.addEventListener("keydown", async (e) => {
    const tag = document.activeElement?.tagName;
    if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
      e.preventDefault();
      $("searchInput").focus();
      return;
    }
    if (e.key === "Escape") {
      closeAllModals();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && undoSnapshot && tag !== "INPUT") {
      e.preventDefault();
      const fn = undoSnapshot;
      undoSnapshot = null;
      $("toastUndo").classList.add("hidden");
      await fn();
    }
  });
}

export async function initUI() {
  hydrateIcons(document);
  bindEvents();
  await refreshState(null);
}
