# Libreta (Barrio Fiado)

Zero-dependency, 100% offline-first store credit PWA for neighborhood shops (*bodegas*) across Latin America. Replaces paper credit notebooks with a command bar, local IndexedDB persistence, overdue tracking, CSV export, and WhatsApp collection receipts.

[![Tests](https://github.com/MgnumX/libreta-barrio-fiado/actions/workflows/tests.yml/badge.svg)](https://github.com/MgnumX/libreta-barrio-fiado/actions/workflows/tests.yml)

**Live PWA:** [mgnumx.github.io/libreta-barrio-fiado](https://mgnumx.github.io/libreta-barrio-fiado/) · **Case study:** [mgnumx.github.io/work/libreta-barrio-fiado](https://mgnumx.github.io/work/libreta-barrio-fiado/)

![Libreta desktop workspace showing overdue client alert, credit limit bar, and quick command input](assets/preview-desktop.png)

## Why Libreta

Cloud POS apps stall when mobile signal drops and lock simple credit entries behind multi-screen menus. Libreta loads zero external CDNs (all SVG icons, styles, and logic ship locally), installs from any phone browser, and includes a one-click demo dataset (**Cargar bodega demo**) so evaluators can test every workflow in seconds.

## Key capabilities

- **True 100% offline PWA:** Zero external runtime requests, Service Worker (`sw.js`) cache-first with navigation fallback, and compressed local icons.
- **Quick command bar (`/`):** Create customers, record credit (*fiado*), and log payments (*abono*) with mixed LATAM decimals (`1,500.50` or `1.500,50`) and diacritic-insensitive matching (`jose` matches `José`).
- **Collections & CSV export:** Filter by `Con deuda`, `Límite`, or `Morosos` (configurable overdue days), copy a formatted WhatsApp collection summary, or download an RFC-4180 UTF-8 CSV for Excel.
- **Multi-currency LATAM settings:** Switch between `PEN (S/)`, `MXN`, `COP`, `ARS`, `CLP`, `USD`, and `EUR`, customize store name, and store a local payment QR image.
- **Safe ledger & Undo:** Delete individual transactions with automatic balance recalculation, 5.5-second Undo (`Ctrl+Z`), and XSS-escaped rendering.

| Desktop & mobile responsive views |
| --- |
| <img src="assets/preview-mobile.png" alt="Libreta mobile view showing client list, filter chips, and overdue badges" width="320"> |

## Quick command syntax

Type in the search/command bar and press **Enter** (press `/` anywhere to focus):

| Command | Example | Effect |
| --- | --- | --- |
| Create customer | `+Carlos Gómez` | Adds a new customer ledger |
| Record credit (*fiado*) | `juan -15.50 pan y arroz` | Adds a debt entry to matching customer |
| Record payment (*abono*) | `juan +20 abono yape` | Registers a payment toward balance |

## Architecture

```text
index.html, styles.css, sw.js, app.js
parser.js              # Command tokenizer, LATAM decimal parser, fuzzy match
src/
  icons.js             # Inline SVG icon registry (zero CDN)
  format.js            # Anti-XSS escaping, multi-currency, WhatsApp & RFC-4180 CSV
  ledger.js            # Pure balance, over-limit, overdue & portfolio logic
  store.js             # IndexedDB (LibretaBarrioDB_v2) + JSON backup + 5-client demo
  ui.js                # DOM controller, modals, filters & keyboard shortcuts
test/
  run_tests.mjs        # 54 zero-dependency Node unit tests
  e2e.spec.mjs         # 5 Playwright E2E specs (including offline reload & anti-XSS)
```

## Run locally & test

Requires Node.js 18+ (`npm test` requires zero installed packages):

```bash
npm test              # 54 unit tests (parser, ledger, CSV, XSS, currency)
npm install
npm run test:e2e      # 5 Playwright E2E specs (0 external requests + offline reload)
```

Serve locally for manual testing:

```bash
node test/serve.mjs   # http://127.0.0.1:4173
```

## Status & limits

Active `v2.0.0` deployed on GitHub Pages. Data lives strictly in the device browser's IndexedDB: clearing browser storage without downloading a JSON backup deletes records, and multi-device cloud sync is intentionally out of scope.

## License

MIT — see [LICENSE](LICENSE).
