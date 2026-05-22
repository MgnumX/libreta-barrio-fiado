/**
 * LIBRETA: CUADERNO DE FIADO // ENTRY POINT ARCHITECT
 * Initializes the IndexedDB interface and registers the Service Worker for PWA compliance.
 */

import { initUI } from './ui.js';

// Initialize when DOM is fully parsed
document.addEventListener("DOMContentLoaded", () => {
  // Initialize UI controls and state
  initUI().then(() => {
    console.log("Libreta: Cuaderno de Barrio initialized successfully.");
  }).catch(err => {
    console.error("Initialization failed:", err);
  });

  // Register PWA Service Worker for offline availability
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("sw.js")
        .then(reg => {
          console.log("Service Worker registered successfully with scope:", reg.scope);
        })
        .catch(err => {
          console.warn("Service Worker registration failed:", err);
        });
    });
  }
});
