/**
 * LIBRETA: CUADERNO DE FIADO // PARSER MODULE
 * Tokenizes natural language inputs, sanitizes decimals, and runs client matches
 */

/**
 * Parses numeric strings supporting LATAM formats (e.g., 1,500.50 or 1500,50)
 */
export function parseAmount(amountStr) {
  if (!amountStr) return 0;
  
  // Clean spaces
  let cleaned = amountStr.trim();
  
  // Detect European/LATAM comma decimal: e.g. "1500,50" vs "1.500,50"
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");
  
  if (hasComma && hasDot) {
    // Both separators exist (e.g., "1,500.50" or "1.500,50")
    if (cleaned.indexOf(",") < cleaned.indexOf(".")) {
      // Comma is thousands, dot is decimal (e.g., 1,500.50)
      cleaned = cleaned.replace(/,/g, "");
    } else {
      // Dot is thousands, comma is decimal (e.g., 1.500,50)
      cleaned = cleaned.replace(/\./g, "").replace(",", ".");
    }
  } else if (hasComma) {
    // Only comma exists (e.g., "1500,50" or "1,500")
    const parts = cleaned.split(",");
    if (parts[1].length === 3) {
      // Likely thousands separator (e.g. "1,500")
      cleaned = cleaned.replace(/,/g, "");
    } else {
      // Likely decimal separator (e.g. "1500,50")
      cleaned = cleaned.replace(",", ".");
    }
  } else if (hasDot) {
    // Only dot exists (e.g., "1500.50" or "1.500")
    const parts = cleaned.split(".");
    if (parts[1].length === 3 && parseFloat(parts[0]) < 1000) {
      // Likely thousands separator (e.g. "1.500")
      cleaned = cleaned.replace(/\./g, "");
    }
  }
  
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Tokenizer results structure:
 * {
 *   isClientCreate: boolean,
 *   isTransaction: boolean,
 *   clientName: string,
 *   action: "+" | "-" | null,
 *   amount: number,
 *   concept: string
 * }
 */
export function parseCommandString(inputStr) {
  const str = inputStr.trim();
  const result = {
    isClientCreate: false,
    isTransaction: false,
    clientName: "",
    action: null,
    amount: 0,
    concept: ""
  };

  if (str.length < 2) return result;

  // 1. Client creation: starting with "+" (e.g., "+Carlos Gómez")
  if (str.startsWith("+")) {
    const name = str.substring(1).trim();
    if (name.length >= 2) {
      result.isClientCreate = true;
      result.clientName = name;
    }
    return result;
  }

  // 2. Transaction matching: "Name +50 concept" or "Name -1,200.50 concept"
  // Look for the transaction operation token: space + sign (+/-) + digits/separators
  const txRegex = /\s([+-])\s*([\d.,]+\b|\d+)(?:\s+(.+))?$/i;
  const match = str.match(txRegex);

  if (match) {
    result.isTransaction = true;
    result.action = match[1];
    result.amount = parseAmount(match[2]);
    result.concept = match[3] ? match[3].trim() : "";
    result.clientName = str.substring(0, match.index).trim();
  }

  return result;
}

/**
 * Fuzzy matches a name segment against the active client list
 * Returns array of matches
 */
export function findMatchingClients(nameSegment, clientsList) {
  const query = nameSegment.toLowerCase().trim();
  if (!query) return [];

  // Remove diacritics (tildes) for robust comparison
  const normalize = (text) => 
    text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  const normalizedQuery = normalize(query);

  // Strategy 1: Exact matches (ignoring casing and tildes)
  let matches = clientsList.filter(c => normalize(c.name) === normalizedQuery);
  if (matches.length === 1) return matches;

  // Strategy 2: Contains matches (ignoring casing/tildes)
  matches = clientsList.filter(c => normalize(c.name).includes(normalizedQuery));

  // Sort so prefix matches are ranked first, followed by alphabetical order
  matches.sort((a, b) => {
    const aStarts = normalize(a.name).startsWith(normalizedQuery);
    const bStarts = normalize(b.name).startsWith(normalizedQuery);
    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;
    return a.name.localeCompare(b.name);
  });

  return matches;
}

/**
 * Calculates similarity score (0.0 to 1.0) between query and clientName
 */
export function calculateSimilarityScore(query, clientName) {
  if (!query || !clientName) return 0;

  const normalize = (text) => 
    text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

  const q = normalize(query);
  const n = normalize(clientName);

  if (q === n) return 1.0;

  if (n.startsWith(q)) {
    return q.length / n.length;
  }

  if (n.includes(q)) {
    return 0.8 * (q.length / n.length);
  }

  return 0;
}

