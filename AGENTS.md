# AGENTS.md

## Cursor Cloud specific instructions

### Overview
Samsung Device Manager — a web app for managing Android devices via ADB from the browser. Monorepo with Express.js backend (port 3001) and Vite frontend (port 3000) in a single `package.json`.

### Running the dev environment
```bash
npm run dev          # starts both servers concurrently
npm run dev:server   # backend only (node server/index.js)
npm run dev:client   # frontend only (vite)
npm run build        # production build to dist/
```

### Key notes
- **No test suite exists.** No test scripts, no test directories, no testing libraries.
- **No linter configured.** No ESLint, Prettier, or similar in the project.
- **ADB must be installed** (`sudo apt-get install -y android-tools-adb`). Without it, the backend throws "ADB not found" on every API call.
- Without a physical Android device connected, all device endpoints return `{"connected": false}` — this is expected behavior, not an error.
- The Vite dev server proxies `/api/*` and `/ws` to `http://localhost:3001`. Both servers must run for the full app to work.
- Ports 3000 (frontend) and 3001 (backend) are hardcoded — no `.env` configuration.
- `puppeteer` is a dependency but only used by the optional `capture_screens.mjs` screenshot utility, not the core app.
