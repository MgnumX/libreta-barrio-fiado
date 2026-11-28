/**
 * LIBRETA: CUADERNO DE FIADO // NODE TEST SUITE
 * Runs parser, tokenizer and fuzzy match unit tests in Node.js
 */

import { parseAmount, parseCommandString, findMatchingClients, calculateSimilarityScore } from '../parser.js';
import { ClientRepository, importDatabaseBackup } from '../db.js';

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

  // 5. Backup restore tests using a small in-memory IndexedDB test double
  const storedData = {
    clients: [{ id: "existing-1", name: "Cliente existente", balance: -25, history: [] }],
    settings: new Map([["active_seller", "Papá"], ["pin_enabled", true], ["device_salt", "local-salt"]])
  };
  let indexedDBOpenCalls = 0;
  let failOnClientWrite = 0;
  const fakeDatabase = {
    transaction(storeNames, mode) {
      const transaction = { error: null, aborted: false };
      const workingData = {
        clients: [...storedData.clients],
        settings: new Map(storedData.settings)
      };
      const stores = Array.isArray(storeNames) ? storeNames : [storeNames];
      transaction.objectStore = (storeName) => {
        if (!stores.includes(storeName)) throw new Error(`Store ${storeName} is not in this transaction`);
        return {
          clear() {
            if (mode !== "readwrite") throw new Error("Readonly transaction");
            if (storeName === "clients") workingData.clients = [];
            else workingData.settings.clear();
          },
          put(value, key) {
            if (mode !== "readwrite") throw new Error("Readonly transaction");
            if (storeName === "clients") {
              if (failOnClientWrite > 0 && --failOnClientWrite === 0) throw new Error("Simulated storage failure");
              if (!value || typeof value.id !== "string" || !value.id) throw new Error("DataError: missing client id");
              const index = workingData.clients.findIndex(client => client.id === value.id);
              if (index === -1) workingData.clients.push(value);
              else workingData.clients[index] = value;
            } else {
              workingData.settings.set(key, value);
            }
          },
          getAll() {
            const request = { result: storeName === "clients" ? [...workingData.clients] : [...workingData.settings.values()] };
            queueMicrotask(() => request.onsuccess?.({ target: request }));
            return request;
          }
        };
      };
      transaction.abort = () => {
        transaction.aborted = true;
        transaction.error = new Error("Simulated transaction abort");
        queueMicrotask(() => transaction.onabort?.());
      };
      queueMicrotask(() => {
        if (transaction.aborted) return;
        if (mode === "readwrite") {
          storedData.clients = workingData.clients;
          storedData.settings = workingData.settings;
        }
        transaction.oncomplete?.();
      });
      return transaction;
    }
  };
  globalThis.indexedDB = {
    open() {
      indexedDBOpenCalls++;
      const request = { result: fakeDatabase };
      queueMicrotask(() => request.onsuccess?.({ target: request }));
      return request;
    }
  };

  let invalidBackupRejected = false;
  try {
    await importDatabaseBackup(JSON.stringify({ clients: [{ id: "broken-1" }] }));
  } catch {
    invalidBackupRejected = true;
  }
  assert("Respaldo inválido se rechaza antes de abrir IndexedDB", true, invalidBackupRejected && indexedDBOpenCalls === 0);
  assert("Respaldo inválido conserva los clientes existentes", [{ id: "existing-1", name: "Cliente existente", balance: -25, history: [] }], await ClientRepository.getAll());

  const restored = await importDatabaseBackup(JSON.stringify({
    clients: [{ id: "restored-1", name: "Cliente restaurado", balance: -10, history: [] }],
    settings: { active_seller: "Mamá" }
  }));
  assert("Respaldo válido termina la restauración", true, restored);
  assert("Respaldo válido reemplaza los clientes", [{ id: "restored-1", name: "Cliente restaurado", balance: -10, history: [] }], storedData.clients);
  assert("Respaldo válido actualiza los ajustes incluidos y conserva los locales", [["active_seller", "Mamá"], ["pin_enabled", true], ["device_salt", "local-salt"]], [...storedData.settings.entries()]);

  failOnClientWrite = 2;
  let failedRestoreRejected = false;
  try {
    await importDatabaseBackup(JSON.stringify({
      clients: [
        { id: "partial-1", name: "No debe guardarse", balance: 0, history: [] },
        { id: "partial-2", name: "Debe abortar", balance: 0, history: [] }
      ],
      settings: { active_seller: "Hijo" }
    }));
  } catch {
    failedRestoreRejected = true;
  }
  assert("Error de escritura aborta la restauración", true, failedRestoreRejected);
  assert("Error de escritura conserva los clientes previos", [{ id: "restored-1", name: "Cliente restaurado", balance: -10, history: [] }], storedData.clients);
  assert("Error de escritura conserva también los ajustes previos", [["active_seller", "Mamá"], ["pin_enabled", true], ["device_salt", "local-salt"]], [...storedData.settings.entries()]);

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
