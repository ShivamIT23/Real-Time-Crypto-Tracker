# Real-Time Crypto Tracker

A real-time cryptocurrency price tracker powered by a Go WebSocket backend streaming live Binance trade updates and a Next.js frontend dashboard.

## Architecture

- **Backend (`backend/`):** Go (`chi/v5`, `gorilla/websocket`) service that connects to Binance WebSocket trade streams (`wss://stream.binance.com:9443`) and broadcasts price snapshots every 2 seconds over WebSocket hubs.
- **Frontend (`frontend/`):** Next.js 16 (App Router), React 19, and Tailwind CSS v4 dashboard displaying live prices across 5 asset categories.

## Live Endpoints

- **Backend WebSocket API:** `wss://real-time-api.shivam-gupta.in`
- **Frontend:**
  - `https://real-time-crypto.shivam-gupta.in`
  - `https://real-time-crypto-tracker-six.vercel.app`

### WebSocket Routes

| Route | Category |
| :--- | :--- |
| `/ws/main` (and `/ws`) | Core Assets (BTC, ETH, SOL, BNB, XRP, ADA, DOGE, TRX, DOT, LTC) |
| `/ws/market` | L1 Market (AVAX, NEAR, ATOM, SUI, APT, FTM, ALGO, HBAR, ICP, VET) |
| `/ws/eth` | ETH Ecosystem & DeFi (LINK, UNI, POL, PEPE, SHIB, ARB, OP, LDO, AAVE, MKR) |
| `/ws/sol` | SOL Ecosystem & Memes (JUP, PYTH, RENDER, BONK, WIF, RAY, JTO, POPCAT, TNSR) |
| `/ws/trending` | AI & Emerging Tokens (FET, TAO, FLOKI, TURBO, BOME, MEW, BRETT, MOG, NEIRO) |

### Allowed Origins (CORS & WebSocket)

Configured in `backend/internal/handlers/ws.go` and `backend/main.go`:
- `https://real-time-crypto.shivam-gupta.in`
- `https://real-time-crypto-tracker-six.vercel.app`
- `http://localhost:3000`

## Local Development

### Backend (Go 1.25+)

```bash
cd backend
go run .
```

Runs on `http://localhost:8080`.

### Frontend (Next.js)

```bash
cd frontend
bun install
bun dev
```

Runs on `http://localhost:3000`.
