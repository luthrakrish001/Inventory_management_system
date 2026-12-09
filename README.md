# InventoryPilot — Project Structure

InventoryPilot is a smart inventory management and demand forecasting system organized into three evaluation/project folders:

```
Inventory_management_system-main/
├── CE1/    # Continuous Evaluation 1: HTML, CSS, Vanilla JS + JSON Storage API
├── CE2/    # Continuous Evaluation 2: MVC Backend Project (Node.js, Express, MongoDB)
└── FE/     # Frontend: React (Vite) Frontend Project converted from CE1
```

---

## 1. `CE1/` — HTML, CSS, Vanilla JavaScript & Storage API
Your first continuous evaluation project:
- `CE1/public/`: Static HTML (`index.html`, `login.html`, `signup.html`, `dashboard.html`), CSS (`css/style.css`), and Vanilla JS (`js/*.js`).
- `CE1/server.js`: Express server serving the static frontend and providing REST API endpoints persisted to `CE1/data/db.json`.

Run CE1:
```bash
cd CE1
npm install
npm start
```
Then open `http://localhost:5001`.

---

## 2. `CE2/` — Backend Project (MVC Structure)
Complete backend API built with Express and MongoDB/Mongoose following the MVC architecture:
- `CE2/config/db.js` — Database connection
- `CE2/models/` — Mongoose models (`User`, `Store`, `Product`, `Category`, `Sale`, `Reorder`, `VoiceMessage`)
- `CE2/controllers/` — Business logic per resource
- `CE2/routes/` — Express route definitions (`/api/auth`, `/api/stores`, `/api/products`, `/api/categories`, `/api/sales`, `/api/reorders`, `/api/analytics`, `/api/voice-messages`)
- `CE2/middleware/` — JWT auth, store/MPIN scoping, and centralized error handling
- `CE2/scripts/seed.js` — Database seed script

Run CE2:
```bash
cd CE2
npm install
npm run dev
```
Backend runs at `http://localhost:5000`.

---

## 3. `FE/` — React Frontend Project
React 19 + Vite frontend converted from the `CE1` vanilla JavaScript application:
- `FE/src/pages/` — `LandingPage`, `LoginPage`, `SignupPage`, `DashboardPage`
- `FE/src/components/modals/` — `ProductModal`, `SaleModal`, `ReorderModal`, `CategoriesModal`, `VoiceMessageModal`, `StoresModal`, `StoreMpinModal`
- `FE/src/context/` — `AuthContext`, `ThemeContext`, `ToastContext`
- `FE/src/services/api.js` — API client proxying `/api` to `CE2` (`http://localhost:5000`)

Run FE:
```bash
cd FE
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.
