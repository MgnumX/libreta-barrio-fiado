/**
 * LIBRETA: CUADERNO DE FIADO // DATABASE MODULE (IndexedDB)
 * Implements Repository Pattern for client records and configurations
 */

const DB_NAME = "LibretaBarrioDB_v2";
const DB_VERSION = 1;

let dbInstance = null;

// Opens IndexedDB connection
export function openDatabase() {
  return new Promise((resolve, reject) => {
    if (dbInstance) return resolve(dbInstance);

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      
      // Store 1: Clients database (Keyed by unique client ID)
      if (!db.objectStoreNames.contains("clients")) {
        db.createObjectStore("clients", { keyPath: "id" });
      }
      
      // Store 2: Settings database (Simple key/value store)
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings");
      }
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      reject("Error opening IndexedDB: " + event.target.error);
    };
  });
}

/**
 * Repository for Clients Data Access
 */
export const ClientRepository = {
  // Fetch all clients
  async getAll() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("clients", "readonly");
      const store = transaction.objectStore("clients");
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  },

  // Get specific client
  async get(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("clients", "readonly");
      const store = transaction.objectStore("clients");
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  // Save or update a client
  async save(client) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("clients", "readwrite");
      const store = transaction.objectStore("clients");
      const request = store.put(client);

      request.onsuccess = () => resolve(client);
      request.onerror = () => reject(request.error);
    });
  },

  // Delete a client
  async delete(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("clients", "readwrite");
      const store = transaction.objectStore("clients");
      const request = store.delete(id);

      request.onsuccess = () => resolve(true);
      request.onerror = () => reject(request.error);
    });
  },

  // Clear all clients (for resets/restores)
  async clearAll() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("clients", "readwrite");
      const store = transaction.objectStore("clients");
      const request = store.clear();

      request.onsuccess = () => resolve(true);
      request.onerror = () => reject(request.error);
    });
  }
};

/**
 * Repository for Settings Key/Value configuration
 */
export const SettingsRepository = {
  async get(key, defaultValue = null) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("settings", "readonly");
      const store = transaction.objectStore("settings");
      const request = store.get(key);

      request.onsuccess = () => resolve(request.result !== undefined ? request.result : defaultValue);
      request.onerror = () => reject(request.error);
    });
  },

  async set(key, value) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction("settings", "readwrite");
      const store = transaction.objectStore("settings");
      const request = store.put(value, key);

      request.onsuccess = () => resolve(value);
      request.onerror = () => reject(request.error);
    });
  }
};

/**
 * Import and Export Backup Helpers
 */
export async function exportDatabaseBackup() {
  const allClients = await ClientRepository.getAll();
  
  // Get main settings keys
  const pin = await SettingsRepository.get("app_pin", "");
  const yapePhone = await SettingsRepository.get("yape_phone", "");
  const yapeQrImage = await SettingsRepository.get("yape_qr_image", "");
  const sellerNames = await SettingsRepository.get("seller_names", ["Papá", "Mamá", "Hijo"]);
  const activeSeller = await SettingsRepository.get("active_seller", "Papá");
  const creditLimit = await SettingsRepository.get("credit_limit", 200);
  const warnThreshold = await SettingsRepository.get("warning_threshold", 50);

  const backupData = {
    metadata: {
      exportedAt: new Date().toISOString(),
      version: DB_VERSION
    },
    clients: allClients,
    settings: {
      app_pin: pin,
      yape_phone: yapePhone,
      yape_qr_image: yapeQrImage,
      seller_names: sellerNames,
      active_seller: activeSeller,
      credit_limit: creditLimit,
      warning_threshold: warnThreshold
    }
  };

  return JSON.stringify(backupData, null, 2);
}

export function validateDatabaseBackup(backupData) {
  if (!backupData || typeof backupData !== "object" || Array.isArray(backupData)) {
    throw new Error("Invalid backup format: expected an object");
  }
  if (!Array.isArray(backupData.clients)) {
    throw new Error("Invalid backup format: clients list missing");
  }

  const clientIds = new Set();
  backupData.clients.forEach((client, index) => {
    if (!client || typeof client !== "object" || Array.isArray(client)) {
      throw new Error(`Invalid backup format: client ${index + 1} must be an object`);
    }
    if (typeof client.id !== "string" || !client.id.trim()) {
      throw new Error(`Invalid backup format: client ${index + 1} has no valid id`);
    }
    if (typeof client.name !== "string" || !client.name.trim()) {
      throw new Error(`Invalid backup format: client ${client.id} has no valid name`);
    }
    if (client.balance !== undefined && (typeof client.balance !== "number" || !Number.isFinite(client.balance))) {
      throw new Error(`Invalid backup format: client ${client.id} has an invalid balance`);
    }
    if (client.history !== undefined && !Array.isArray(client.history)) {
      throw new Error(`Invalid backup format: client ${client.id} has invalid history`);
    }
    if (clientIds.has(client.id)) {
      throw new Error(`Invalid backup format: duplicate client id ${client.id}`);
    }
    clientIds.add(client.id);
  });

  if (backupData.settings !== undefined &&
      (!backupData.settings || typeof backupData.settings !== "object" || Array.isArray(backupData.settings))) {
    throw new Error("Invalid backup format: settings must be an object");
  }

  return backupData;
}

export async function importDatabaseBackup(jsonString) {
  try {
    const backupData = validateDatabaseBackup(JSON.parse(jsonString));
    const db = await openDatabase();

    // Clear and restore inside one transaction: IndexedDB rolls back every write on failure.
    const stores = backupData.settings === undefined ? ["clients"] : ["clients", "settings"];
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(stores, "readwrite");
      let settled = false;
      const fail = error => {
        if (settled) return;
        settled = true;
        reject(error);
      };
      transaction.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(true);
      };
      transaction.onerror = () => fail(transaction.error || new Error("IndexedDB restore failed"));
      transaction.onabort = () => fail(transaction.error || new Error("IndexedDB restore was aborted"));

      try {
        const clientsStore = transaction.objectStore("clients");
        clientsStore.clear();
        backupData.clients.forEach(client => clientsStore.put(client));

        if (backupData.settings !== undefined) {
          const settingsStore = transaction.objectStore("settings");
          Object.entries(backupData.settings).forEach(([key, value]) => settingsStore.put(value, key));
        }
      } catch (error) {
        try {
          transaction.abort();
        } catch {
          // The transaction may already be inactive; reject with the original write error.
        }
        fail(error);
      }
    });
  } catch (e) {
    console.error("Backup restoration failed", e);
    throw new Error("Error importing backup: " + e.message);
  }
}

/**
 * Seed Database with realistic initial LATAM data
 */
export async function seedMockDatabase() {
  const currentClients = await ClientRepository.getAll();
  if (currentClients.length > 0) return; // Already seeded

  const mockData = [
    {
      id: "c-mock-1",
      name: "Juan Delgado",
      phone: "+51999888777", // Peru format
      balance: -120, // Debt
      creditLimit: 250,
      code: "001",
      history: [
        { id: "h-1-1", type: "debt", amount: 150.50, concept: "Aceite Primor y arroz", date: new Date(Date.now() - 48 * 3600000).toLocaleString("es-PE"), createdBy: "Papá" },
        { id: "h-1-2", type: "pay", amount: 30.50, concept: "Abono a cuenta", date: new Date(Date.now() - 24 * 3600000).toLocaleString("es-PE"), createdBy: "Mamá" }
      ],
      lastActivity: new Date(Date.now() - 24 * 3600000).toLocaleString("es-PE")
    },
    {
      id: "c-mock-2",
      name: "María Quispe",
      phone: "+51987654321",
      balance: -45,
      creditLimit: 100,
      code: "002",
      history: [
        { id: "h-2-1", type: "debt", amount: 45, concept: "1 docena de huevos", date: new Date(Date.now() - 6 * 3600000).toLocaleString("es-PE"), createdBy: "Hijo" }
      ],
      lastActivity: new Date(Date.now() - 6 * 3600000).toLocaleString("es-PE")
    },
    {
      id: "c-mock-3",
      name: "Don José Carlos",
      phone: "",
      balance: -210, // Exceeds warning threshold and credit limit!
      creditLimit: 200,
      code: "003",
      history: [
        { id: "h-3-1", type: "debt", amount: 210, concept: "Garrafa de gas y pilas", date: new Date(Date.now() - 5 * 24 * 3600000).toLocaleString("es-PE"), createdBy: "Papá" }
      ],
      lastActivity: new Date(Date.now() - 5 * 24 * 3600000).toLocaleString("es-PE")
    },
    {
      id: "c-mock-4",
      name: "Elena Ramos",
      phone: "+51955112233",
      balance: 50, // Credit
      creditLimit: 150,
      code: "004",
      history: [
        { id: "h-4-1", type: "pay", amount: 100, concept: "Anticipo de compra", date: new Date(Date.now() - 72 * 3600000).toLocaleString("es-PE"), createdBy: "Mamá" },
        { id: "h-4-2", type: "debt", amount: 50, concept: "Azúcar y fideos", date: new Date(Date.now() - 48 * 3600000).toLocaleString("es-PE"), createdBy: "Hijo" }
      ],
      lastActivity: new Date(Date.now() - 48 * 3600000).toLocaleString("es-PE")
    }
  ];

  for (const client of mockData) {
    await ClientRepository.save(client);
  }
}
