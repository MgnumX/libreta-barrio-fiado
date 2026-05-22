/**
 * LIBRETA: CUADERNO DE FIADO // APP CONTROLLER
 * Pure JS Engine using LocalStorage for State & Natural Language Commands
 */

// ==========================================================================
// STATE MANAGEMENT & MOCK DATA INITIALIZATION
// ==========================================================================
let clients = [];
let activeClientId = null;

// Initial Mock Data for first-time visual wow factor
const INITIAL_MOCK_CLIENTS = [
  {
    id: "mock-1",
    name: "Don Carlos",
    phone: "+5491133445566",
    balance: -3200,
    history: [
      { id: "h-1-1", type: "debt", amount: 2000, concept: "Yerba, fiambre y queso", date: new Date(Date.now() - 48 * 3600000).toLocaleString() },
      { id: "h-1-2", type: "debt", amount: 1500, concept: "Pan y 2 leches", date: new Date(Date.now() - 24 * 3600000).toLocaleString() },
      { id: "h-1-3", type: "pay", amount: 300, concept: "Abono vuelto", date: new Date(Date.now() - 12 * 3600000).toLocaleString() }
    ],
    lastActivity: new Date(Date.now() - 12 * 3600000).toLocaleString()
  },
  {
    id: "mock-2",
    name: "Doña María",
    phone: "+573102223344",
    balance: -1200,
    history: [
      { id: "h-2-1", type: "debt", amount: 1200, concept: "Docena de empanadas", date: new Date(Date.now() - 5 * 3600000).toLocaleString() }
    ],
    lastActivity: new Date(Date.now() - 5 * 3600000).toLocaleString()
  },
  {
    id: "mock-3",
    name: "Fer Vecino",
    phone: "+525544332211",
    balance: 0,
    history: [
      { id: "h-3-1", type: "debt", amount: 4500, concept: "Garrafa de gas", date: new Date(Date.now() - 96 * 3600000).toLocaleString() },
      { id: "h-3-2", type: "pay", amount: 4500, concept: "Pago total de garrafa", date: new Date(Date.now() - 72 * 3600000).toLocaleString() }
    ],
    lastActivity: new Date(Date.now() - 72 * 3600000).toLocaleString()
  },
  {
    id: "mock-4",
    name: "Gaby (Peluquera)",
    phone: "",
    balance: 800, // Credit / A favor
    history: [
      { id: "h-4-1", type: "pay", amount: 1800, concept: "Abono anticipado verduras", date: new Date(Date.now() - 120 * 3600000).toLocaleString() },
      { id: "h-4-2", type: "debt", amount: 1000, concept: "Papas y tomates", date: new Date(Date.now() - 96 * 3600000).toLocaleString() }
    ],
    lastActivity: new Date(Date.now() - 96 * 3600000).toLocaleString()
  }
];

// Load from LocalStorage or seed initial mock data
function initAppState() {
  const storedData = localStorage.getItem("libreta_clients");
  if (storedData) {
    try {
      clients = JSON.parse(storedData);
    } catch (e) {
      console.error("Error reading LocalStorage", e);
      clients = INITIAL_MOCK_CLIENTS;
    }
  } else {
    clients = INITIAL_MOCK_CLIENTS;
    saveStateToStorage();
  }
  updateGlobalMetrics();
  renderClientsList();
}

function saveStateToStorage() {
  localStorage.setItem("libreta_clients", JSON.stringify(clients));
}

// ==========================================================================
// DOM SELECTORS
// ==========================================================================
const searchInput = document.getElementById("searchInput");
const btnHelpTooltip = document.getElementById("btnHelpTooltip");
const commandGuide = document.getElementById("commandGuide");
const clientsList = document.getElementById("clientsList");

const emptyDetailState = document.getElementById("emptyDetailState");
const activeDetailContainer = document.getElementById("activeDetailContainer");
const clientAvatar = document.getElementById("clientAvatar");
const clientName = document.getElementById("clientName");
const clientLastActivity = document.getElementById("clientLastActivity");
const clientBalance = document.getElementById("clientBalance");
const balanceHelperText = document.getElementById("balanceHelperText");
const balanceWidget = document.getElementById("balanceWidget");
const balanceIndicator = document.getElementById("balanceIndicator");

const transactionForm = document.getElementById("transactionForm");
const transConcept = document.getElementById("transConcept");
const transAmount = document.getElementById("transAmount");
const btnRegisterPay = document.getElementById("btnRegisterPay");
const btnRegisterDebt = document.getElementById("btnRegisterDebt");
const btnClearHistory = document.getElementById("btnClearHistory");
const historyList = document.getElementById("historyList");

const globalDebtText = document.getElementById("globalDebt");
const globalClientsCountText = document.getElementById("globalClientsCount");

// Mobile Elements
const workspaceGrid = document.querySelector(".workspace-grid");
const tabClients = document.getElementById("tabClients");
const tabDetail = document.getElementById("tabDetail");
const btnBackToList = document.getElementById("btnBackToList");
const btnMobileBackToList1 = document.getElementById("btnMobileBackToList1");

// Modals
const modalAddClient = document.getElementById("modalAddClient");
const btnOpenAddClient = document.getElementById("btnOpenAddClient");
const btnCloseAddClient = document.getElementById("btnCloseAddClient");
const addClientForm = document.getElementById("addClientForm");
const newClientName = document.getElementById("newClientName");
const newClientPhone = document.getElementById("newClientPhone");
const newClientInitialBalance = document.getElementById("newClientInitialBalance");
const newClientInitialType = document.getElementById("newClientInitialType");

const modalShareReceipt = document.getElementById("modalShareReceipt");
const btnShareReceipt = document.getElementById("btnShareReceipt");
const btnCloseShareReceipt = document.getElementById("btnCloseShareReceipt");
const receiptClientName = document.getElementById("receiptClientName");
const receiptTotalDue = document.getElementById("receiptTotalDue");
const receiptDate = document.getElementById("receiptDate");
const receiptStatusSummary = document.getElementById("receiptStatusSummary");
const btnShareWhatsApp = document.getElementById("btnShareWhatsApp");
const btnCopyReceiptText = document.getElementById("btnCopyReceiptText");
const btnDeleteClient = document.getElementById("btnDeleteClient");

// ==========================================================================
// DYNAMIC UI RENDERING FUNCTIONS
// ==========================================================================

function updateGlobalMetrics() {
  let totalDebt = 0;
  clients.forEach(c => {
    if (c.balance < 0) totalDebt += Math.abs(c.balance);
  });
  globalDebtText.textContent = formatCurrency(totalDebt);
  globalClientsCountText.textContent = clients.length;
}

function formatCurrency(val) {
  // Simple clean local LATAM formatting
  return "$" + parseFloat(val).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function getAvatarLetters(name) {
  const words = name.trim().split(" ");
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase();
}

function renderClientsList(filterQuery = "") {
  clientsList.innerHTML = "";
  
  const query = filterQuery.toLowerCase().trim();
  const filtered = clients.filter(c => c.name.toLowerCase().includes(query));
  
  if (filtered.length === 0) {
    clientsList.innerHTML = `
      <div class="empty-state">
        <i data-lucide="search" class="empty-icon"></i>
        <p>No se encontraron resultados para "${filterQuery}".</p>
      </div>
    `;
    lucide.createIcons();
    return;
  }
  
  filtered.forEach(c => {
    const isSelected = c.id === activeClientId;
    
    // Balance details
    let balanceClass = "neutral";
    let badgeText = "$0.00";
    if (c.balance < 0) {
      balanceClass = "debt";
      badgeText = formatCurrency(Math.abs(c.balance));
    } else if (c.balance > 0) {
      balanceClass = "credit";
      badgeText = "+" + formatCurrency(c.balance);
    }
    
    const row = document.createElement("div");
    row.className = `client-row ${isSelected ? "active" : ""}`;
    row.dataset.id = c.id;
    row.innerHTML = `
      <div class="client-row-left">
        <div class="row-avatar ${c.balance < 0 ? "has-debt" : c.balance > 0 ? "has-credit" : ""}">
          ${getAvatarLetters(c.name)}
        </div>
        <div class="row-info">
          <h4>${c.name}</h4>
          <p>${c.phone || "Sin teléfono"}</p>
        </div>
      </div>
      <div class="client-row-right">
        <span class="row-balance-badge ${balanceClass}">${badgeText}</span>
      </div>
    `;
    
    row.addEventListener("click", () => {
      selectClient(c.id);
    });
    
    clientsList.appendChild(row);
  });
  
  lucide.createIcons();
}

function selectClient(id) {
  activeClientId = id;
  const client = clients.find(c => c.id === id);
  if (!client) return;
  
  // Update sidebar active selection styling
  document.querySelectorAll(".client-row").forEach(row => {
    row.classList.toggle("active", row.dataset.id === id);
  });
  
  // Show active container panel, hide placeholder
  emptyDetailState.classList.add("hidden");
  activeDetailContainer.classList.remove("hidden");
  
  // Populate client metadata
  clientName.textContent = client.name;
  clientAvatar.textContent = getAvatarLetters(client.name);
  clientLastActivity.textContent = client.history.length > 0 
    ? `Último movimiento: ${client.lastActivity}`
    : "Sin movimientos registrados";
    
  // Configure balance widget styles
  updateBalanceWidget(client.balance);
  
  // Render ledger transactions
  renderTransactionHistory(client.history);
  
  // Sync mobile view tabs state
  tabDetail.classList.add("active");
  tabClients.classList.remove("active");
  workspaceGrid.classList.add("show-detail");
}

function updateBalanceWidget(balance) {
  balanceWidget.className = "balance-widget shadow-sm";
  
  if (balance < 0) {
    // Client owes money (Debt)
    balanceWidget.classList.add("debt-active");
    clientBalance.textContent = formatCurrency(Math.abs(balance));
    balanceHelperText.textContent = "Este cliente tiene saldo deudor acumulado.";
    balanceIndicator.innerHTML = '<i data-lucide="alert-triangle" class="indicator-icon"></i>';
  } else if (balance > 0) {
    // Client paid in advance (Credit)
    balanceWidget.classList.add("credit-active");
    clientBalance.textContent = "+" + formatCurrency(balance);
    balanceHelperText.textContent = "Este cliente tiene saldo a favor (crédito).";
    balanceIndicator.innerHTML = '<i data-lucide="arrow-down" class="indicator-icon"></i>';
  } else {
    // Clean balance (0)
    clientBalance.textContent = formatCurrency(0);
    balanceHelperText.textContent = "Este cliente no tiene cuentas pendientes.";
    balanceIndicator.innerHTML = '<i data-lucide="check-circle" class="indicator-icon"></i>';
  }
  lucide.createIcons();
}

function renderTransactionHistory(history) {
  historyList.innerHTML = "";
  
  if (!history || history.length === 0) {
    historyList.innerHTML = `
      <div class="empty-state" style="padding: 1.5rem 0;">
        <p class="text-muted">No hay movimientos registrados para este cliente.</p>
      </div>
    `;
    return;
  }
  
  // Sort history newest first
  const sorted = [...history].reverse();
  
  sorted.forEach(item => {
    const div = document.createElement("div");
    div.className = "history-item";
    
    let typeClass = item.type === "debt" ? "debt" : "pay";
    let typeSign = item.type === "debt" ? "-" : "+";
    
    div.innerHTML = `
      <div class="history-item-left">
        <span class="history-concept">${item.concept}</span>
        <span class="history-date">${item.date}</span>
      </div>
      <span class="history-value ${typeClass}">${typeSign}${formatCurrency(item.amount)}</span>
    `;
    
    historyList.appendChild(div);
  });
}

// ==========================================================================
// CORE TRANSACTIONS LOGIC (CRUD + STORAGE)
// ==========================================================================

function addTransaction(type, amount, concept) {
  if (!activeClientId) return;
  const client = clients.find(c => c.id === activeClientId);
  if (!client) return;
  
  const parsedAmount = Math.abs(parseFloat(amount));
  if (isNaN(parsedAmount) || parsedAmount <= 0) return;
  
  // Update client balance: debt subtracts (-), pay adds (+)
  if (type === "debt") {
    client.balance -= parsedAmount;
  } else {
    client.balance += parsedAmount;
  }
  
  // Push to history array
  const dateStr = new Date().toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
  
  client.history.push({
    id: "h-" + Date.now() + Math.random().toString(36).substr(2, 4),
    type: type,
    amount: parsedAmount,
    concept: concept || (type === "debt" ? "Fiado registrado" : "Abono / Pago recibido"),
    date: dateStr
  });
  
  client.lastActivity = dateStr;
  
  // Save, refresh components
  saveStateToStorage();
  updateGlobalMetrics();
  renderClientsList();
  selectClient(activeClientId);
}

// Form Submission Actions
btnRegisterDebt.addEventListener("click", () => {
  if (transactionForm.reportValidity()) {
    addTransaction("debt", transAmount.value, transConcept.value);
    transactionForm.reset();
  }
});

btnRegisterPay.addEventListener("click", () => {
  if (transactionForm.reportValidity()) {
    addTransaction("pay", transAmount.value, transConcept.value);
    transactionForm.reset();
  }
});

// Clear history
btnClearHistory.addEventListener("click", () => {
  if (!activeClientId) return;
  const client = clients.find(c => c.id === activeClientId);
  if (!client) return;
  
  if (confirm(`¿Estás seguro de borrar todo el historial de movimientos de ${client.name}? El saldo total NO se perderá.`)) {
    client.history = [];
    saveStateToStorage();
    selectClient(activeClientId);
  }
});

// Delete entire client
btnDeleteClient.addEventListener("click", () => {
  if (!activeClientId) return;
  const client = clients.find(c => c.id === activeClientId);
  if (!client) return;
  
  if (confirm(`⚠️ ¿Deseas eliminar permanentemente a ${client.name} de tu libreta? Esta acción no se puede deshacer.`)) {
    clients = clients.filter(c => c.id !== activeClientId);
    activeClientId = null;
    saveStateToStorage();
    updateGlobalMetrics();
    renderClientsList();
    
    // Reset view panels
    activeDetailContainer.classList.add("hidden");
    emptyDetailState.classList.remove("hidden");
    
    // Mobile view fallback
    tabClients.click();
  }
});

// ==========================================================================
// MOCK QR AND WHATSAPP SUMMARY GENERATOR
// ==========================================================================

btnShareReceipt.addEventListener("click", () => {
  if (!activeClientId) return;
  const client = clients.find(c => c.id === activeClientId);
  if (!client) return;
  
  // Configure values inside modal fields
  receiptClientName.textContent = client.name;
  receiptDate.textContent = "Fecha: " + new Date().toLocaleDateString("es-AR");
  
  const qrMockProvider = document.getElementById("qrMockProvider");
  
  if (client.balance < 0) {
    receiptStatusSummary.textContent = "Saldo deudor pendiente a abonar:";
    receiptTotalDue.className = "receipt-total-due text-danger";
    receiptTotalDue.textContent = formatCurrency(Math.abs(client.balance));
    
    // Configure QR provider simulation based on mock LATAM logic
    qrMockProvider.textContent = "Escanear para pagar por Mercado Pago / Transferencia";
    document.getElementById("qrContainer").style.display = "inline-block";
  } else if (client.balance > 0) {
    receiptStatusSummary.textContent = "Crédito a favor en tu cuenta:";
    receiptTotalDue.className = "receipt-total-due text-success";
    receiptTotalDue.textContent = formatCurrency(client.balance);
    document.getElementById("qrContainer").style.display = "none";
  } else {
    receiptStatusSummary.textContent = "Tu cuenta se encuentra al día:";
    receiptTotalDue.className = "receipt-total-due";
    receiptTotalDue.textContent = formatCurrency(0);
    document.getElementById("qrContainer").style.display = "none";
  }
  
  modalShareReceipt.classList.remove("hidden");
});

function getShareText(client) {
  let text = `*Resumen de Cuenta de Libreta - ${client.name}*\n`;
  text += `Fecha: ${new Date().toLocaleDateString("es-AR")}\n`;
  text += `-------------------------------------\n`;
  
  if (client.balance < 0) {
    text += `*Saldo Deudor:* ${formatCurrency(Math.abs(client.balance))} a pagar.\n`;
  } else if (client.balance > 0) {
    text += `*Saldo a Favor:* ${formatCurrency(client.balance)} (Crédito).\n`;
  } else {
    text += `*Saldo:* Al día (Sin deudas).\n`;
  }
  
  if (client.history.length > 0) {
    text += `\n*Últimos movimientos:*\n`;
    const lastThree = client.history.slice(-3).reverse();
    lastThree.forEach(item => {
      const typeSign = item.type === "debt" ? "Fiado (-)" : "Abono (+)";
      text += `• ${item.date.split(" ")[0]} - ${item.concept}: ${typeSign} ${formatCurrency(item.amount)}\n`;
    });
  }
  
  if (client.balance < 0) {
    text += `\n🔗 *Paga rápido aquí:* https://mpago.la/mock-pay-alias-libreta`;
  }
  
  return encodeURIComponent(text);
}

btnShareWhatsApp.addEventListener("click", () => {
  if (!activeClientId) return;
  const client = clients.find(c => c.id === activeClientId);
  if (!client) return;
  
  const textEncoded = getShareText(client);
  const cleanPhone = client.phone ? client.phone.replace(/[^0-9+]/g, "") : "";
  
  let waUrl = `https://api.whatsapp.com/send?text=${textEncoded}`;
  if (cleanPhone) {
    waUrl = `https://api.whatsapp.com/send?phone=${cleanPhone}&text=${textEncoded}`;
  }
  
  window.open(waUrl, "_blank");
});

btnCopyReceiptText.addEventListener("click", () => {
  if (!activeClientId) return;
  const client = clients.find(c => c.id === activeClientId);
  if (!client) return;
  
  const textRaw = decodeURIComponent(getShareText(client)).replace(/\*/g, ""); // Remove asterisks for normal text copy
  navigator.clipboard.writeText(textRaw).then(() => {
    alert("Resumen de cuenta copiado al portapapeles.");
  }).catch(err => {
    console.error("Failed to copy", err);
  });
});

// ==========================================================================
// NATURAL LANGUAGE COMMAND INTERPRETER (FUZZY LOGIC CONSOLE)
// ==========================================================================

function processQuickCommand(inputStr) {
  const str = inputStr.trim();
  if (str.length < 2) return false;
  
  // Command Type 1: Create client "+Carlos"
  if (str.startsWith("+")) {
    const name = str.substring(1).trim();
    if (name.length > 2) {
      createNewClient(name);
      return true;
    }
    return false;
  }
  
  // Command Type 2 & 3: "nombre -monto [detalle]" o "nombre +monto [detalle]"
  // Search for the first matches of +/- followed immediately by numbers
  const regex = /\s([+-])(\d+)(?:\s+(.+))?$/;
  const match = str.match(regex);
  
  if (match) {
    const actionSign = match[1]; // "+" or "-"
    const amountVal = parseFloat(match[2]);
    const conceptText = match[3] ? match[3].trim() : "";
    
    // Extract the client name from the preceding text segment
    const namePart = str.substring(0, match.index).trim();
    
    if (namePart && !isNaN(amountVal)) {
      // Find the closest client name (Fuzzy string matching)
      const client = findClosestClient(namePart);
      if (client) {
        // Select that client
        selectClient(client.id);
        
        // Execute transaction: sign "-" maps to debt, "+" maps to payment (pay)
        const type = actionSign === "-" ? "debt" : "pay";
        addTransaction(type, amountVal, conceptText || (type === "debt" ? "Compra al fiado" : "Abono rápido"));
        
        // Flash visual highlight to show successful execution
        flashCommandSuccess();
        return true;
      } else {
        alert(`No se pudo encontrar ningún cliente que coincida con "${namePart}".`);
      }
    }
  }
  
  return false;
}

function findClosestClient(nameSegment) {
  const cleanSeg = nameSegment.toLowerCase().trim();
  
  // Match 1: Exact match
  let matched = clients.find(c => c.name.toLowerCase() === cleanSeg);
  if (matched) return matched;
  
  // Match 2: Starts with segment
  matched = clients.find(c => c.name.toLowerCase().startsWith(cleanSeg));
  if (matched) return matched;
  
  // Match 3: Includes segment
  matched = clients.find(c => c.name.toLowerCase().includes(cleanSeg));
  if (matched) return matched;
  
  return null;
}

function createNewClient(name, phone = "", initialVal = 0, initialType = "debt") {
  // Validate duplicate names
  const duplicate = clients.find(c => c.name.toLowerCase() === name.toLowerCase().trim());
  if (duplicate) {
    alert("Ya existe un cliente con ese nombre.");
    selectClient(duplicate.id);
    return;
  }
  
  const parsedVal = Math.abs(parseFloat(initialVal)) || 0;
  const balance = parsedVal === 0 ? 0 : (initialType === "debt" ? -parsedVal : parsedVal);
  
  const dateStr = new Date().toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
  
  const history = [];
  if (parsedVal > 0) {
    history.push({
      id: "h-" + Date.now(),
      type: initialType === "debt" ? "debt" : "pay",
      amount: parsedVal,
      concept: initialType === "debt" ? "Saldo inicial cargado (Deuda)" : "Saldo inicial cargado (Abono)",
      date: dateStr
    });
  }
  
  const newClient = {
    id: "c-" + Date.now() + Math.random().toString(36).substr(2, 4),
    name: name.trim(),
    phone: phone.trim(),
    balance: balance,
    history: history,
    lastActivity: dateStr
  };
  
  clients.push(newClient);
  saveStateToStorage();
  updateGlobalMetrics();
  renderClientsList();
  
  // Select it automatically
  selectClient(newClient.id);
  flashCommandSuccess();
}

function flashCommandSuccess() {
  searchInput.classList.add("flash-success");
  setTimeout(() => {
    searchInput.classList.remove("flash-success");
  }, 500);
}

// Add Enter listener on search/command bar
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    const executed = processQuickCommand(searchInput.value);
    if (executed) {
      searchInput.value = "";
      renderClientsList(); // Reset list views
    }
  }
});

// Regular live list filtering as user types
searchInput.addEventListener("input", (e) => {
  // If typing command, do not filter out the display lists
  if (!e.target.value.startsWith("+") && !e.target.value.includes(" -") && !e.target.value.includes(" +")) {
    renderClientsList(e.target.value);
  }
});

// ==========================================================================
// MODAL CONTROLS & LISTENERS
// ==========================================================================

btnOpenAddClient.addEventListener("click", () => {
  modalAddClient.classList.remove("hidden");
  newClientName.focus();
});

btnCloseAddClient.addEventListener("click", () => {
  modalAddClient.classList.add("hidden");
  addClientForm.reset();
});

addClientForm.addEventListener("submit", (e) => {
  e.preventDefault();
  createNewClient(
    newClientName.value,
    newClientPhone.value,
    newClientInitialBalance.value,
    newClientInitialType.value
  );
  modalAddClient.classList.add("hidden");
  addClientForm.reset();
});

btnCloseShareReceipt.addEventListener("click", () => {
  modalShareReceipt.classList.add("hidden");
});

// Tooltip Toggle
btnHelpTooltip.addEventListener("click", (e) => {
  e.stopPropagation();
  commandGuide.classList.toggle("hidden");
});

document.addEventListener("click", (e) => {
  if (!commandGuide.classList.contains("hidden") && !commandGuide.contains(e.target) && e.target !== btnHelpTooltip) {
    commandGuide.classList.add("hidden");
  }
});

// ==========================================================================
// MOBILE VIEW TOGGLES
// ==========================================================================

tabClients.addEventListener("click", () => {
  workspaceGrid.classList.remove("show-detail");
  tabClients.classList.add("active");
  tabDetail.classList.remove("active");
});

tabDetail.addEventListener("click", () => {
  if (!activeClientId) {
    alert("Por favor selecciona un cliente primero.");
    return;
  }
  workspaceGrid.classList.add("show-detail");
  tabDetail.classList.add("active");
  tabClients.classList.remove("active");
});

btnBackToList.addEventListener("click", () => {
  tabClients.click();
});

btnMobileBackToList1.addEventListener("click", () => {
  tabClients.click();
});

// Close modals clicking outside cards
window.addEventListener("click", (e) => {
  if (e.target === modalAddClient) btnCloseAddClient.click();
  if (e.target === modalShareReceipt) btnCloseShareReceipt.click();
});

// Start application
initAppState();
