# InventoryPilot — CE1 (HTML, CSS, Vanilla JavaScript & Data Storage API)

## Structure

```
CE1/
├── package.json
├── server.js              # Express static server + JSON storage REST API
├── data/
│   └── db.json            # Auto-created JSON data storage
└── public/
    ├── index.html         # Landing page
    ├── login.html         # Login page
    ├── signup.html        # Signup page
    ├── dashboard.html     # InventoryPilot dashboard & modals
    ├── css/
    │   └── style.css      # Application styles (light/dark theme)
    └── js/
        ├── api.js         # Fetch client for /api endpoints
        ├── auth.js        # Login & Signup validation/handlers
        ├── dashboard.js   # Dashboard UI & CRUD interactions
        ├── landing.js     # Landing page session handling
        ├── theme.js       # Light/dark theme toggle
        └── utils.js       # Validation, forecasting, analytics, voice parser
```

## Run

```bash
npm install
npm start
```

Open `http://localhost:5001`.
