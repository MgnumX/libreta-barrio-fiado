/**
 * LIBRETA: CUADERNO DE FIADO // USER INTERFACE MODULE
 * Handles DOM rendering, modal states, security PIN lockscreen,
 * command console routing, receipt sharing, reports, and 10s undo.
 */

import { ClientRepository, SettingsRepository, exportDatabaseBackup, importDatabaseBackup, seedMockDatabase } from './db.js';
import { parseCommandString, parseAmount, findMatchingClients, calculateSimilarityScore } from './parser.js';

// ==========================================================================
// STATE MANAGEMENT (LOCAL MEMORY CACHE & UNDO STACK)
// ==========================================================================
let clientsCache = [];
let activeClientId = null;
let activeSeller = "Papá";
let globalCreditLimit = 200;
let globalWarnThreshold = 50;
let pinEnabled = false;
let pinCode = ""; // Hashed with deviceSalt
let isLocked = false;
let deviceSalt = "";

// Helper to secure PIN codes with SHA-256 hashing
async function hashPin(pin, salt) {
  if (!pin) return "";
  const encoder = new TextEncoder();
  const data = encoder.encode(pin + salt);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// Undo Stack for last action undoing
let undoTimeoutId = null;
let undoActionData = null; // { type: 'transaction'|'delete'|'clear', clientBefore: Object, clientAfter: Object, actionId: String }
const UNDO_DURATION = 10000; // 10 seconds

// ==========================================================================
// DOM ELEMENTS SELECTOR CACHE
// ==========================================================================
const DOM = {
  // Main Container
  appMainContainer: document.getElementById("appMainContainer"),
  
  // Headers & Global Metrics
  globalDebt: document.getElementById("globalDebt"),
  globalClientsCount: document.getElementById("globalClientsCount"),
  btnOpenBackup: document.getElementById('btnOpenBackup'),
  btnOpenReports: document.getElementById('btnOpenReports') || document.createElement('div'),
  
  // Sidebar & Search Command Console
  searchInput: document.getElementById("searchInput"),
  btnHelpTooltip: document.getElementById("btnHelpTooltip"),
  commandGuide: document.getElementById("commandGuide"),
  clientsList: document.getElementById("clientsList"),
  btnOpenAddClient: document.getElementById("btnOpenAddClient"),
  
  // Detail Panel
  emptyDetailState: document.getElementById("emptyDetailState"),
  activeDetailContainer: document.getElementById("activeDetailContainer"),
  clientAvatar: document.getElementById("clientAvatar"),
  clientName: document.getElementById("clientName"),
  clientLastActivity: document.getElementById("clientLastActivity"),
  clientBalance: document.getElementById("clientBalance"),
  clientLimitStatus: document.getElementById("clientLimitStatus"),
  balanceWidget: document.getElementById("balanceWidget"),
  balanceIndicator: document.getElementById("balanceIndicator"),
  creditAlertBanner: document.getElementById("creditAlertBanner"),
  activeSellerBadge: document.getElementById('activeSellerBadge') || document.createElement('div'),
  
  // Transaction Form
  transactionForm: document.getElementById("transactionForm"),
  transConcept: document.getElementById("transConcept"),
  transAmount: document.getElementById("transAmount"),
  btnRegisterPay: document.getElementById("btnRegisterPay"),
  btnRegisterDebt: document.getElementById("btnRegisterDebt"),
  btnClearHistory: document.getElementById("btnClearHistory"),
  historyList: document.getElementById("historyList"),
  
  // Detail Actions
  btnShareReceipt: document.getElementById("btnShareReceipt"),
  btnDeleteClient: document.getElementById("btnDeleteClient"),
  
  // Mobile Nav Tab Toggles
  tabClients: document.getElementById("tabClients"),
  tabReports: document.getElementById('tabReports') || document.createElement('div'),
  tabDetail: document.getElementById("tabDetail"),
  tabSettings: document.getElementById('tabSettings') || document.createElement('div'),
  workspaceGrid: document.querySelector(".workspace-grid"),
  btnBackToList: document.getElementById("btnBackToList"),
  btnMobileBackToList1: document.getElementById("btnMobileBackToList1"),
  
  // MODALS
  // PIN lockscreen
  pinLockscreen: document.getElementById('pinLockscreen') || document.createElement('div'),
  pinDigits: [],
  btnKeypadClear: document.getElementById('btnKeypadClear') || document.createElement('div'),
  btnKeypadUnlock: document.getElementById('btnKeypadUnlock') || document.createElement('div'),
  pinErrorMsg: document.getElementById('pinErrorMsg') || document.createElement('div'),
  
  // Add Client
  modalAddClient: document.getElementById("modalAddClient"),
  btnCloseAddClient: document.getElementById("btnCloseAddClient"),
  addClientForm: document.getElementById("addClientForm"),
  newClientName: document.getElementById("newClientName"),
  newClientPhone: document.getElementById("newClientPhone"),
  newClientLimit: document.getElementById("newClientLimit"),
  newClientInitialBalance: document.getElementById("newClientInitialBalance"),
  newClientInitialType: document.getElementById("newClientInitialType"),
  
  // Ambiguity Resolver
  modalAmbiguityResolver: document.getElementById("modalAmbiguityResolver"),
  btnCloseAmbiguityResolver: document.getElementById("btnCloseAmbiguityResolver"),
  ambiguityMatchesList: document.getElementById("ambiguityMatchesList"),
  
  // High Value Confirmation
  modalConfirmTransaction: document.getElementById("modalConfirmTransaction"),
  btnCloseConfirmTransaction: document.getElementById("btnCloseConfirmTransaction"),
  confirmTxAmount: document.getElementById("confirmTxAmount"),
  confirmTxClientName: document.getElementById("confirmTxClientName"),
  confirmTxConcept: document.getElementById("confirmTxConcept"),
  btnCancelTx: document.getElementById("btnCancelTx"),
  btnApproveTx: document.getElementById("btnApproveTx"),
  
  // Share Receipt
  modalShareReceipt: document.getElementById("modalShareReceipt"),
  btnCloseShareReceipt: document.getElementById("btnCloseShareReceipt"),
  receiptDate: document.getElementById("receiptDate"),
  receiptClientName: document.getElementById("receiptClientName"),
  receiptStatusSummary: document.getElementById("receiptStatusSummary"),
  receiptTotalDue: document.getElementById("receiptTotalDue"),
  qrContainer: document.getElementById("qrContainer"),
  qrCodeGraphic: document.getElementById("qrCodeGraphic"),
  receiptPaymentInstructions: document.getElementById("receiptPaymentInstructions"),
  chkAnonymizeReceipt: document.getElementById("chkAnonymizeReceipt"),
  btnShareWhatsApp: document.getElementById("btnShareWhatsApp"),
  btnCopyReceiptText: document.getElementById("btnCopyReceiptText"),
  
  // App Settings
  modalSettings: document.getElementById("modalSettings"),
  btnCloseSettings: document.getElementById("btnCloseSettings"),
  chkEnablePin: document.getElementById('chkEnablePin') || document.createElement('div'),
  pinInputGroup: document.getElementById('pinInputGroup') || document.createElement('div'),
  setupPinCode: document.getElementById('setupPinCode') || document.createElement('div'),
  selectActiveSeller: document.getElementById('selectActiveSeller') || document.createElement('div'),
  btnEditSellers: document.getElementById('btnEditSellers') || document.createElement('div'),
  setupDefaultLimit: document.getElementById('setupDefaultLimit') || document.createElement('div'),
  setupWarnThreshold: document.getElementById('setupWarnThreshold') || document.createElement('div'),
  setupPaymentPhone: document.getElementById('setupPaymentPhone') || document.createElement('div'),
  setupQrFile: document.getElementById('setupQrFile') || document.createElement('div'),
  qrThumbnailPreview: document.getElementById('qrThumbnailPreview') || document.createElement('div'),
  btnClearQr: document.getElementById('btnClearQr') || document.createElement('div'),
  btnExportBackup: document.getElementById("btnExportBackup"),
  btnImportBackupFile: document.getElementById("btnImportBackupFile"),
  
  // Reports
  modalReports: document.getElementById('modalReports') || document.createElement('div'),
  btnCloseReports: document.getElementById('btnCloseReports') || document.createElement('div'),
  reportTotalOutstanding: document.getElementById('reportTotalOutstanding') || document.createElement('div'),
  reportDebtorsCount: document.getElementById('reportDebtorsCount') || document.createElement('div'),
  reportListContainer: document.getElementById('reportListContainer') || document.createElement('div'),
  
  // Undo Toast
  toastUndo: document.getElementById("toastUndo"),
  toastMessage: document.getElementById("toastMessage"),
  btnUndoAction: document.getElementById("btnUndoAction"),
  toastProgressBar: document.getElementById("toastProgressBar")
};

// Shows a temporary premium toast notification without Undo action
export function showToastNotification(msg) {
  if (undoTimeoutId) {
    clearTimeout(undoTimeoutId);
    undoTimeoutId = null;
  }
  DOM.toastMessage.textContent = msg;
  DOM.btnUndoAction.classList.add("hidden");
  DOM.toastUndo.classList.remove("hidden");
  
  DOM.toastProgressBar.style.transition = 'none';
  DOM.toastProgressBar.style.width = '100%';
  
  setTimeout(() => {
    DOM.toastProgressBar.style.transition = 'width 4000ms linear';
    DOM.toastProgressBar.style.width = '0%';
  }, 50);

  undoTimeoutId = setTimeout(() => {
    DOM.toastUndo.classList.add("hidden");
    DOM.btnUndoAction.classList.remove("hidden");
    undoTimeoutId = null;
  }, 4000);
}

// Migrates legacy localStorage data to IndexedDB
async function migrateLocalStorageToIndexedDB() {
  let migrated = false;
  let legacyClients = null;

  const oldKeys = ["clients", "libreta_clients"];
  for (const key of oldKeys) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          legacyClients = parsed;
          localStorage.removeItem(key);
          migrated = true;
          break;
        }
      }
    } catch (err) {
      console.error("Error reading old key: " + key, err);
    }
  }

  // Migrate legacy PIN if any
  const legacyPinKeys = ["pin", "app_pin", "libreta_pin"];
  for (const pKey of legacyPinKeys) {
    const rawPin = localStorage.getItem(pKey);
    if (rawPin && rawPin.length === 4 && /^\d+$/.test(rawPin)) {
      await SettingsRepository.set("app_pin", rawPin);
      await SettingsRepository.set("pin_enabled", true);
      localStorage.removeItem(pKey);
      migrated = true;
    }
  }

  if (migrated && legacyClients) {
    console.log(`Migrating ${legacyClients.length} clients from localStorage...`);
    for (const [idx, oldClient] of legacyClients.entries()) {
      const name = oldClient.name || "Cliente Sin Nombre";
      const phone = oldClient.phone || "";
      const balance = parseFloat(oldClient.balance) || 0;
      const limit = parseFloat(oldClient.creditLimit) || parseFloat(oldClient.limit) || globalCreditLimit;
      
      const history = Array.isArray(oldClient.history) ? oldClient.history.map((tx, txIdx) => {
        const txAmount = Math.abs(parseFloat(tx.amount || tx.value || 0));
        let txType = tx.type;
        if (!txType) {
          txType = (parseFloat(tx.amount || 0) < 0 || tx.concept?.toLowerCase().includes("deuda") || tx.concept?.toLowerCase().includes("fiado") ? "debt" : "pay");
        }
        return {
          id: tx.id || `tx-migrated-${Date.now()}-${idx}-${txIdx}`,
          type: txType,
          amount: txAmount,
          concept: tx.concept || tx.detail || (txType === "debt" ? "Compra al fiado" : "Abono cuenta"),
          date: tx.date || new Date().toLocaleString("es-PE"),
          createdBy: tx.createdBy || tx.seller || "Sistema"
        };
      }) : [];

      const id = oldClient.id || `c-migrated-${Date.now()}-${idx}-${Math.random().toString(36).substr(2, 4)}`;
      const code = oldClient.code || String(idx + 1).padStart(3, '0');

      const clientData = {
        id,
        name,
        phone,
        balance,
        creditLimit: limit,
        history,
        lastActivity: oldClient.lastActivity || new Date().toLocaleString("es-PE"),
        code
      };

      await ClientRepository.save(clientData);
    }
    
    // Refresh clients list in local memory
    await refreshClientsCache();
    
    // Show toast "Tus cuentas fueron respaldadas en el nuevo sistema"
    setTimeout(() => {
      showToastNotification("Tus cuentas fueron respaldadas en el nuevo sistema");
    }, 1000);
  }
}

// ==========================================================================
// CORE UI INITIALIZATION & LOAD
// ==========================================================================
export async function initUI() {
  // 0. Migrate data from localStorage
  await migrateLocalStorageToIndexedDB();

  // 1. Seed or Load Initial Clients Cache
  // await seedMockDatabase(); // Disabled for clean slate during real-world pilot tests
  await refreshClientsCache();

  // Ensure every client has a code
  let cacheModified = false;
  for (const client of clientsCache) {
    if (!client.code) {
      const maxCodeNum = clientsCache.reduce((max, c) => {
        const num = parseInt(c.code, 10);
        return (!isNaN(num) && num > max) ? num : max;
      }, 0);
      client.code = String(maxCodeNum + 1).padStart(3, '0');
      await ClientRepository.save(client);
      cacheModified = true;
    }
  }
  if (cacheModified) {
    await refreshClientsCache();
  }

  // 2. Load App Configuration settings
  await loadAppSettings();

  // 3. Initialize PIN security Lockscreen if needed
  setupSecurityPINLock();

  // 4. Bind Events handlers
  bindEventHandlers();

  // 5. Update initial layout & stats
  updateGlobalMetrics();
  renderClientsList();
  
  // Set default limit in client creation modal
  DOM.newClientLimit.value = globalCreditLimit;
  
  // Render Lucide icons globally
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

// Loads local cache variables from SettingsRepository
async function loadAppSettings() {
  deviceSalt = await SettingsRepository.get("device_salt", "");
  if (!deviceSalt) {
    deviceSalt = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2) + Date.now().toString(36);
    await SettingsRepository.set("device_salt", deviceSalt);
  }

  pinEnabled = await SettingsRepository.get("pin_enabled", false);
  pinCode = await SettingsRepository.get("app_pin", "");

  // Auto-migrate legacy 4-digit plaintext PIN to SHA-256 hash
  if (pinEnabled && pinCode && pinCode.length === 4 && /^\d+$/.test(pinCode)) {
    const hashed = await hashPin(pinCode, deviceSalt);
    await SettingsRepository.set("app_pin", hashed);
    pinCode = hashed;
  }

  activeSeller = await SettingsRepository.get("active_seller", "Papá");
  globalCreditLimit = await SettingsRepository.get("credit_limit", 200);
  globalWarnThreshold = await SettingsRepository.get("warning_threshold", 50);

  // Sync state values with settings panel controls
  DOM.chkEnablePin.checked = pinEnabled;
  if (pinEnabled) {
    DOM.pinInputGroup.classList.remove("hidden");
    DOM.setupPinCode.value = "••••";
  } else {
    DOM.setupPinCode.value = "";
  }
  DOM.selectActiveSeller.value = activeSeller;
  DOM.activeSellerBadge.textContent = activeSeller;
  DOM.setupDefaultLimit.value = globalCreditLimit;
  DOM.setupWarnThreshold.value = globalWarnThreshold;

  const yapePhone = await SettingsRepository.get("yape_phone", "");
  DOM.setupPaymentPhone.value = yapePhone;

  const yapeQr = await SettingsRepository.get("yape_qr_image", "");
  if (yapeQr) {
    DOM.qrThumbnailPreview.classList.remove("hidden");
  } else {
    DOM.qrThumbnailPreview.classList.add("hidden");
  }
}

// Refreshes the local memory cache from IndexedDB
async function refreshClientsCache() {
  clientsCache = await ClientRepository.getAll();
}

// Updates totals and metrics on header bar
function updateGlobalMetrics() {
  let totalDebt = 0;
  let activeCount = clientsCache.length;

  clientsCache.forEach(c => {
    if (c.balance < 0) totalDebt += Math.abs(c.balance);
  });

  DOM.globalDebt.textContent = formatCurrency(totalDebt);
  DOM.globalClientsCount.textContent = activeCount;
}

// Formatting function
function formatCurrency(val) {
  return "S/ " + parseFloat(val).toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getAvatarLetters(name) {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase();
}

// ==========================================================================
// RENDER CLIENT LIST SIDEBAR
// ==========================================================================
function renderClientsList(filterQuery = "") {
  DOM.clientsList.innerHTML = "";
  const query = filterQuery.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

  const filtered = clientsCache.filter(c => {
    const normalizedName = c.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return normalizedName.includes(query);
  });

  if (filtered.length === 0) {
    DOM.clientsList.innerHTML = `
      <div class="empty-state">
        <i data-lucide="search" class="empty-icon"></i>
        <p>No se encontraron resultados.</p>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  // Sort by balance (outstanding debtors first), then alphabetically
  filtered.sort((a, b) => {
    if (a.balance < 0 && b.balance >= 0) return -1;
    if (b.balance < 0 && a.balance >= 0) return 1;
    if (a.balance < 0 && b.balance < 0) return a.balance - b.balance; // larger debt first
    return a.name.localeCompare(b.name);
  });

  filtered.forEach(c => {
    const isSelected = c.id === activeClientId;
    let balanceClass = "neutral";
    let badgeText = "S/ 0.00";

    if (c.balance < 0) {
      balanceClass = "debt";
      badgeText = formatCurrency(Math.abs(c.balance));
    } else if (c.balance > 0) {
      balanceClass = "credit";
      badgeText = "+" + formatCurrency(c.balance);
    }

    const isOverLimit = c.balance < 0 && Math.abs(c.balance) > c.creditLimit;

    const row = document.createElement("div");
    row.className = `client-row ${isSelected ? "active" : ""} ${isOverLimit ? "debt-warning-row" : ""}`;
    row.dataset.id = c.id;
    row.innerHTML = `
      <div class="client-row-left">
        <div class="row-avatar ${c.balance < 0 ? "has-debt" : c.balance > 0 ? "has-credit" : ""} ${isOverLimit ? "critical" : ""}">
          ${getAvatarLetters(c.name)}
        </div>
        <div class="row-info">
          <h4 class="client-row-name">${c.name} ${isOverLimit ? '<i data-lucide="alert-triangle" class="row-alert-icon"></i>' : ''}</h4>
          <p>${c.phone || "Sin celular"}</p>
        </div>
      </div>
      <div class="client-row-right">
        <span class="row-balance-badge ${balanceClass}">${badgeText}</span>
      </div>
    `;

    row.addEventListener("click", () => {
      selectClient(c.id);
    });

    DOM.clientsList.appendChild(row);
  });

  if (window.lucide) window.lucide.createIcons();
}

// Selects client and loads its ledger details view
async function selectClient(id) {
  activeClientId = id;
  const client = clientsCache.find(c => c.id === id);
  if (!client) return;

  // Toggle selection styling in sidebar
  document.querySelectorAll(".client-row").forEach(row => {
    row.classList.toggle("active", row.dataset.id === id);
  });

  // Toggle view panels
  DOM.emptyDetailState.classList.add("hidden");
  DOM.activeDetailContainer.classList.remove("hidden");

  // Load client metadata
  DOM.clientName.textContent = client.name;
  DOM.clientAvatar.textContent = getAvatarLetters(client.name);
  DOM.clientLastActivity.textContent = client.history.length > 0
    ? `Último movimiento: ${client.lastActivity}`
    : "Sin movimientos registrados";

  // Check Limit Banner
  const creditLimit = client.creditLimit || globalCreditLimit;
  DOM.clientLimitStatus.textContent = `Límite fiado: ${formatCurrency(creditLimit)}`;

  if (client.balance < 0 && Math.abs(client.balance) > creditLimit) {
    DOM.creditAlertBanner.classList.remove("hidden");
    DOM.creditAlertBanner.querySelector("span").innerHTML = `<strong>¡Límite superado!</strong> Debe ${formatCurrency(Math.abs(client.balance))} de un límite de ${formatCurrency(creditLimit)}.`;
  } else {
    DOM.creditAlertBanner.classList.add("hidden");
  }

  // Update balance card color status
  updateBalanceWidget(client.balance, creditLimit);

  // Render ledger list
  renderTransactionHistory(client.history);

  // Focus concept input on desktop
  if (window.innerWidth > 768) {
    DOM.transConcept.focus();
  } else {
    // Switch nav tab on mobile view
    DOM.tabDetail.classList.add("active");
    DOM.tabClients.classList.remove("active");
    DOM.workspaceGrid.classList.add("show-detail");
  }
}

function updateBalanceWidget(balance, limit) {
  DOM.balanceWidget.className = "balance-widget shadow-sm";
  
  if (balance < 0) {
    const isOverLimit = Math.abs(balance) > limit;
    DOM.balanceWidget.classList.add(isOverLimit ? "debt-critical-active" : "debt-active");
    DOM.clientBalance.textContent = formatCurrency(Math.abs(balance));
    DOM.balanceIndicator.innerHTML = isOverLimit 
      ? '<i data-lucide="alert-octagon" class="indicator-icon"></i>' 
      : '<i data-lucide="alert-triangle" class="indicator-icon"></i>';
  } else if (balance > 0) {
    DOM.balanceWidget.classList.add("credit-active");
    DOM.clientBalance.textContent = "+" + formatCurrency(balance);
    DOM.balanceIndicator.innerHTML = '<i data-lucide="arrow-down-left" class="indicator-icon"></i>';
  } else {
    DOM.clientBalance.textContent = formatCurrency(0);
    DOM.balanceIndicator.innerHTML = '<i data-lucide="check-circle" class="indicator-icon"></i>';
  }

  if (window.lucide) window.lucide.createIcons();
}

function renderTransactionHistory(history) {
  DOM.historyList.innerHTML = "";

  if (!history || history.length === 0) {
    DOM.historyList.innerHTML = `
      <div class="empty-state" style="padding: 1.5rem 0;">
        <p class="text-muted" style="font-size: 0.85rem;">No hay deudas o pagos registrados.</p>
      </div>
    `;
    return;
  }

  const sorted = [...history].reverse();

  sorted.forEach(item => {
    const div = document.createElement("div");
    div.className = "history-item";
    
    const typeClass = item.type === "debt" ? "debt" : "pay";
    const typeSign = item.type === "debt" ? "-" : "+";
    
    div.innerHTML = `
      <div class="history-item-left">
        <span class="history-concept">${item.concept}</span>
        <span class="history-date">${item.date} <span class="audit-badge">• Atendido por ${item.createdBy || 'Sistema'}</span></span>
      </div>
      <span class="history-value ${typeClass}">${typeSign}${formatCurrency(item.amount)}</span>
    `;
    
    DOM.historyList.appendChild(div);
  });
}

// ==========================================================================
// TRANSACTIONS REGISTRATION & CONFIRMATIONS
// ==========================================================================
async function handleTransactionRegister(type, amount, concept) {
  if (!activeClientId) return;
  const client = clientsCache.find(c => c.id === activeClientId);
  if (!client) return;

  const parsedAmount = Math.abs(parseFloat(amount));
  if (isNaN(parsedAmount) || parsedAmount <= 0) return;

  // P1 Fix: Check warning threshold config
  if (parsedAmount >= globalWarnThreshold) {
    // Show High-Value modal for review
    showHighValueConfirmationModal(type, parsedAmount, concept, client);
  } else {
    // Proceed immediately
    await executeTransaction(type, parsedAmount, concept, client);
  }
}

function showHighValueConfirmationModal(type, amount, concept, client) {
  DOM.confirmTxAmount.textContent = formatCurrency(amount);
  DOM.confirmTxClientName.textContent = client.name;
  DOM.confirmTxConcept.textContent = concept || (type === "debt" ? "Fiado directo" : "Abono rápido");
  
  DOM.modalConfirmTransaction.classList.remove("hidden");

  // Wire buttons inside confirmation
  const onApprove = async () => {
    DOM.modalConfirmTransaction.classList.add("hidden");
    cleanup();
    await executeTransaction(type, amount, concept, client);
  };

  const onCancel = () => {
    DOM.modalConfirmTransaction.classList.add("hidden");
    cleanup();
  };

  const cleanup = () => {
    DOM.btnApproveTx.removeEventListener("click", onApprove);
    DOM.btnCancelTx.removeEventListener("click", onCancel);
  };

  DOM.btnApproveTx.addEventListener("click", onApprove);
  DOM.btnCancelTx.addEventListener("click", onCancel);
}

// Commits the transaction to IndexedDB, caches, and triggers UI updates
async function executeTransaction(type, amount, concept, client) {
  // Capture prior state for undoing
  const previousClientState = JSON.parse(JSON.stringify(client));

  // Modify client balance
  if (type === "debt") {
    client.balance -= amount;
  } else {
    client.balance += amount;
  }

  const dateStr = new Date().toLocaleString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

  const txItem = {
    id: "tx-" + Date.now() + Math.random().toString(36).substr(2, 4),
    type: type,
    amount: amount,
    concept: concept || (type === "debt" ? "Compra al fiado" : "Abono cuenta"),
    date: dateStr,
    createdBy: activeSeller
  };

  client.history.push(txItem);
  client.lastActivity = dateStr;

  // Save in Database
  await ClientRepository.save(client);
  await refreshClientsCache();

  // Update displays
  updateGlobalMetrics();
  renderClientsList();
  selectClient(client.id);

  // Trigger undo toast
  showUndoToast({
    type: 'transaction',
    clientBefore: previousClientState,
    clientAfter: JSON.parse(JSON.stringify(client)),
    message: `${type === 'debt' ? 'Deuda registrada' : 'Abono registrado'} para ${client.name}.`
  });
}

// Undo action stack triggers
function showUndoToast(undoData) {
  // Clear any active timeout
  if (undoTimeoutId) {
    clearTimeout(undoTimeoutId);
    DOM.toastUndo.classList.add("hidden");
  }

  undoActionData = undoData;
  DOM.toastMessage.textContent = undoData.message;
  DOM.btnUndoAction.classList.remove("hidden");
  DOM.toastUndo.classList.remove("hidden");

  // Animate progress bar reset
  DOM.toastProgressBar.style.transition = 'none';
  DOM.toastProgressBar.style.width = '100%';
  
  // Wait a tick for browser layout update then start transition countdown
  setTimeout(() => {
    DOM.toastProgressBar.style.transition = `width ${UNDO_DURATION}ms linear`;
    DOM.toastProgressBar.style.width = '0%';
  }, 50);

  // Set timeout to dismiss
  undoTimeoutId = setTimeout(() => {
    DOM.toastUndo.classList.add("hidden");
    undoActionData = null;
    undoTimeoutId = null;
  }, UNDO_DURATION);
}

async function performUndo() {
  if (!undoActionData) return;

  // Clear timeout
  if (undoTimeoutId) {
    clearTimeout(undoTimeoutId);
    undoTimeoutId = null;
  }
  DOM.toastUndo.classList.add("hidden");

  const data = undoActionData;
  undoActionData = null;

  try {
    if (data.type === 'transaction') {
      // Revert client state back to clientBefore
      await ClientRepository.save(data.clientBefore);
      await refreshClientsCache();
      
      updateGlobalMetrics();
      renderClientsList();
      
      // If currently looking at this client, reload it
      if (activeClientId === data.clientBefore.id) {
        selectClient(data.clientBefore.id);
      }
      flashMessageToast("Acción deshecha exitosamente");
    } else if (data.type === 'delete') {
      // Re-save deleted client
      await ClientRepository.save(data.clientBefore);
      await refreshClientsCache();
      
      updateGlobalMetrics();
      renderClientsList();
      selectClient(data.clientBefore.id);
      flashMessageToast("Cliente restaurado");
    } else if (data.type === 'clear') {
      // Restore history
      await ClientRepository.save(data.clientBefore);
      await refreshClientsCache();
      
      if (activeClientId === data.clientBefore.id) {
        selectClient(data.clientBefore.id);
      }
      flashMessageToast("Historial recuperado");
    }
  } catch (err) {
    console.error("Undo execution failed", err);
    alert("No se pudo deshacer la última acción.");
  }
}

function flashMessageToast(msg) {
  // Simple layout alert
  alert(msg);
}

// ==========================================================================
// COMMAND INTERPRETER LOGIC (TOKENIZER & FUZZY SELECTION)
// ==========================================================================
async function executeCommandConsole(inputVal) {
  const command = parseCommandString(inputVal);

  if (command.isClientCreate) {
    // Check duplicate first
    const cleanName = command.clientName.trim();
    const duplicate = clientsCache.find(c => c.name.toLowerCase() === cleanName.toLowerCase());
    if (duplicate) {
      alert(`El cliente "${cleanName}" ya está registrado.`);
      selectClient(duplicate.id);
      return;
    }

    // Add Client directly
    const dateStr = new Date().toLocaleString("es-PE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });

    const maxCodeNum = clientsCache.reduce((max, c) => {
      const num = parseInt(c.code, 10);
      return (!isNaN(num) && num > max) ? num : max;
    }, 0);
    const nextCode = String(maxCodeNum + 1).padStart(3, '0');

    const newClient = {
      id: "c-" + Date.now() + Math.random().toString(36).substr(2, 4),
      name: cleanName,
      phone: "",
      balance: 0,
      creditLimit: globalCreditLimit,
      history: [],
      lastActivity: dateStr,
      code: nextCode
    };

    await ClientRepository.save(newClient);
    await refreshClientsCache();
    updateGlobalMetrics();
    renderClientsList();
    selectClient(newClient.id);
    flashCommandConsoleInputSuccess();
    return;
  }

  if (command.isTransaction) {
    // Run fuzzy matches
    const matches = findMatchingClients(command.clientName, clientsCache);

    if (matches.length === 0) {
      alert(`No se encontró ningún cliente que coincida con "${command.clientName}".`);
      return;
    }

    // Calculate similarity score for each match
    const matchesWithScores = matches.map(client => {
      return {
        client,
        score: calculateSimilarityScore(command.clientName, client.name)
      };
    });

    // Sort descending by similarity score to guarantee correct certainty order
    matchesWithScores.sort((a, b) => b.score - a.score);

    // Check certainty criteria:
    // 1. Top score must be >= 0.90 (highly certain)
    // 2. Either it is the only match, OR the difference between top score and second score is >= 0.15 (no close collisions)
    const topMatch = matchesWithScores[0];
    const topScore = topMatch.score;
    const isCertain = topScore >= 0.90 && (
      matchesWithScores.length === 1 || 
      (topScore - matchesWithScores[1].score) >= 0.15
    );

    const sortedMatches = matchesWithScores.map(m => m.client);

    if (isCertain) {
      // Unique/Certain match: Proceed directly
      const client = topMatch.client;
      selectClient(client.id);
      
      const type = command.action === "-" ? "debt" : "pay";
      await handleTransactionRegister(type, command.amount, command.concept);
      flashCommandConsoleInputSuccess();
    } else {
      // Multiple or ambiguous matches: Trigger Ambiguity resolver modal
      showAmbiguityResolverModal(sortedMatches, command);
    }
    return;
  }
}

function showAmbiguityResolverModal(matches, command) {
  DOM.ambiguityMatchesList.innerHTML = "";
  DOM.modalAmbiguityResolver.classList.remove("hidden");

  matches.forEach(client => {
    const item = document.createElement("div");
    item.className = "ambiguity-match-item shadow-sm";
    
    let balText = "Al día";
    if (client.balance < 0) balText = `Debe ${formatCurrency(Math.abs(client.balance))}`;
    else if (client.balance > 0) balText = `Crédito ${formatCurrency(client.balance)}`;

    item.innerHTML = `
      <div class="match-info">
        <h5>${client.name}</h5>
        <small>${client.phone || "Sin número"} • ${balText}</small>
      </div>
      <button class="btn btn-primary btn-sm btn-select-match">Seleccionar</button>
    `;

    item.querySelector(".btn-select-match").addEventListener("click", async () => {
      DOM.modalAmbiguityResolver.classList.add("hidden");
      selectClient(client.id);
      
      const type = command.action === "-" ? "debt" : "pay";
      await handleTransactionRegister(type, command.amount, command.concept);
      flashCommandConsoleInputSuccess();
    });

    DOM.ambiguityMatchesList.appendChild(item);
  });
}

function flashCommandConsoleInputSuccess() {
  DOM.searchInput.classList.add("flash-success");
  DOM.searchInput.value = "";
  setTimeout(() => {
    DOM.searchInput.classList.remove("flash-success");
  }, 400);
}

// ==========================================================================
// SECURITY SCREEN (PIN KEYPAD PROTECTION)
// ==========================================================================
let currentPinInputBuffer = "";

function setupSecurityPINLock() {
  if (pinEnabled && pinCode) {
    isLocked = true;
    DOM.pinLockscreen.classList.remove("pin-lock-overlay-hidden");
    DOM.pinLockscreen.style.display = "flex";
    DOM.appMainContainer.style.filter = "blur(10px)";
    DOM.appMainContainer.style.pointerEvents = "none";
    resetPinKeypadDisplay();
  } else {
    isLocked = false;
    DOM.pinLockscreen.style.display = "none";
    DOM.appMainContainer.style.filter = "none";
    DOM.appMainContainer.style.pointerEvents = "auto";
  }
}

async function handlePinKeyPress(digit) {
  if (currentPinInputBuffer.length < 4) {
    currentPinInputBuffer += digit;
    updatePinDots();
  }
  
  if (currentPinInputBuffer.length === 4) {
    await verifyPINCode();
  }
}

function clearPinDigit() {
  if (currentPinInputBuffer.length > 0) {
    currentPinInputBuffer = currentPinInputBuffer.slice(0, -1);
    updatePinDots();
  }
  DOM.pinErrorMsg.classList.add("hidden");
}

function updatePinDots() {
  for (let i = 0; i < 4; i++) {
    if (i < currentPinInputBuffer.length) {
      DOM.pinDigits[i].classList.add("filled");
      DOM.pinDigits[i].value = "●";
    } else {
      DOM.pinDigits[i].classList.remove("filled");
      DOM.pinDigits[i].value = "";
    }
  }
}

async function verifyPINCode() {
  const hashedInput = await hashPin(currentPinInputBuffer, deviceSalt);
  if (hashedInput === pinCode) {
    // PIN correct
    isLocked = false;
    DOM.pinLockscreen.style.display = "none";
    DOM.appMainContainer.style.filter = "none";
    DOM.appMainContainer.style.pointerEvents = "auto";
    currentPinInputBuffer = "";
    resetPinKeypadDisplay();
  } else {
    // Incorrect PIN
    DOM.pinErrorMsg.classList.remove("hidden");
    currentPinInputBuffer = "";
    setTimeout(() => {
      updatePinDots();
      DOM.pinDigits.forEach(d => d.classList.add("shake-animation"));
      setTimeout(() => {
        DOM.pinDigits.forEach(d => d.classList.remove("shake-animation"));
      }, 500);
    }, 100);
  }
}

function resetPinKeypadDisplay() {
  currentPinInputBuffer = "";
  updatePinDots();
  DOM.pinErrorMsg.classList.add("hidden");
}

// ==========================================================================
// WHATSAPP RECEIPT GENERATION & SHARING
// ==========================================================================
async function updateReceiptContent(client) {
  const anonymize = DOM.chkAnonymizeReceipt.checked;
  DOM.receiptClientName.textContent = anonymize ? `Cliente #${client.code || '000'}` : client.name;
  DOM.receiptDate.textContent = "Fecha: " + new Date().toLocaleDateString("es-PE");

  const yapeNumber = await SettingsRepository.get("yape_phone", "");
  const qrImage = await SettingsRepository.get("yape_qr_image", "");

  // Update Receipt Body
  if (client.balance < 0) {
    DOM.receiptStatusSummary.textContent = "Monto pendiente por pagar (Fiado):";
    DOM.receiptTotalDue.className = "receipt-total-due text-danger";
    DOM.receiptTotalDue.textContent = formatCurrency(Math.abs(client.balance));

    // Show Payment box if Yape phone or QR is configured
    if (yapeNumber || qrImage) {
      DOM.qrContainer.classList.remove("hidden");
      
      // Render QR image
      if (qrImage) {
        DOM.qrCodeGraphic.innerHTML = `<img src="${qrImage}" alt="QR de Pago" style="width: 100%; height: 100%; object-fit: contain;">`;
      } else if (yapeNumber) {
        DOM.qrCodeGraphic.innerHTML = "";
        const cleanPhoneForQr = yapeNumber.replace(/\s+/g, "");
        const qrText = `yape://${cleanPhoneForQr}?amount=${Math.abs(client.balance).toFixed(2)}`;
        try {
          new QRCode(DOM.qrCodeGraphic, {
            text: qrText,
            width: 120,
            height: 120,
            colorDark: "#000000",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.M
          });
        } catch (e) {
          console.error("Error generating QR code:", e);
          DOM.qrCodeGraphic.innerHTML = `<div style="font-size:0.75rem;color:red;padding:1rem;">Error QR</div>`;
        }
      }

      DOM.receiptPaymentInstructions.textContent = yapeNumber ? `Yape/Plin al celular: ${yapeNumber}` : "Escanea el código QR del negocio";
    } else {
      DOM.qrContainer.classList.add("hidden");
    }
  } else if (client.balance > 0) {
    DOM.receiptStatusSummary.textContent = "Saldo a favor en cuenta (Crédito):";
    DOM.receiptTotalDue.className = "receipt-total-due text-success";
    DOM.receiptTotalDue.textContent = formatCurrency(client.balance);
    DOM.qrContainer.classList.add("hidden");
  } else {
    DOM.receiptStatusSummary.textContent = "Cuenta al día (Saldo cero):";
    DOM.receiptTotalDue.className = "receipt-total-due";
    DOM.receiptTotalDue.textContent = formatCurrency(0);
    DOM.qrContainer.classList.add("hidden");
  }

  if (window.lucide) window.lucide.createIcons();
}

async function openShareReceiptModal() {
  if (!activeClientId) return;
  const client = clientsCache.find(c => c.id === activeClientId);
  if (!client) return;

  DOM.chkAnonymizeReceipt.checked = !!client.anonymizeReceipt;
  await updateReceiptContent(client);

  DOM.modalShareReceipt.classList.remove("hidden");
}

function buildWhatsAppMessage(client, anonymize = false) {
  let nameToDisplay = client.name;
  if (anonymize) {
    nameToDisplay = `Cliente #${client.code || '000'}`;
  }

  let text = `*Resumen de Cuenta de Libreta*\n`;
  text += `*Cliente:* ${nameToDisplay}\n`;
  text += `*Fecha:* ${new Date().toLocaleDateString("es-PE")}\n`;
  text += `-------------------------------------\n`;

  if (client.balance < 0) {
    text += `*Saldo pendiente:* ${formatCurrency(Math.abs(client.balance))} (Fiado)\n`;
  } else if (client.balance > 0) {
    text += `*Saldo a favor:* ${formatCurrency(client.balance)} (Crédito)\n`;
  } else {
    text += `*Saldo:* Al día (S/ 0.00)\n`;
  }

  if (client.history.length > 0) {
    text += `\n*Últimos movimientos:*\n`;
    const lastThree = client.history.slice(-3).reverse();
    lastThree.forEach(item => {
      const typeSign = item.type === "debt" ? "Fió (-)" : "Abonó (+)";
      text += `• ${item.date.split(" ")[0]} - ${item.concept}: ${typeSign} ${formatCurrency(item.amount)}\n`;
    });
  }

  text += `\n_¡Muchas gracias por su preferencia y confianza vecinal!_`;

  return text;
}

// ==========================================================================
// REPORTS MODALITY (MOROSITY / ACCOUNTS RECEIVABLE)
// ==========================================================================
function renderMorosityReport() {
  DOM.reportListContainer.innerHTML = "";

  const debtors = clientsCache.filter(c => c.balance < 0);
  let totalOutstanding = 0;

  debtors.forEach(c => {
    totalOutstanding += Math.abs(c.balance);
  });

  DOM.reportTotalOutstanding.textContent = formatCurrency(totalOutstanding);
  DOM.reportDebtorsCount.textContent = debtors.length;

  if (debtors.length === 0) {
    DOM.reportListContainer.innerHTML = `
      <div style="text-align: center; padding: 2rem; color: var(--muted);">
        <i data-lucide="check-circle" style="width: 32px; height: 32px; margin-bottom: 0.5rem; color: var(--primary);"></i>
        <p style="font-size: 0.85rem;">¡Felicidades! No hay clientes con cuentas fiadas pendientes.</p>
      </div>
    `;
    if (window.lucide) window.lucide.createIcons();
    return;
  }

  // Sort debtors by outstanding amount descending
  debtors.sort((a, b) => a.balance - b.balance);

  debtors.forEach(client => {
    const row = document.createElement("div");
    row.className = "report-row shadow-sm";
    
    const limit = client.creditLimit || globalCreditLimit;
    const isOverLimit = Math.abs(client.balance) > limit;

    row.innerHTML = `
      <div class="report-row-name">
        <strong>${client.name}</strong>
        <span class="report-row-phone">${client.phone || "Sin celular"}</span>
      </div>
      <div class="report-row-activity">
        <span>${client.lastActivity.split(" ")[0]}</span>
      </div>
      <div class="report-row-total text-danger" style="text-align: right;">
        <span style="font-weight: 700;">${formatCurrency(Math.abs(client.balance))}</span>
        ${isOverLimit ? '<br><small class="text-danger" style="font-size:0.65rem;">¡Excede Límite!</small>' : ''}
      </div>
    `;

    // Make row clickable to load that client
    row.style.cursor = "pointer";
    row.addEventListener("click", () => {
      DOM.modalReports.classList.add("hidden");
      selectClient(client.id);
    });

    DOM.reportListContainer.appendChild(row);
  });

  if (window.lucide) window.lucide.createIcons();
}

// ==========================================================================
// EVENTS BINDINGS REGISTRATION
// ==========================================================================
function bindEventHandlers() {
  // Command Console Keydown
  DOM.searchInput.addEventListener("keydown", async (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      const val = DOM.searchInput.value.trim();
      if (val) {
        await executeCommandConsole(val);
      }
    }
  });

  // Regular live list filtering as user types
  DOM.searchInput.addEventListener("input", (e) => {
    const val = e.target.value;
    // Only search/filter if the user is not typing a Command structure
    if (!val.startsWith("+") && !val.includes(" -") && !val.includes(" +")) {
      renderClientsList(val);
    }
  });

  // Tooltip guide popover toggle
  DOM.btnHelpTooltip.addEventListener("click", (e) => {
    e.stopPropagation();
    DOM.commandGuide.classList.toggle("hidden");
  });

  document.addEventListener("click", (e) => {
    if (!DOM.commandGuide.classList.contains("hidden") && !DOM.commandGuide.contains(e.target) && e.target !== DOM.btnHelpTooltip) {
      DOM.commandGuide.classList.add("hidden");
    }
  });

  // Undo button click trigger
  DOM.btnUndoAction.addEventListener("click", async () => {
    await performUndo();
  });

  // Create Client Modal Trigger
  DOM.btnOpenAddClient.addEventListener("click", () => {
    DOM.newClientLimit.value = globalCreditLimit;
    DOM.modalAddClient.classList.remove("hidden");
    DOM.newClientName.focus();
  });

  DOM.btnCloseAddClient.addEventListener("click", () => {
    DOM.modalAddClient.classList.add("hidden");
    DOM.addClientForm.reset();
  });

  DOM.addClientForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = DOM.newClientName.value.trim();
    const phone = DOM.newClientPhone.value.trim();
    const limit = parseFloat(DOM.newClientLimit.value) || globalCreditLimit;
    const initialVal = parseFloat(DOM.newClientInitialBalance.value) || 0;
    const initialType = DOM.newClientInitialType.value;

    const duplicate = clientsCache.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (duplicate) {
      alert("Ya existe un cliente registrado con este nombre.");
      DOM.modalAddClient.classList.add("hidden");
      DOM.addClientForm.reset();
      selectClient(duplicate.id);
      return;
    }

    const dateStr = new Date().toLocaleString("es-PE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });

    const balance = initialVal === 0 ? 0 : (initialType === 'debt' ? -initialVal : initialVal);
    const history = [];

    if (initialVal > 0) {
      history.push({
        id: "tx-init-" + Date.now(),
        type: initialType === 'debt' ? 'debt' : 'pay',
        amount: initialVal,
        concept: initialType === 'debt' ? 'Saldo inicial (Deuda)' : 'Saldo inicial (Abono)',
        date: dateStr,
        createdBy: activeSeller
      });
    }

    const maxCodeNum = clientsCache.reduce((max, c) => {
      const num = parseInt(c.code, 10);
      return (!isNaN(num) && num > max) ? num : max;
    }, 0);
    const nextCode = String(maxCodeNum + 1).padStart(3, '0');

    const newClient = {
      id: "c-" + Date.now() + Math.random().toString(36).substr(2, 4),
      name,
      phone,
      balance,
      creditLimit: limit,
      history,
      lastActivity: dateStr,
      code: nextCode
    };

    await ClientRepository.save(newClient);
    await refreshClientsCache();
    updateGlobalMetrics();
    renderClientsList();
    selectClient(newClient.id);

    DOM.modalAddClient.classList.add("hidden");
    DOM.addClientForm.reset();
  });

  // Client Detail Operations Triggers
  DOM.btnRegisterDebt.addEventListener("click", async () => {
    if (DOM.transactionForm.reportValidity()) {
      const amount = DOM.transAmount.value;
      const concept = DOM.transConcept.value.trim();
      await handleTransactionRegister("debt", amount, concept);
      DOM.transactionForm.reset();
    }
  });

  DOM.btnRegisterPay.addEventListener("click", async () => {
    if (DOM.transactionForm.reportValidity()) {
      const amount = DOM.transAmount.value;
      const concept = DOM.transConcept.value.trim();
      await handleTransactionRegister("pay", amount, concept);
      DOM.transactionForm.reset();
    }
  });

  // Delete current selected client
  DOM.btnDeleteClient.addEventListener("click", async () => {
    if (!activeClientId) return;
    const client = clientsCache.find(c => c.id === activeClientId);
    if (!client) return;

    if (confirm(`⚠️ ¿Deseas eliminar permanentemente a "${client.name}" de tu libreta?`)) {
      const previousClientState = JSON.parse(JSON.stringify(client));

      await ClientRepository.delete(client.id);
      await refreshClientsCache();

      activeClientId = null;
      updateGlobalMetrics();
      renderClientsList();

      DOM.activeDetailContainer.classList.add("hidden");
      DOM.emptyDetailState.classList.remove("hidden");

      // Load client tab back on mobile
      DOM.tabClients.click();

      showUndoToast({
        type: 'delete',
        clientBefore: previousClientState,
        clientAfter: null,
        message: `Cliente "${previousClientState.name}" eliminado.`
      });
    }
  });

  // Clear client history logs (retaining total balance due)
  DOM.btnClearHistory.addEventListener("click", async () => {
    if (!activeClientId) return;
    const client = clientsCache.find(c => c.id === activeClientId);
    if (!client) return;

    if (confirm(`¿Limpiar todo el historial de transacciones de ${client.name}? El balance de deuda actual NO se modificará.`)) {
      const previousClientState = JSON.parse(JSON.stringify(client));

      client.history = [];
      await ClientRepository.save(client);
      await refreshClientsCache();

      selectClient(client.id);

      showUndoToast({
        type: 'clear',
        clientBefore: previousClientState,
        clientAfter: JSON.parse(JSON.stringify(client)),
        message: `Historial de ${client.name} limpiado.`
      });
    }
  });

  // Share Receipt Modal Triggers
  DOM.btnShareReceipt.addEventListener("click", openShareReceiptModal);
  DOM.chkAnonymizeReceipt.addEventListener("change", async (e) => {
    const client = clientsCache.find(c => c.id === activeClientId);
    if (!client) return;

    client.anonymizeReceipt = e.target.checked;
    await ClientRepository.save(client);
    await refreshClientsCache();
    await updateReceiptContent(client);
  });
  DOM.btnCloseShareReceipt.addEventListener("click", () => DOM.modalShareReceipt.classList.add("hidden"));
  DOM.btnCloseConfirmTransaction.addEventListener("click", () => DOM.modalConfirmTransaction.classList.add("hidden"));

  // Send Whatsapp
  DOM.btnShareWhatsApp.addEventListener("click", () => {
    const client = clientsCache.find(c => c.id === activeClientId);
    if (!client) return;

    const anonymize = DOM.chkAnonymizeReceipt.checked;
    const message = buildWhatsAppMessage(client, anonymize);
    const cleanPhone = client.phone ? client.phone.replace(/[^0-9]/g, "") : "";
    
    let url = `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
    if (cleanPhone) {
      // Peruvian format prepending if 9 digits
      let formattedPhone = cleanPhone;
      if (cleanPhone.length === 9 && cleanPhone.startsWith("9")) {
        formattedPhone = "51" + cleanPhone;
      }
      url = `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${encodeURIComponent(message)}`;
    }

    window.open(url, "_blank");
  });

  // Copy receipt summary text
  DOM.btnCopyReceiptText.addEventListener("click", () => {
    const client = clientsCache.find(c => c.id === activeClientId);
    if (!client) return;

    const anonymize = DOM.chkAnonymizeReceipt.checked;
    const message = buildWhatsAppMessage(client, anonymize);

    navigator.clipboard.writeText(message).then(() => {
      alert("Resumen de cuenta copiado al portapapeles.");
    }).catch(err => {
      console.error("Failed to copy", err);
    });
  });

  // Reports view triggers
  DOM.btnOpenReports.addEventListener("click", () => {
    renderMorosityReport();
    DOM.modalReports.classList.remove("hidden");
  });
  DOM.btnCloseReports.addEventListener("click", () => DOM.modalReports.classList.add("hidden"));

  // Settings Panel Triggers
  DOM.btnOpenBackup.addEventListener("click", () => DOM.modalSettings.classList.remove("hidden"));
  DOM.btnCloseSettings.addEventListener("click", () => DOM.modalSettings.classList.add("hidden"));

  // PIN security checkbox state
  DOM.chkEnablePin.addEventListener("change", async (e) => {
    const enabled = e.target.checked;
    if (enabled) {
      DOM.pinInputGroup.classList.remove("hidden");
      // Focus pin input
      DOM.setupPinCode.focus();
    } else {
      DOM.pinInputGroup.classList.add("hidden");
      DOM.setupPinCode.value = "";
      pinEnabled = false;
      pinCode = "";
      await SettingsRepository.set("pin_enabled", false);
      await SettingsRepository.set("app_pin", "");
    }
  });

  // Save PIN code input changes
  DOM.setupPinCode.addEventListener("input", async (e) => {
    const val = e.target.value.replace(/[^0-9]/g, "");
    e.target.value = val; // numbers only
    if (val.length === 4) {
      const hashed = await hashPin(val, deviceSalt);
      pinCode = hashed;
      pinEnabled = true;
      await SettingsRepository.set("pin_enabled", true);
      await SettingsRepository.set("app_pin", hashed);
      DOM.setupPinCode.blur();
      alert("PIN de seguridad configurado exitosamente.");
    }
  });

  // Change Seller Selector
  DOM.selectActiveSeller.addEventListener("change", async (e) => {
    const val = e.target.value;
    activeSeller = val;
    DOM.activeSellerBadge.textContent = val;
    await SettingsRepository.set("active_seller", val);
  });

  // Config Sellers Name adjusters helper
  DOM.btnEditSellers.addEventListener("click", async () => {
    const currentSellers = ["Papá", "Mamá", "Hijo"];
    const input = prompt("Introduce los nombres de las personas que atienden el negocio, separados por comas:", currentSellers.join(", "));
    if (input) {
      const names = input.split(",").map(n => n.trim()).filter(n => n.length > 0);
      if (names.length > 0) {
        DOM.selectActiveSeller.innerHTML = "";
        names.forEach(name => {
          const opt = document.createElement("option");
          opt.value = name;
          opt.textContent = name;
          DOM.selectActiveSeller.appendChild(opt);
        });
        
        // Select first name
        activeSeller = names[0];
        DOM.selectActiveSeller.value = activeSeller;
        DOM.activeSellerBadge.textContent = activeSeller;
        
        await SettingsRepository.set("active_seller", activeSeller);
        await SettingsRepository.set("seller_names", names);
      }
    }
  });

  // Defaults limit and thresholds adjustments
  DOM.setupDefaultLimit.addEventListener("change", async (e) => {
    const val = parseFloat(e.target.value) || 200;
    globalCreditLimit = val;
    await SettingsRepository.set("credit_limit", val);
  });

  DOM.setupWarnThreshold.addEventListener("change", async (e) => {
    const val = parseFloat(e.target.value) || 50;
    globalWarnThreshold = val;
    await SettingsRepository.set("warning_threshold", val);
  });

  // Digital payments configurations celular
  DOM.setupPaymentPhone.addEventListener("input", async (e) => {
    const val = e.target.value.trim();
    await SettingsRepository.set("yape_phone", val);
  });

  // Upload QR Image files as base64 P0 sync
  DOM.setupQrFile.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64 = event.target.result;
        await SettingsRepository.set("yape_qr_image", base64);
        DOM.qrThumbnailPreview.classList.remove("hidden");
        alert("Código QR de pagos guardado exitosamente.");
      };
      reader.readAsDataURL(file);
    }
  });

  DOM.btnClearQr.addEventListener("click", async () => {
    await SettingsRepository.set("yape_qr_image", "");
    DOM.setupQrFile.value = "";
    DOM.qrThumbnailPreview.classList.add("hidden");
    alert("Código QR de pagos eliminado.");
  });

  // Database Backups JSON Export manual
  DOM.btnExportBackup.addEventListener("click", async () => {
    try {
      const jsonBackup = await exportDatabaseBackup();
      const blob = new Blob([jsonBackup], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement("a");
      a.href = url;
      a.download = `libreta_respaldo_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error(e);
      alert("Error al generar copia de seguridad.");
    }
  });

  // Database Backups JSON Import restore
  DOM.btnImportBackupFile.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (file) {
      if (!window.confirm("Restaurar esta copia reemplazará los clientes y actualizará los ajustes incluidos en el archivo. ¿Quieres continuar?")) {
        e.target.value = "";
        return;
      }

      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const success = await importDatabaseBackup(event.target.result);
          if (success) {
            alert("¡Copia de seguridad restaurada exitosamente!");
            await refreshClientsCache();
            await loadAppSettings();
            updateGlobalMetrics();
            renderClientsList();
            
            // Reset Detail panels
            activeClientId = null;
            DOM.activeDetailContainer.classList.add("hidden");
            DOM.emptyDetailState.classList.remove("hidden");
            
            DOM.modalSettings.classList.add("hidden");
          }
        } catch (err) {
          alert("Error: Archivo de respaldo no válido. " + err.message);
        } finally {
          e.target.value = "";
        }
      };
      reader.readAsText(file);
    }
  });

  // Close modals clicking on their overlay backgrounds
  window.addEventListener("click", (e) => {
    if (e.target === DOM.modalAddClient) DOM.btnCloseAddClient.click();
    if (e.target === DOM.modalShareReceipt) DOM.btnCloseShareReceipt.click();
    if (e.target === DOM.modalConfirmTransaction) DOM.modalConfirmTransaction.classList.add("hidden");
    if (e.target === DOM.modalAmbiguityResolver) DOM.modalAmbiguityResolver.classList.add("hidden");
    if (e.target === DOM.modalSettings) DOM.btnCloseSettings.click();
    if (e.target === DOM.modalReports) DOM.btnCloseReports.click();
  });

  // Security keypad buttons events wiring
  const keypadButtons = document.querySelectorAll(".pin-keypad button");
  keypadButtons.forEach(btn => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const txt = btn.textContent.trim();
      
      // If it contains icons, check custom IDs
      if (btn.id === "btnKeypadClear" || btn.querySelector("[data-lucide='delete']")) {
        clearPinDigit();
      } else if (btn.id === "btnKeypadUnlock" || btn.querySelector("[data-lucide='unlock']")) {
        // Unlock button does verifyPINCode immediately, though 4 digits also verify
        if (currentPinInputBuffer.length === 4) await verifyPINCode();
      } else if (txt >= "0" && txt <= "9") {
        await handlePinKeyPress(txt);
      }
    });
  });

  // PINlock inputs prevents regular keyboard on click, allows reset
  DOM.pinDigits.forEach(d => {
    d.addEventListener("click", () => {
      resetPinKeypadDisplay();
    });
  });

  // Close Ambiguity modal
  DOM.btnCloseAmbiguityResolver.addEventListener("click", () => {
    DOM.modalAmbiguityResolver.classList.add("hidden");
  });

  // Mobile navigation tabs bindings
  DOM.tabClients.addEventListener("click", () => {
    DOM.workspaceGrid.classList.remove("show-detail");
    DOM.tabClients.classList.add("active");
    DOM.tabDetail.classList.remove("active");
    DOM.tabReports.classList.remove("active");
    DOM.tabSettings.classList.remove("active");
  });

  DOM.tabDetail.addEventListener("click", () => {
    if (!activeClientId) {
      alert("Selecciona un cliente primero.");
      return;
    }
    DOM.workspaceGrid.classList.add("show-detail");
    DOM.tabDetail.classList.add("active");
    DOM.tabClients.classList.remove("active");
    DOM.tabReports.classList.remove("active");
    DOM.tabSettings.classList.remove("active");
  });

  DOM.tabReports.addEventListener("click", () => {
    // Open reports overlay modal directly as simple page route on mobile
    renderMorosityReport();
    DOM.modalReports.classList.remove("hidden");
    // Sync nav highlight
    DOM.tabReports.classList.add("active");
    DOM.tabClients.classList.remove("active");
    DOM.tabDetail.classList.remove("active");
    DOM.tabSettings.classList.remove("active");
  });

  DOM.tabSettings.addEventListener("click", () => {
    // Open Settings modal overlay as route on mobile
    DOM.modalSettings.classList.remove("hidden");
    // Sync nav highlight
    DOM.tabSettings.classList.add("active");
    DOM.tabClients.classList.remove("active");
    DOM.tabDetail.classList.remove("active");
    DOM.tabReports.classList.remove("active");
  });

  DOM.btnBackToList.addEventListener("click", () => {
    DOM.tabClients.click();
  });

  DOM.btnMobileBackToList1.addEventListener("click", () => {
    DOM.tabClients.click();
  });
}
