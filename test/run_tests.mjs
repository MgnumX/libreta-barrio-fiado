/**
 * LIBRETA: CUADERNO DE FIADO // NODE TEST SUITE
 * Runs parser, tokenizer and fuzzy match unit tests in Node.js
 */

import { parseAmount, parseCommandString, findMatchingClients, calculateSimilarityScore } from '../parser.js';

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
