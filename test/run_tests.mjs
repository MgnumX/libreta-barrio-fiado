/**
 * LIBRETA: CUADERNO DE FIADO // NODE TEST SUITE
 * Runs parser, tokenizer and fuzzy match unit tests in Node.js
 */

import { parseAmount, parseCommandString, findMatchingClients, calculateSimilarityScore } from '../parser.js';
import {
  escapeHtml,
  formatCurrency,
  formatPositiveCurrency,
  buildWhatsAppMessage,
  buildCollectionSummary,
  buildClientsCsv
} from '../src/format.js';
import {
  computeBalance,
  addTransaction,
  deleteTransaction,
  daysSinceActivity,
  isOverLimit,
  isOverdue,
  filterClients,
  summarizePortfolio
} from '../src/ledger.js';

let totalTests = 0;
let passedTests = 0;

function assert(name, expected, actual) {
  totalTests++;
  const isOk = JSON.stringify(expected) === JSON.stringify(actual);
  if (isOk) {
    passedTests++;
    console.log(`✅ PASÓ: ${name}`);
  } else {
    console.error(`❌ FALLÓ: ${name}`);
    console.error(`   Esperado:`, expected);
    console.error(`   Obtenido:`, actual);
  }
}

console.log("=== INICIANDO PRUEBAS UNITARIAS DEL PARSER ===\n");

try {
  // 1. Tests for parseAmount (Peruvian formats)
  assert("Parser de montos - Simple entero", 1500, parseAmount("1500"));
  assert("Parser de montos - Decimal con punto", 1500.50, parseAmount("1500.50"));
  assert("Parser de montos - Coma miles, punto decimal (US/PE)", 1500.75, parseAmount("1,500.75"));
  assert("Parser de montos - Punto miles, coma decimal (EU/PE)", 1500.25, parseAmount("1.500,25"));
  assert("Parser de montos - Solo coma decimal", 1500.50, parseAmount("1500,50"));
  assert("Parser de montos - Espacios alrededor", 450, parseAmount("  450  "));

  // 2. Tests for parseCommandString (Tokenizer)
  assert("Tokenizer - Crear cliente con '+'", 
    { isClientCreate: true, isTransaction: false, clientName: "José María", action: null, amount: 0, concept: "" },
    parseCommandString("+José María")
  );

  assert("Tokenizer - Transacción de cargo (deuda)", 
    { isClientCreate: false, isTransaction: true, clientName: "Juan Quispe", action: "-", amount: 1500.50, concept: "aceite y arroz" },
    parseCommandString("Juan Quispe -1,500.50 aceite y arroz")
  );

  assert("Tokenizer - Transacción de abono (pago)", 
    { isClientCreate: false, isTransaction: true, clientName: "Carlos Gómez", action: "+", amount: 200, concept: "abono a cuenta" },
    parseCommandString("Carlos Gómez +200 abono a cuenta")
  );

  assert("Tokenizer - Transacción sin concepto", 
    { isClientCreate: false, isTransaction: true, clientName: "María", action: "-", amount: 45, concept: "" },
    parseCommandString("María -45")
  );

  assert("Tokenizer - Nombre compuesto y espaciado", 
    { isClientCreate: false, isTransaction: true, clientName: "Don José Carlos", action: "-", amount: 100, concept: "pilas" },
    parseCommandString("Don José Carlos -100 pilas")
  );

  // 3. Tests for findMatchingClients (Fuzzy matching)
  const mockClients = [
    { name: "Juan Delgado" },
    { name: "María Quispe" },
    { name: "Don José Carlos" },
    { name: "Elena Ramos" },
    { name: "Carlos Gómez" }
  ];

  assert("Fuzzy Match - Exacto ignorando mayúsculas", 
    [{ name: "Juan Delgado" }],
    findMatchingClients("juan delgado", mockClients)
  );

  assert("Fuzzy Match - Ignorando tildes (acentos)", 
    [{ name: "María Quispe" }],
    findMatchingClients("maria", mockClients)
  );

  assert("Fuzzy Match - Prefijo 'Carl'", 
    [{ name: "Carlos Gómez" }, { name: "Don José Carlos" }],
    findMatchingClients("carl", mockClients)
  );

  assert("Fuzzy Match - Subcadena 'del'", 
    [{ name: "Juan Delgado" }],
    findMatchingClients("del", mockClients)
  );

  assert("Fuzzy Match - Sin coincidencia", 
    [],
    findMatchingClients("xzy", mockClients)
  );

  // 4. Tests for calculateSimilarityScore
  assert("Certeza de Similitud - Coincidencia exacta", 1.0, calculateSimilarityScore("Juan Delgado", "Juan Delgado"));
  assert("Certeza de Similitud - Coincidencia exacta insensitiva y acentos", 1.0, calculateSimilarityScore("juan delgado", "Juan Delgado"));
  assert("Certeza de Similitud - Prefijo (starts with)", 6 / 12, calculateSimilarityScore("Carlos", "Carlos Gómez"));
  assert("Certeza de Similitud - Contiene (includes but not prefix)", 0.8 * (5 / 15), calculateSimilarityScore("Gómez", "Carlos Gómez R."));
  assert("Certeza de Similitud - No coincide", 0, calculateSimilarityScore("xyz", "Carlos Gómez"));

  // 5. Edge-case guards (empty, invalid, comma decimals, short commands)
  assert("Parser de montos - Cadena vacía devuelve 0", 0, parseAmount(""));
  assert("Parser de montos - Texto no numérico devuelve 0", 0, parseAmount("abc"));
  assert("Parser de montos - Cero explícito", 0, parseAmount("0"));
  assert("Tokenizer - Entrada demasiado corta ignorada",
    { isClientCreate: false, isTransaction: false, clientName: "", action: null, amount: 0, concept: "" },
    parseCommandString("x")
  );
  assert("Tokenizer - Nombre demasiado corto en '+' ignorado",
    { isClientCreate: false, isTransaction: false, clientName: "", action: null, amount: 0, concept: "" },
    parseCommandString("+A")
  );
  assert("Tokenizer - Abono con coma decimal LATAM",
    { isClientCreate: false, isTransaction: true, clientName: "Ana", action: "+", amount: 25.5, concept: "yape" },
    parseCommandString("Ana +25,50 yape")
  );
  assert("Fuzzy Match - Consulta vacía o espacios devuelve []",
    [],
    findMatchingClients("   ", mockClients)
  );

  // 6. Anti-XSS & Multi-currency Formatting
  assert("escapeHtml - Neutraliza tags y comillas",
    "&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;",
    escapeHtml('<img src=x onerror="alert(\'xss\')">')
  );
  assert("escapeHtml - Maneja null y undefined", "", escapeHtml(null));
  assert("formatCurrency - PEN negativo", true, formatCurrency(-120.5, "PEN").startsWith("-S/"));
  assert("formatCurrency - MXN positivo", true, formatCurrency(50, "MXN").startsWith("MX$"));
  assert("formatCurrency - COP fallback", true, formatCurrency(1000, "COP").startsWith("COP $"));
  assert("formatPositiveCurrency - Siempre positivo", false, formatPositiveCurrency(-45, "USD").startsWith("-"));

  // 7. Pure Ledger Logic (add, delete, balance, overdue, overlimit, filter, summarize)
  const baseClient = {
    id: "c1",
    name: "Carlos Gómez",
    phone: "+51999111222",
    code: "001",
    creditLimit: 100,
    balance: 0,
    history: []
  };

  const tNow = new Date("2026-12-10T12:00:00Z");
  const afterDebt = addTransaction(baseClient, { type: "debt", amount: 80.55, concept: "Arroz", now: tNow });
  assert("Ledger - addTransaction deuda actualiza saldo", -80.55, afterDebt.client.balance);

  const afterPay = addTransaction(afterDebt.client, { type: "pay", amount: 30.05, concept: "Abono", now: tNow });
  assert("Ledger - addTransaction abono actualiza saldo", -50.5, afterPay.client.balance);
  assert("Ledger - computeBalance exacto", -50.5, computeBalance(afterPay.client.history));

  const afterDel = deleteTransaction(afterPay.client, afterDebt.tx.id);
  assert("Ledger - deleteTransaction recalcula saldo", 30.05, afterDel.client.balance);
  assert("Ledger - deleteTransaction reduce historial", 1, afterDel.client.history.length);

  const overClient = addTransaction(afterDebt.client, { type: "debt", amount: 40, concept: "Aceite", now: tNow }).client;
  assert("Ledger - isOverLimit detecta exceso (-120.55 > 100)", true, isOverLimit(overClient, 200));
  assert("Ledger - isOverLimit falso cuando saldo dentro del límite", false, isOverLimit(afterDebt.client, 200));

  const oldIso = new Date("2026-11-01T12:00:00Z").toISOString();
  const staleClient = { ...afterDebt.client, lastActivityAt: oldIso };
  const refMs = Date.parse("2026-12-10T12:00:00Z");
  assert("Ledger - daysSinceActivity calcula días exactos", 39, daysSinceActivity(staleClient, refMs));
  assert("Ledger - isOverdue verdadero >= 15 días", true, isOverdue(staleClient, 15, refMs));
  assert("Ledger - isOverdue falso si saldo >= 0", false, isOverdue({ ...staleClient, balance: 0 }, 15, refMs));

  const portfolio = [
    staleClient,
    { id: "c2", name: "Ana", balance: 25, creditLimit: 100, history: [], lastActivityAt: tNow.toISOString() },
    { id: "c3", name: "Luis", balance: -150, creditLimit: 100, history: [], lastActivityAt: tNow.toISOString() }
  ];
  assert("Ledger - filterClients 'overdue' filtra solo morosos", ["c1"], filterClients(portfolio, { filter: "overdue", overdueDays: 15, nowMs: refMs }).map(c => c.id));
  assert("Ledger - filterClients 'overlimit' filtra excedidos", ["c3"], filterClients(portfolio, { filter: "overlimit", globalCreditLimit: 100 }).map(c => c.id));

  const summary = summarizePortfolio(portfolio, { globalCreditLimit: 100, overdueDays: 15, nowMs: refMs });
  assert("Ledger - summarizePortfolio totalDebt", 230.55, summary.totalDebt);
  assert("Ledger - summarizePortfolio debtorsCount", 2, summary.debtorsCount);
  assert("Ledger - summarizePortfolio overdueCount", 1, summary.overdueCount);

  // 8. WhatsApp, Collection Summary & RFC-4180 CSV
  const waAnon = buildWhatsAppMessage(staleClient, { storeName: "Bodega Sol", currencyCode: "PEN", paymentPhone: "999888777", anonymize: true, dateStr: "14/12/2026" });
  assert("WhatsApp - Anonimizado oculta nombre real", false, waAnon.includes("Carlos Gómez"));
  assert("WhatsApp - Anonimizado incluye código y teléfono pago", true, waAnon.includes("Cliente #001") && waAnon.includes("999888777"));

  const colSum = buildCollectionSummary([staleClient], { storeName: "Bodega Sol", currencyCode: "PEN", overdueDays: 15, nowMs: refMs });
  assert("Cobranza - Incluye etiqueta [Moroso 39d]", true, colSum.includes("[Moroso 39d]"));

  const csv = buildClientsCsv([{ code: "001", name: 'Pérez, "Don" Juan', phone: "999", balance: -10.5, creditLimit: 100, history: [1], lastActivityAt: "2026-12-01" }], "PEN");
  assert("CSV - Empieza con BOM UTF-8", true, csv.startsWith("\uFEFF"));
  assert("CSV - Escapa comas y comillas según RFC-4180", true, csv.includes('"Pérez, ""Don"" Juan"'));

  console.log(`\n=== RESUMEN DE PRUEBAS ===`);
  console.log(`Total: ${totalTests}`);
  console.log(`Pasaron: ${passedTests}`);
  console.log(`Fallaron: ${totalTests - passedTests}`);

  if (passedTests === totalTests) {
    console.log(`\n🎉 ¡Todas las pruebas unitarias pasaron exitosamente!`);
    process.exit(0);
  } else {
    console.error(`\n❌ Se encontraron fallas en las pruebas unitarias.`);
    process.exit(1);
  }

} catch (e) {
  console.error("Error catastrófico en la suite de pruebas:", e);
  process.exit(1);
}
