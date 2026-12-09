# InventoryPilot — Smart Inventory & Demand Forecasting

<p>
  <strong>A full-stack inventory management, sales tracking, and demand forecasting platform</strong><br />
  Organized across three progressive evaluation &amp; application modules: <code>CE1</code> (Vanilla Web + JSON API), <code>CE2</code> (MVC Backend), and <code>FE</code> (React Frontend).
</p>

![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js&logoColor=white)
![MongoDB](https://img.shields.io/badge/Database-MongoDB%20%2F%20Mongoose-47A248?style=flat-square&logo=mongodb&logoColor=white)
![React](https://img.shields.io/badge/Frontend-React%2019%20%2B%20Vite-61DAFB?style=flat-square&logo=react&logoColor=black)

---

## Table of Contents

- [Repository Structure](#repository-structure)
- [Key Features](#key-features)
- [Module Overview & Quick Start](#module-overview--quick-start)
  - [1. CE1 — HTML, CSS, Vanilla JS & Storage API](#1-ce1--html-css-vanilla-js--storage-api)
  - [2. CE2 — Backend Project (MVC Structure)](#2-ce2--backend-project-mvc-structure)
  - [3. FE — React Frontend Project](#3-fe--react-frontend-project)
- [API Endpoints Summary](#api-endpoints-summary)
- [Environment Configuration](#environment-configuration)

---

## Repository Structure

```text
Inventory_management_system/
├── CE1/                         # Continuous Evaluation 1: Vanilla HTML/CSS/JS + JSON Storage API
│   ├── server.js                # Express static server + JSON file persistence API
│   ├── package.json
│   └── public/                  # Landing, Login, Signup, Dashboard (HTML, CSS, Vanilla JS)
│
├── CE2/                         # Continuous Evaluation 2: MVC Backend (Node.js, Express, MongoDB)
│   ├── server.js                # Express app entry point
│   ├── config/                  # MongoDB connection setup
│   ├── models/                  # Mongoose schemas (User, Store, Product, Category, Sale, Reorder, VoiceMessage)
│   ├── controllers/             # Resource business logic
│   ├── routes/                  # REST API route definitions
│   ├── middleware/              # JWT auth, Store/MPIN context, centralized error handler
│   └── scripts/                 # Database seed script
│
└── FE/                          # React Frontend Project (converted from CE1)
    ├── index.html
    ├── vite.config.js           # Vite dev server with /api proxy -> http://localhost:5000
    └── src/
        ├── pages/               # LandingPage, LoginPage, SignupPage, DashboardPage
        ├── components/          # Theme toggle & feature modals
        ├── context/             # AuthContext, ThemeContext, ToastContext
        ├── services/            # REST API client
        ├── styles/              # Light & dark theme styling
        └── utils/               # Validation, forecasting, analytics & voice command parser
```

---

## Key Features

| Feature | Description |
| :--- | :--- |
| **Live Inventory Dashboard** | Track total products, healthy vs. low-stock items, and cost value with live INR-to-USD conversion. |
| **Demand Forecasting** | Calculates moving-average daily demand from recent sales and computes reorder points (`demand × lead time + safety stock`). |
| **Multi-Store & MPIN Lock** | Manage multiple stores under one account, each optionally protected with a unique 4–6 digit MPIN. |
| **Sales & Profit Reports** | Record sales (with one-click `-1 Sold` and `Undo`), inspect daily/all-time revenue & profit, and print sales reports. |
| **Supplier Reordering** | Support multiple suppliers per product, calculate reorder bills, and restock inventory automatically. |
| **Voice Commands & Notes** | Record voice memos with speech-to-text transcription that auto-detects `sale` and `reorder` commands. |
| **Light & Dark Theme** | Instant theme switching across landing, auth, and dashboard views. |

---

## Module Overview & Quick Start

### 1. `CE1/` — HTML, CSS, Vanilla JS & Storage API

Standalone continuous evaluation project built with semantic HTML, CSS, vanilla JavaScript ES modules, and an Express REST API backed by JSON file storage (`CE1/data/db.json`).

```bash
cd CE1
npm install
npm start
```

Open **`http://localhost:5001`** in your browser.

---

### 2. `CE2/` — Backend Project (MVC Structure)

Production-style Node.js + Express + Mongoose REST API organized strictly with the **Model–View–Controller (MVC)** pattern.

```bash
cd CE2
npm install

# Optional: configure CE2/.env (copy from CE2/.env.example) and seed sample data
npm run seed

# Start development server
npm run dev
```

API server runs at **`http://localhost:5000`** (`GET /api/health`, `GET /api`).  
See [`CE2/README.md`](./CE2/README.md) for detailed backend and MongoDB setup documentation.

---

### 3. `FE/` — React Frontend Project

React 19 + Vite single-page application converted from the `CE1` vanilla JavaScript frontend. Vite automatically proxies `/api` requests to `CE2` on port `5000`.

```bash
# Make sure CE2 is running on port 5000, then:
cd FE
npm install
npm run dev
```

Frontend runs at **`http://localhost:5173`**.

To build for production and serve through `CE2`:

```bash
cd FE
npm run build
```

---

## API Endpoints Summary

| Resource | Base Path | Supported Operations |
| :--- | :--- | :--- |
| **Health** | `/api/health` | `GET` server & database status |
| **Auth** | `/api/auth` | `POST /register`, `POST /login`, `GET /me` |
| **Stores** | `/api/stores` | `GET`, `POST`, `PUT /:id`, `PUT /:id/mpin`, `POST /:id/verify-mpin`, `DELETE /:id` |
| **Products** | `/api/products` | `GET` (search/filter/sort), `GET /:id`, `POST`, `PUT /:id`, `DELETE /:id` |
| **Categories** | `/api/categories` | `GET`, `POST`, `DELETE /:id` |
| **Sales** | `/api/sales` | `GET`, `GET /product/:productId`, `POST`, `DELETE /:id` |
| **Reorders** | `/api/reorders` | `GET`, `POST`, `PUT /:id`, `DELETE /:id` |
| **Analytics** | `/api/analytics` | `GET /dashboard` |
| **Voice Notes** | `/api/voice-messages` | `GET`, `POST`, `PUT /:id`, `DELETE /:id` |

---

## Environment Configuration

Create `CE2/.env` based on `CE2/.env.example`:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/inventorypilot
JWT_SECRET=your_jwt_secret_key_here
JWT_EXPIRES_IN=7d
CLIENT_URL=*
```
