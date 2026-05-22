# 📒 Libreta: Cuaderno de Fiado

A lightweight, mobile-first, and highly intuitive digital ledger designed for small, informal merchants ("almaceneros", "bodegueros", "tienderos") and neighbors in Latin America to track trust-based credit ("fiado"). 

This project bridges the gap between traditional informal neighborhood commerce and digital tracking tools, providing a friction-free experience modeled after familiar chat applications.

---

## ⚡ Key Features

*   **Friction-Free Quick Commands (Command Console):**
    *   Designed for busy shopkeepers working at the counter. Instead of navigating menus, they can type directly into the search bar:
        *   `+Carlos` (creates a new client named Carlos)
        *   `carlos -1500 coca y yerba` (adds a $1,500 debt to Carlos with a concept description)
        *   `carlos +1000 abono` (registers a $1,000 payment)
    *   The app uses fuzzy matching to find the client and record the transaction in one keystroke.
*   **Shareable Digital Receipts & Mock QR Payments:**
    *   Generates a clean, thermal-paper-style invoice summarizing the client's current balance and recent transactions.
    *   Includes a mock QR code for instant digital payments (simulating Mercado Pago, Yape, Nequi, etc.).
    *   Features a one-click button to share the account summary directly to WhatsApp or copy it to the clipboard.
*   **100% Mobile & Desktop Responsive:**
    *   **On Desktop:** A split-pane dashboard displaying the active client list on the left and the detailed account ledger on the right.
    *   **On Mobile:** A bottom navigation bar mimicking modern messaging apps, swapping between lists and detail views with smooth, native-like sliding behaviors.
*   **Offline First:**
    *   Persists all data to `localStorage`. The app works fully offline and loads instantly, ensuring zero downtime for busy shops in areas with poor internet connection.

---

## 🎨 Visual & UX Design Decisions

*   **Warm Trust-based Palette:** Instead of the cold, intimidating colors of traditional banking apps, `Libreta` uses warm greens (trust and payment), slate grays, and soft terracotta colors to represent the warmth and community trust of neighborhood stores.
*   **Accessibility First:** Large text, contrasting colors, and touch-friendly interactive buttons make the app easy to read and tap under bright store lights or on low-end mobile devices.
*   **Simplicity Over Bloat:** No charts, no complex settings, no financial jargon. The app uses the terms people use on the street: "Debe" (Owes), "Abono" (Payment), and "Fiado" (Credit).

---

## 🛠️ Technical Highlights

### 1. Fuzzy Text Command Interpreter
To parse user commands instantly from the search bar, the app implements a custom regular expression match:
```javascript
const regex = /\s([+-])(\d+)(?:\s+(.+))?$/;
const match = str.match(regex);
```
This isolates the sign, the numeric amount, and the trailing concept details while extracting the target client's name from the preceding text, routing the operation through a fuzzy matcher that resolves names like "carlos" to "Carlos Gómez".

### 2. Mobile Bottom-Bar Navigation Architecture
To achieve high-quality mobile responsiveness, CSS variables and media query selectors dynamically reorganize the DOM. The layout shifts from a side-by-side grid to a single column driven by a state-controlled active class on the main wrapper:
```css
@media (max-width: 768px) {
  .workspace-grid.show-detail .sidebar-panel {
    display: none;
  }
  .workspace-grid.show-detail .detail-panel {
    display: flex;
  }
}
```

---

## 🚀 How to Run Locally

Since this is a client-side web application, you do not need complex compilation or build steps:

1. Clone or download this project.
2. Open `index.html` in any web browser.
3. To view the mobile layout, open the browser's developer tools (`F12`) and select the device toggle bar.

For a local development environment, you can run:
```bash
# Node.js
npx http-server .

# Python
python -m http.server 8000
```

---

## 📂 Project Structure

```text
libreta-barrio-fiado/
├── index.html       # Mobile-first document structure & modals
├── styles.css       # Responsive grid system, warm theme, & bottom bar
├── app.js           # LocalStorage database, command parser, & event listeners
└── README.md        # Documentation and product overview
```

---

## 📈 Scalability Roadmap

This project is structured to grow from a simple MVP to a production-scale neighborhood network:

1.  **Database Synchronization (Phase 2):** Swap `localStorage` with a serverless backend database (e.g., Supabase or Firebase) to support multi-device synchronization and shopkeeper teams.
2.  **Client-Facing Portal (Phase 3):** Generate a unique URL or QR code that merchants can print. Neighbors scan the code to view their live account balances on their own phones without logging in.
3.  **Real Payment Integrations (Phase 4):** Connect real LATAM payment APIs (Mercado Pago, Yape, Nequi, Pix) to turn the mock QR codes into functional payment gateways, automatically settling debts upon payment confirmation.
