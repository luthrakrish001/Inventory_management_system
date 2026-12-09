# InventoryPilot — CE2 (MVC Backend API)

REST API backend for **InventoryPilot**, built with **Node.js**, **Express**, **MongoDB (Mongoose)**, and **JWT authentication** following the **MVC** architecture.

---

## Architecture

```text
CE2/
├── .env.example                 # Environment variables template
├── nodemon.json                 # Nodemon watch config
├── package.json                 # Backend dependencies & scripts
├── server.js                    # Express server entry point
│
├── config/
│   └── db.js                    # MongoDB Mongoose connection & events
│
├── models/
│   ├── User.js                  # User authentication model (bcrypt hashed)
│   ├── Store.js                 # Store model with optional MPIN lock hash
│   ├── Product.js               # Product inventory & suppliers model
│   ├── Category.js              # Product category model
│   ├── Sale.js                  # Sales transaction model
│   ├── Reorder.js               # Supplier reorder log model
│   └── VoiceMessage.js          # Recorded voice memo & command metadata
│
├── controllers/
│   ├── authController.js        # Registration, login, profile
│   ├── storeController.js       # Multi-store management & MPIN verification
│   ├── productController.js     # Product CRUD, search, filtering & sorting
│   ├── categoryController.js    # Category CRUD
│   ├── saleController.js        # Sale recording with stock deduction & undo
│   ├── reorderController.js     # Reorder placement with automatic restock
│   ├── analyticsController.js   # Inventory valuation & sales metrics
│   └── voiceMessageController.js# Voice message storage & status updates
│
├── routes/
│   ├── authRoutes.js            # /api/auth
│   ├── storeRoutes.js           # /api/stores
│   ├── productRoutes.js         # /api/products
│   ├── categoryRoutes.js        # /api/categories
│   ├── saleRoutes.js            # /api/sales
│   ├── reorderRoutes.js         # /api/reorders
│   ├── analyticsRoutes.js       # /api/analytics
│   └── voiceMessageRoutes.js    # /api/voice-messages
│
├── middleware/
│   ├── authMiddleware.js        # JWT protect & optionalAuth
│   ├── storeMiddleware.js       # Store & MPIN token validation
│   └── errorMiddleware.js       # 404 & centralized error handler
│
└── scripts/
    └── seed.js                  # Seeds demo user, categories & products
```

---

## Environment Variables (`CE2/.env`)

| Variable | Description | Example |
| :--- | :--- | :--- |
| `PORT` | Port the Express server listens on | `5000` |
| `NODE_ENV` | Application environment | `development` |
| `MONGODB_URI` | MongoDB local or Atlas connection string | `mongodb://127.0.0.1:27017/inventorypilot` |
| `JWT_SECRET` | Secret key for signing JWT tokens | `your_jwt_secret_key_here` |
| `JWT_EXPIRES_IN` | Token expiration duration | `7d` |
| `CLIENT_URL` | Allowed CORS origin | `*` |

---

## Getting Started

```bash
cd CE2
npm install
npm run seed    # Optional: populate sample data
npm run dev     # Development server with nodemon
```

Once running:
- **API Health**: `http://localhost:5000/api/health`
- **API Index**: `http://localhost:5000/api`

---

## REST API Endpoints

### Auth (`/api/auth`)
- `POST /api/auth/register` — Register a new account
- `POST /api/auth/login` — Authenticate and receive a JWT token
- `GET /api/auth/me` — Get authenticated user profile

### Stores (`/api/stores`)
- `GET /api/stores` — List stores (auto-creates `Main Store` if none exist)
- `POST /api/stores` — Create a store (optional 4–6 digit MPIN)
- `PUT /api/stores/:id` — Update store name or location
- `PUT /api/stores/:id/mpin` — Set, change, or remove store MPIN
- `POST /api/stores/:id/verify-mpin` — Verify MPIN and receive unlock token
- `DELETE /api/stores/:id` — Delete store and its inventory

### Products (`/api/products`)
- `GET /api/products` — List products (`?search=`, `?category=`, `?status=`, `?sortBy=`)
- `GET /api/products/:id` — Get single product
- `POST /api/products` — Create product
- `PUT /api/products/:id` — Update product
- `DELETE /api/products/:id` — Delete product and related sales/reorders

### Categories (`/api/categories`)
- `GET /api/categories` — List categories
- `POST /api/categories` — Create category
- `DELETE /api/categories/:id` — Delete category by ID or name

### Sales (`/api/sales`)
- `GET /api/sales` — List sales (`?date=YYYY-MM-DD`, `?productId=`)
- `GET /api/sales/product/:productId` — Product sales history
- `POST /api/sales` — Record sale & deduct stock
- `DELETE /api/sales/:id` — Delete sale & restore stock

### Reorders (`/api/reorders`)
- `GET /api/reorders` — List reorders
- `POST /api/reorders` — Place reorder & restock product
- `PUT /api/reorders/:id` — Update reorder status or notes
- `DELETE /api/reorders/:id` — Delete reorder (`?revertStock=true` supported)

### Analytics (`/api/analytics`)
- `GET /api/analytics/dashboard` — Inventory value, low-stock count, sales & reorder totals

### Voice Messages (`/api/voice-messages`)
- `GET /api/voice-messages` — List recorded voice notes
- `POST /api/voice-messages` — Save a voice recording & transcript
- `PUT /api/voice-messages/:id` — Update status (`New` / `Reviewed`) or transcript
- `DELETE /api/voice-messages/:id` — Delete voice note
