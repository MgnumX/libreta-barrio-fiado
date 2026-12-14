/**
 * LIBRETA: PURE LEDGER & PORTFOLIO LOGIC
 * Handles balance recalculation, overdue detection, filtering, and summaries.
 */

import { findMatchingClients } from '../parser.js';

export function roundMoney(val) {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function computeBalance(history = []) {
  const sum = history.reduce((acc, item) => {
    const amt = Number(item.amount) || 0;
    return item.type === "debt" ? acc - amt : acc + amt;
  }, 0);
  return roundMoney(sum);
}

export function formatLocalTimestamp(date = new Date()) {
  return date.toLocaleString("es-PE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function addTransaction(client, { type, amount, concept = "", createdBy = "Caja", now = new Date() }) {
  const cleanAmount = roundMoney(amount);
  if (cleanAmount <= 0) {
    throw new Error("Transaction amount must be greater than zero");
  }
  if (type !== "debt" && type !== "pay") {
    throw new Error("Transaction type must be 'debt' or 'pay'");
  }

  const iso = now.toISOString();
  const dateLabel = formatLocalTimestamp(now);
  const tx = {
    id: `tx-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    amount: cleanAmount,
    concept: concept.trim() || (type === "debt" ? "Fiado rápido" : "Abono a cuenta"),
    date: dateLabel,
    timestamp: iso,
    createdBy
  };

  const history = [...(client.history || []), tx];
  const balance = computeBalance(history);
  return {
    tx,
    client: {
      ...client,
      history,
      balance,
      lastActivity: dateLabel,
      lastActivityAt: iso
    }
  };
}

export function deleteTransaction(client, txId) {
  const prevHistory = Array.isArray(client.history) ? client.history : [];
  const nextHistory = prevHistory.filter((item) => item.id !== txId);
  if (nextHistory.length === prevHistory.length) {
    return { removed: null, client };
  }
  const removed = prevHistory.find((item) => item.id === txId) || null;
  const last = nextHistory[nextHistory.length - 1];
  return {
    removed,
    client: {
      ...client,
      history: nextHistory,
      balance: computeBalance(nextHistory),
      lastActivity: last ? last.date : "Sin movimientos",
      lastActivityAt: last && last.timestamp ? last.timestamp : client.lastActivityAt || null
    }
  };
}

export function daysSinceActivity(client, nowMs = Date.now()) {
  if (client.lastActivityAt) {
    const parsed = Date.parse(client.lastActivityAt);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.floor((nowMs - parsed) / 86400000));
    }
  }
  const history = Array.isArray(client.history) ? client.history : [];
  const last = history[history.length - 1];
  if (last && last.timestamp) {
    const parsed = Date.parse(last.timestamp);
    if (Number.isFinite(parsed)) {
      return Math.max(0, Math.floor((nowMs - parsed) / 86400000));
    }
  }
  return 0;
}

export function isOverLimit(client, globalCreditLimit = 200) {
  const limit = Number(client.creditLimit) || globalCreditLimit;
  return client.balance < 0 && Math.abs(client.balance) > limit;
}

export function isOverdue(client, overdueDays = 15, nowMs = Date.now()) {
  if (client.balance >= 0) return false;
  return daysSinceActivity(client, nowMs) >= overdueDays;
}

export function filterClients(clients, options = {}) {
  const {
    filter = "all",
    query = "",
    globalCreditLimit = 200,
    overdueDays = 15,
    nowMs = Date.now()
  } = options;

  let list = [...clients];
  if (filter === "debt") {
    list = list.filter((c) => c.balance < 0);
  } else if (filter === "overlimit") {
    list = list.filter((c) => isOverLimit(c, globalCreditLimit));
  } else if (filter === "overdue") {
    list = list.filter((c) => isOverdue(c, overdueDays, nowMs));
  }

  const trimmed = query.trim();
  if (trimmed) {
    list = findMatchingClients(trimmed, list);
  } else {
    list.sort((a, b) => a.balance - b.balance || a.name.localeCompare(b.name));
  }
  return list;
}

export function summarizePortfolio(clients, options = {}) {
  const { globalCreditLimit = 200, overdueDays = 15, nowMs = Date.now() } = options;
  let totalDebt = 0;
  let totalCredit = 0;
  let debtorsCount = 0;
  let overLimitCount = 0;
  let overdueCount = 0;

  for (const c of clients) {
    if (c.balance < 0) {
      totalDebt += Math.abs(c.balance);
      debtorsCount++;
      if (isOverLimit(c, globalCreditLimit)) overLimitCount++;
      if (isOverdue(c, overdueDays, nowMs)) overdueCount++;
    } else if (c.balance > 0) {
      totalCredit += c.balance;
    }
  }

  return {
    totalDebt: roundMoney(totalDebt),
    totalCredit: roundMoney(totalCredit),
    debtorsCount,
    overLimitCount,
    overdueCount,
    activeCount: clients.length
  };
}
