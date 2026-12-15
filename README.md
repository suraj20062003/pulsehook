# 〰️ PulseHook — Real-Time Webhook Dashboard (MERN Stack)

PulseHook is a high-performance MERN stack developer tool designed to capture, log, inspect, and visualize incoming webhook traffic in real-time on a dark-mode dashboard.

---

## 🌟 Tech Stack

- **Backend**: Node.js, Express, MongoDB (via Mongoose), Socket.io, CORS, Dotenv
- **Frontend**: React 19, Vite, Tailwind CSS v4, Socket.io-client, Lucide Icons
- **Real-Time Pipeline**: Bi-directional WebSockets (`socket.io` & `socket.io-client`)
- **Theme**: Deep Charcoal (`bg-[#1a1c23]`) with Neon Green highlights (`text-[#00E599]`)

---

## 🚀 Architecture & Ports

| Component | Port | Description |
|-----------|------|-------------|
| **Backend** | `http://localhost:5000` | Express REST API & Socket.io server |
| **Frontend** | `http://localhost:5173` | Vite + React Dark Mode Dashboard |
| **Webhook Ingestion** | `POST http://localhost:5000/api/webhook` | Ingestion target endpoint |

---

## 🛠️ Features

1. **Sub-Millisecond Ingestion & Emission**:
   - `POST /api/webhook` captures request headers, body, query parameters, client IP, and payload size.
   - Instantly persists the payload to MongoDB using the Mongoose `Webhook` model.
   - Broadcasts the payload to connected frontend clients over Socket.io immediately (`io.emit('webhook')`).
   - Resilient architecture: If MongoDB is offline, it safely buffers in memory without dropping webhooks or throwing 500 errors.

2. **Live Auto-Updating Dark-Mode Dashboard**:
   - **Dynamic Socket Status**: Pulsing green dot (`bg-green-500 animate-pulse`) when connected to port 5000; red status when disconnected.
   - **Stream Feed**: Displays incoming webhooks with HTTP method badges (POST, GET, PUT, DELETE), detected event signatures (e.g. `stripe.payment_intent.succeeded`, `github.push`), timestamps, and expandable JSON bodies.
   - **Empty State**: Renders a dashed-border placeholder saying *"Waiting for live webhook traffic..."* when no webhooks exist.
   - **Inspection Modal**: View formatted headers table, parsed JSON payload, client IP, and generate one-click cURL replay commands.

3. **Built-in Webhook Simulator**:
   - Test payloads with one click: Stripe Payments, GitHub Pushes, Shopify Orders, Clerk User events, or custom JSON.

4. **Integration Docs & Tools**:
   - Built-in documentation for cURL, Node.js, Python, Stripe CLI, and ngrok tunneling.
   - Live search and HTTP method filtering.
   - Sound chime notifications powered by Web Audio API.

---

## 🚦 Quick Start Guide

### 1. Prerequisites
- Node.js (v18+ recommended)
- MongoDB (optional - local `mongodb://127.0.0.1:27017/pulsehook` or MongoDB Atlas URI in `backend/.env`)

### 2. Running Backend (Port 5000)
```bash
cd backend
npm install
npm start
```

### 3. Running Frontend (Port 5173)
```bash
cd frontend
npm install
npm run dev
```

Open your browser to: **[http://localhost:5173](http://localhost:5173)**

---

## 📡 Testing Webhook Ingestion

### Option A: Using the built-in UI Simulator
Click **"Test Webhook"** in the sidebar or header and select any preset to dispatch an immediate live webhook.

### Option B: Using cURL
```bash
curl -X POST http://localhost:5000/api/webhook \
  -H "Content-Type: application/json" \
  -H "x-github-event: push" \
  -d '{
    "ref": "refs/heads/main",
    "repository": { "name": "pulsehook" },
    "pusher": { "name": "developer" },
    "message": "Real-time webhook verified!"
  }'
```

### Option C: Using PowerShell
```powershell
.\simulate-webhooks.ps1
```

---

## ⚙️ Environment Variables (`backend/.env`)

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/pulsehook
CLIENT_ORIGIN=http://localhost:5173
```
