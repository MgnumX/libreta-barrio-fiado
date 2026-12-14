# Changelog

## v2.0.0 - 2026-12-14

- **True 100% offline PWA:** Removed all external CDNs (Lucide, QRCode, Google Fonts); added inline SVG registry (`src/icons.js`), compressed PWA icons (468 KB -> 6.8 KB / 30 KB), and updated `sw.js` with offline navigation fallback.
- **Modular architecture:** Replaced monolithic `ui.js`, `db.js`, and legacy `patch.js` with `src/format.js`, `src/ledger.js`, `src/store.js`, `src/icons.js`, and `src/ui.js`.
- **Security & reliability:** Escaped all user-controlled strings against XSS, replaced `alert()`/`confirm()` with non-blocking toasts and modals, and added per-transaction deletion with balance recalculation and `Ctrl+Z` undo.
- **Product features:** Added 1-click demo loader, 7 LATAM/USD/EUR currencies, store name & local QR settings, `Morosos`/over-limit filters, **Cuentas por Cobrar** modal, and RFC-4180 CSV export.
- **Testing:** Expanded unit suite to 54 assertions (`npm test`) and added 5 Playwright E2E specs (`npm run test:e2e`) verifying offline reload, anti-XSS, and zero external requests.

## v1.0.0 - 2026-12-14

- Added `package.json` with `npm test` entrypoint and expanded parser edge-case assertions (28/28 passing).
- Added GitHub Actions CI (`Tests` workflow) running on Node 22.
- Added MIT `LICENSE` and updated `README.md`.
