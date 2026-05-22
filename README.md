# 📒 Libreta: Cuaderno de Barrio

Una aplicación sencilla, rápida y 100% offline diseñada para que los tenderos de barrio controlen sus cuentas de fiado y confianza sin complicaciones ni papeleo.

---

## ✨ Lo que hace la aplicación (Para Humanos)

*   **⚡ Registro en un segundo (Comandos Rápidos):** No necesitas navegar por menús lentos. Escribe directamente en el buscador del mostrador:
    *   `+Carlos Gómez` (crea un nuevo cliente).
    *   `carlos -15 pan y leche` (registra que Carlos te debe S/ 15).
    *   `carlos +10 abono` (registra que Carlos te pagó S/ 10).
*   **🔒 Privacidad en Recibos (WhatsApp):** Si activas la opción de privacidad, los recibos compartidos dirán `Cliente #003` en lugar del nombre completo. Así proteges la identidad de tus vecinos de miradas indiscretas.
*   **📱 QR Dinámico para cobrar rápido:** Ingresa tu número de Yape o Plin en los ajustes. La aplicación dibujará automáticamente un código QR con el monto exacto que te debe el cliente para que solo tenga que escanear y pagar.
*   **🔑 Bloqueo de seguridad con PIN:** Configura una clave de 4 dígitos para proteger tu libreta si sueles prestarle el celular a tus hijos o clientes.
*   **🔌 100% Offline (Sin Internet):** Todo se guarda de forma segura en la memoria de tu celular. Puedes usar la app en zonas rurales, sótanos o bodegas sin cobertura.
*   **💾 Copia de Respaldo:** Puedes descargar todas tus cuentas en un archivo y guardarlo en WhatsApp o en otra computadora para no perder tu información si cambias de teléfono.

---

## 🚀 Cómo empezar a usarla

1.  Abre la aplicación desde tu navegador: [https://mgnumx.github.io/libreta-barrio-fiado/](https://mgnumx.github.io/libreta-barrio-fiado/)
2.  **Instálala en tu celular:**
    *   En **Android**: Pulsa el aviso inferior *"Añadir a pantalla de inicio"*.
    *   En **iPhone**: Toca el botón compartir y selecciona *"Añadir a pantalla de inicio"*.
3.  Abre la app desde tu pantalla de inicio y empieza a registrar tus fiados.

---

## 🛠️ Detalles para programadores

Esta es una aplicación web estática pura (HTML5, Vanilla CSS y Javascript nativo con módulos ES6). No requiere compiladores, servidores complejos ni base de datos externa:

*   **Base de datos:** IndexedDB (offline local).
*   **Librerías externas:** `qrcode.min.js` (generación de QR offline) y `lucide.js` (iconos).
*   **Servicio Offline:** Controlado por Service Worker (`sw.js`).
*   **Pruebas unitarias:** Corre `node test/run_tests.mjs` en tu terminal para validar el motor de coincidencia y parser de montos.
