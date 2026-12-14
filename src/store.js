/**
 * LIBRETA: INDEXEDDB STORE & BACKUP MODULE
 * Preserves LibretaBarrioDB_v2 schema for backwards compatibility.
 */

const DB_NAME = "LibretaBarrioDB_v2";
const DB_VERSION = 1;

let dbInstance = null;

export const DEFAULT_SETTINGS = {
  store_name: "Mi Bodega",
  currency_code: "PEN",
  credit_limit: 200,
  warning_threshold: 50,
  overdue_days: 15,
  yape_phone: "",
  yape_qr_image: "",
  active_seller: "Caja"
};

export function openDatabase() {
  return new Promise((resolve, reject) => {
    if (dbInstance) return resolve(dbInstance);

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains("clients")) {
        db.createObjectStore("clients", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("settings")) {
        db.createObjectStore("settings");
      }
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      resolve(dbInstance);
    };

    request.onerror = (event) => {
      reject(new Error("Error opening IndexedDB: " + event.target.error));
    };
  });
}

export const ClientRepository = {
  async getAll() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("clients", "readonly");
      const req = tx.objectStore("clients").getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  },

  async get(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("clients", "readonly");
      const req = tx.objectStore("clients").get(id);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async save(client) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("clients", "readwrite");
      const req = tx.objectStore("clients").put(client);
      req.onsuccess = () => resolve(client);
      req.onerror = () => reject(req.error);
    });
  },

  async delete(id) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("clients", "readwrite");
      const req = tx.objectStore("clients").delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  },

  async clearAll() {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("clients", "readwrite");
      const req = tx.objectStore("clients").clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }
};

export const SettingsRepository = {
  async get(key, defaultValue = null) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("settings", "readonly");
      const req = tx.objectStore("settings").get(key);
      req.onsuccess = () => resolve(req.result !== undefined ? req.result : defaultValue);
      req.onerror = () => reject(req.error);
    });
  },

  async set(key, value) {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("settings", "readwrite");
      const req = tx.objectStore("settings").put(value, key);
      req.onsuccess = () => resolve(value);
      req.onerror = () => reject(req.error);
    });
  },

  async getAll() {
    const result = { ...DEFAULT_SETTINGS };
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      result[key] = await this.get(key, DEFAULT_SETTINGS[key]);
    }
    return result;
  }
};

export async function exportDatabaseBackup() {
  const clients = await ClientRepository.getAll();
  const settings = await SettingsRepository.getAll();
  return JSON.stringify(
    {
      metadata: {
        exportedAt: new Date().toISOString(),
        version: DB_VERSION,
        app: "libreta-barrio-fiado"
      },
      clients,
      settings
    },
    null,
    2
  );
}

export async function importDatabaseBackup(jsonString) {
  const backupData = JSON.parse(jsonString);
  if (!backupData || !Array.isArray(backupData.clients)) {
    throw new Error("Formato inválido: falta la lista de clientes");
  }

  await ClientRepository.clearAll();
  for (const client of backupData.clients) {
    if (!client || typeof client.name !== "string" || !client.id) continue;
    await ClientRepository.save(client);
  }

  if (backupData.settings && typeof backupData.settings === "object") {
    for (const [key, val] of Object.entries(backupData.settings)) {
      await SettingsRepository.set(key, val);
    }
  }
  return true;
}

export function getDemoClients(nowMs = Date.now()) {
  const ago = (hours) => {
    const d = new Date(nowMs - hours * 3600000);
    return {
      iso: d.toISOString(),
      label: d.toLocaleString("es-PE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      })
    };
  };

  const t1 = ago(48);
  const t2 = ago(18);
  const t3 = ago(6);
  const t4 = ago(21 * 24);
  const t5 = ago(72);
  const t6 = ago(36);

  return [
    {
      id: "demo-1",
      name: "Juan Delgado",
      phone: "+51999888777",
      balance: -120.5,
      creditLimit: 250,
      code: "001",
      history: [
        { id: "h-1-1", type: "debt", amount: 150.5, concept: "Aceite Primor y arroz 5kg", date: t1.label, timestamp: t1.iso, createdBy: "Caja" },
        { id: "h-1-2", type: "pay", amount: 30, concept: "Abono Yape", date: t2.label, timestamp: t2.iso, createdBy: "Caja" }
      ],
      lastActivity: t2.label,
      lastActivityAt: t2.iso
    },
    {
      id: "demo-2",
      name: "María Quispe",
      phone: "+51987654321",
      balance: -45,
      creditLimit: 100,
      code: "002",
      history: [
        { id: "h-2-1", type: "debt", amount: 45, concept: "1 docena de huevos y pan", date: t3.label, timestamp: t3.iso, createdBy: "Caja" }
      ],
      lastActivity: t3.label,
      lastActivityAt: t3.iso
    },
    {
      id: "demo-3",
      name: "Don José Carlos",
      phone: "+51944221100",
      balance: -245,
      creditLimit: 200,
      code: "003",
      history: [
        { id: "h-3-1", type: "debt", amount: 245, concept: "Balón de gas y abarrotes", date: t4.label, timestamp: t4.iso, createdBy: "Caja" }
      ],
      lastActivity: t4.label,
      lastActivityAt: t4.iso
    },
    {
      id: "demo-4",
      name: "Elena Ramos",
      phone: "+51955112233",
      balance: 50,
      creditLimit: 150,
      code: "004",
      history: [
        { id: "h-4-1", type: "pay", amount: 100, concept: "Anticipo semanal", date: t5.label, timestamp: t5.iso, createdBy: "Caja" },
        { id: "h-4-2", type: "debt", amount: 50, concept: "Azúcar y fideos", date: t6.label, timestamp: t6.iso, createdBy: "Caja" }
      ],
      lastActivity: t6.label,
      lastActivityAt: t6.iso
    },
    {
      id: "demo-5",
      name: "Vecino Luis Paredes",
      phone: "",
      balance: 0,
      creditLimit: 150,
      code: "005",
      history: [
        { id: "h-5-1", type: "debt", amount: 32, concept: "Gaseosa y galletas", date: t5.label, timestamp: t5.iso, createdBy: "Caja" },
        { id: "h-5-2", type: "pay", amount: 32, concept: "Cancelado en efectivo", date: t2.label, timestamp: t2.iso, createdBy: "Caja" }
      ],
      lastActivity: t2.label,
      lastActivityAt: t2.iso
    }
  ];
}

export async function loadDemoDatabase() {
  const demo = getDemoClients();
  await ClientRepository.clearAll();
  for (const client of demo) {
    await ClientRepository.save(client);
  }
  return demo;
}
