# AGENTS.md

## Cursor Cloud specific instructions

### Overview

Samsung Device Manager — a web app for managing Samsung Android devices via ADB. Two services run in dev mode:

| Service | Command | Port |
|---------|---------|------|
| Backend (Express + WebSocket) | `npm run dev:server` | 3001 |
| Frontend (Vite) | `npm run dev:client` | 3000 |

Both start together via `npm run dev` (uses `concurrently`).

### Running the app

```bash
npm run dev
```

The frontend at `localhost:3000` proxies `/api` and `/ws` to the backend at `localhost:3001` (configured in `vite.config.js`).

### Key notes

- **No database** — all data is sourced live from ADB or from in-memory JS dictionaries (`server/bloatware-db.js`, `server/hidden-features-db.js`).
- **ADB dependency** — the backend shells out to `adb`. Without a physical device, the app gracefully shows "No device connected" on the dashboard and API calls return `{ connected: false }`. Install ADB via `sudo apt-get install -y android-tools-adb`.
- **No lint or test scripts** — the `package.json` has no `lint` or `test` script. Validation is limited to `vite build`.
- **Build** — `npm run build` produces a production bundle in `dist/`.
- **No `.env` files needed** — the app has no secrets or environment variables to configure.
