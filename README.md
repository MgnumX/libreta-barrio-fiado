# Libreta (Barrio Fiado)

Offline-first store credit PWA for neighborhood grocery shops (*bodegas*) in Peru. Replaces paper credit notebooks with a single command bar, local IndexedDB persistence, and WhatsApp collection receipts, with no backend server.

[![Tests](https://github.com/MgnumX/libreta-barrio-fiado/actions/workflows/tests.yml/badge.svg)](https://github.com/MgnumX/libreta-barrio-fiado/actions/workflows/tests.yml)

**Live PWA:** [mgnumx.github.io/libreta-barrio-fiado](https://mgnumx.github.io/libreta-barrio-fiado/) · **Case study:** [mgnumx.github.io/work/libreta-barrio-fiado](https://mgnumx.github.io/work/libreta-barrio-fiado/)

## Why Libreta

Cloud POS tools break when mobile signal drops and bury quick credit entries behind multiple screens. Libreta opens from the phone home screen, works offline via a Service Worker, and parses mixed Peruvian/LATAM number formats (`1,500.50` or `1.500,50`) plus diacritic-insensitive client names (`jose` matches `José`).

## Quick command syntax

Type directly into the search/command bar and press **Enter**:

| Command | Example | Effect |
| --- | --- | --- |
| Create customer | `+Carlos Gómez` | Adds a new customer ledger |
| Record credit (*fiado*) | `Juan -15.50 pan y arroz` | Adds a debt entry to matching customer |
| Record payment (*abono*) | `Carlos +20 abono yape` | Registers a payment toward balance |

## Architecture

- **Zero framework:** Vanilla ES modules (`app.js`, `db.js`, `parser.js`, `patch.js`, `ui.js`) + `styles.css`.
- **Offline storage:** IndexedDB (`LibretaBarrioDB_v2`) for clients and settings, plus JSON backup/restore.
- **Offline shell:** Service Worker (`sw.js`) caches app shell assets for offline use.

## Run locally & test

Requires Node.js 18+ for the unit test suite (no external npm dependencies):

```bash
npm test
```

To serve the static PWA locally:

```bash
python3 -m http.server 8080
```

## Status & limits

Active beta deployed on GitHub Pages. Data lives strictly in the device browser's IndexedDB: clearing browser storage without exporting a JSON backup deletes records, and multi-device sync is not implemented.

## License

MIT — see [LICENSE](LICENSE).
