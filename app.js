/**
 * LIBRETA: CUADERNO DE FIADO // ENTRY POINT
 */

import { initUI } from './src/ui.js';

document.addEventListener("DOMContentLoaded", () => {
  initUI().catch((err) => {
    console.error("Initialization failed:", err);
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch((err) => {
        console.warn("Service Worker registration failed:", err);
      });
    });
  }
});
