# Aurora

A **liquid-glass social platform** that combines a Telegram-grade real-time messenger with a lightweight social manager — stories, posts, follows, profiles and notifications. Built on translucent surfaces, frosted blur, glowing gradients and animated orbs.

Aurora ships as a **web app**, a **Windows desktop app (`.exe`)** and an **Android app (`.apk`)** — all driven by the same React client talking to a single Node + Socket.io backend. The app is intentionally **online-only**: when the network is gone, Aurora shows a banner and refuses to send messages, so you always know whether the user on the other side will actually receive what you typed.

> codename `liquid-telegram` — repo name kept for continuity.

![aurora](https://img.shields.io/badge/stack-React%20%2B%20Vite%20%2B%20TypeScript-7C5CFF) ![ws](https://img.shields.io/badge/realtime-Socket.io-22D3EE) ![db](https://img.shields.io/badge/db-SQLite-444) ![desktop](https://img.shields.io/badge/desktop-Electron-39B6E0) ![mobile](https://img.shields.io/badge/mobile-Capacitor-119EFF)

## Features

### Messaging
- **Real-time** over WebSocket (Socket.io) — instant delivery, typing indicators, online presence, read receipts.
- **Direct, group, channel** chats with member management and user search.
- **Reactions, replies, edits, deletes, pins** with animated transitions.
- **Image attachments** and **@mention** autocomplete inside chats.

### Social
- **Rich profiles**: avatar upload, mood emoji + status line, accent gradient, bio, custom links.
- **Posts & feed**: liked / commented timeline, plus a discover tab.
- **Stories**: 24h ephemeral posts with progress bars and view tracking.
- **Follows**: follow / unfollow with follower & following counts.
- **Notifications**: likes, comments, follows, mentions — surfaced in a drawer and via realtime socket events.

### Auth
- **SMS login (Telegram-style)** — enter a phone number, receive a 6-digit code, sign in. New numbers auto-register. Provider abstraction:
  - `console` (default, dev) — code is printed to server stdout and returned to the client; no SMS is sent.
  - `twilio` — real SMS via Twilio's REST API (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM`).
  - `smsru` — SMS.ru for Russian numbers (`SMSRU_API_KEY`).
- **Username + password** login also available as a fallback.
- JWT-signed sessions, bcrypt-hashed secrets, rate-limited code requests (1 / 60 s, 5 / hour) and verifications (5 attempts before invalidating the code).

### Platform
- **Liquid Glass UI**: backdrop-filter, layered blur, specular highlights, animated background orbs (Framer Motion).
- **Responsive**: phone (< 768 px) shows one panel at a time with a back button; tablet (768–1024 px) and desktop (≥ 1024 px) show sidebar + conversation side-by-side. Safe-area-inset support for notched phones.
- **Online-only with offline banner**: detects `navigator.onLine` changes and socket-level drops, shows a live banner, and auto-reconnects with backoff.
- **Configurable server**: the in-app **Server URL** setting in *Settings → Server* lets desktop/mobile installs point at any deployed Aurora backend (pings `/api/health` first). Persisted to `localStorage`.
- **Dark / light themes**, smooth springy interactions.
- **Persistent**: SQLite via better-sqlite3 (single-file DB, WAL mode).
- **Uploads**: multer-backed `/api/uploads` endpoint for avatars, posts and stories.

## Stack

| Layer    | Tech |
| -------- | ---- |
| Frontend | React 18, Vite, TypeScript, TailwindCSS, Framer Motion, Zustand, React Router, socket.io-client |
| Backend  | Node 22, Express, Socket.io, better-sqlite3, JWT, bcryptjs, Zod, nanoid |
| Desktop  | Electron 32 + electron-builder (NSIS / portable / AppImage) |
| Mobile   | Capacitor 6 + Android SDK 34 (debug & release APK) |

## Repository layout

```
/
├── client/          # Vite + React + TS frontend (Liquid Glass UI)
│   └── src/
│       ├── components/   # Sidebar, Conversation, modals, ConnectionBanner, …
│       ├── hooks/        # useViewport (mobile/tablet/desktop breakpoint)
│       ├── pages/        # AuthPage (SMS + password), ChatPage
│       ├── api.ts        # REST client, configurable base URL
│       ├── socket.ts     # Socket.io client (auto-reconnect)
│       └── store.ts      # Zustand store
├── server/          # Node + Express + Socket.io backend
│   └── src/
│       ├── routes/       # /api/auth (incl. /sms/*), /api/users, /api/chats, …
│       ├── socket.ts     # Realtime event handlers
│       ├── db.ts         # SQLite schema + migrations
│       ├── auth.ts       # JWT helpers
│       └── sms.ts        # SMS provider abstraction (console / twilio / smsru)
├── desktop/         # Electron wrapper → Windows .exe / Linux AppImage / mac DMG
├── mobile/          # Capacitor wrapper → Android .apk
└── data/            # SQLite DB lives here (auto-created, gitignored)
```

## Quick start (web + server)

```bash
# install deps (root + workspaces)
npm install

# run server (4000) + client (5173) together
npm run dev
```

Open http://localhost:5173, choose **По SMS** at the login screen, type any phone number. The server is running in `console` provider mode so the 6-digit code is printed to the terminal **and** echoed back to the UI in a "dev" banner.

To exercise real users, register two accounts in two browser windows.

## Environment

The server reads:

| Var                  | Default                              | Notes |
| -------------------- | ------------------------------------ | ----- |
| `PORT`               | `4000`                               | HTTP + WS port |
| `JWT_SECRET`         | `liquid-glass-dev-secret-change-me`  | **Change in production.** |
| `APP_NAME`           | `Aurora`                             | Shown in the outbound SMS text |
| `SMS_PROVIDER`       | `console`                            | `console` / `twilio` / `smsru` |
| `TWILIO_ACCOUNT_SID` | — | Required when `SMS_PROVIDER=twilio` |
| `TWILIO_AUTH_TOKEN`  | — | Required when `SMS_PROVIDER=twilio` |
| `TWILIO_FROM`        | — | Sender phone number for Twilio |
| `SMSRU_API_KEY`      | — | Required when `SMS_PROVIDER=smsru` |

The Vite dev server proxies `/api` and `/socket.io` to `http://localhost:4000`.

## Production build

```bash
npm run build           # builds the client into client/dist
npm run start --workspace server   # runs the server (serves API + WS)
```

For production, serve `client/dist` from any static host or behind the same Express instance.

## Desktop build (.exe / AppImage / DMG)

```bash
# Windows portable + NSIS installer (needs Wine on Linux for metadata)
npm run build:desktop:win

# Linux AppImage (works directly on Linux)
npm run build:desktop:linux

# macOS DMG (only on macOS hosts)
npm run build:desktop:mac
```

Artefacts land in `desktop/release/`. The desktop shell prompts you to point at an Aurora server URL on first launch (or via *Settings → Server*).

## Mobile build (.apk)

Requirements: Java 17, Android SDK with `platforms;android-34` and `build-tools;34.0.0`, `ANDROID_HOME` set.

```bash
# one-time: scaffold the Capacitor Android project
npm run mobile:init

# build a debug APK → mobile/release/Aurora-<date>-debug.apk
npm run build:apk

# build an unsigned release APK
npm run build:apk:release
```

The Android app uses the same configurable server URL — change it in *Settings → Server* the first time you open the app.

## Liquid Glass design tokens

The look is driven by CSS variables defined in [`client/src/styles/index.css`](client/src/styles/index.css):

- `--glass-bg`, `--glass-border`, `--glass-highlight` — translucent surface stack
- `backdrop-filter: blur(28px) saturate(180%)` — the core "glass" effect
- Animated radial-gradient orbs (`<Background />`) drift slowly behind the UI
- Gradient avatars and accent buttons use the same purple→cyan palette as Liquid Glass

## License

MIT
