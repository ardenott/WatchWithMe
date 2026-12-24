# WatchWithMe

A Tinder-style movie picker for groups, powered by your Plex library.

## Quick Start (Docker)

```bash
docker compose up -d
```

Open `http://your-server-ip:3000` and follow the setup wizard.

## Development

```bash
# Terminal 1 - Backend
cd backend && npm install && npm run dev

# Terminal 2 - Frontend
cd frontend && npm install && npm run dev
```

Frontend: `http://localhost:5173` · Backend API: `http://localhost:3000`

## How It Works

1. **Setup**: Connect to Plex via OAuth. Select your movie library. Movies are cached locally in SQLite.

2. **Sign in**: Anyone with access to your Plex server can sign in with their Plex account and host their own sessions. Guests don't need an account.

3. **Create a Session**: The host configures filters (genre, decade, rating, content rating) and sets a match threshold. A 4-character session code is generated.

4. **Share**: The lobby shows a QR code, an invite link and the session code. People can join before or after you start.

5. **Swipe**: The host starts the session. All users see movies in the same randomized order. Swipe right to like, left to pass. Tap the **i** button for full movie details (synopsis, cast, director, etc.).

6. **Match**: When enough users (configurable, default: everyone) like the same movie, everyone sees a match screen. A match always needs at least two likes. If nobody agrees, the most-liked movies are listed and the host can pick one.

People count toward a match while they're connected (plus a 3 minute grace period), or once they've finished the deck. Anyone who drops off is counted again when they come back.

## Configuration

| Environment Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `DATA_DIR` | `/data` | Directory for SQLite database |
| `NODE_ENV` | `production` | Environment |
| `TRUST_PROXY` | `0` | Number of reverse proxies in front of the app |
| `SESSION_TIMEOUT_MINUTES` | `120` | End a session after this long without a swipe |
| `PRESENCE_GRACE_SECONDS` | `180` | How long a disconnected person still counts |

## Accounts

- **Admin**: connects Plex, picks the library and syncs it. After that it syncs itself at 4am every night (set `TZ` to your time zone). Sign in with the admin password, or with the Plex account that owns the server.
- **Plex users**: anyone your server is shared with. They can create sessions and see only their own history. The **Users** page lists who has signed in and lets you block people.
- **Guests**: join with a link, QR code or session code. No account needed.

Access to the Plex server is checked at sign-in, which lasts 30 days. If you stop sharing with someone, block them on the Users page to remove them at once. Users' own Plex tokens are not stored. While someone is signed in, the app keeps the token Plex issues them for your server only, to read their watch history for **Hide movies I've watched**.

## Running on the internet

- Put it behind an HTTPS reverse proxy (Caddy, nginx, Cloudflare Tunnel) and set `TRUST_PROXY` to the number of proxies, usually `1`. Without it, secure cookies are off and all visitors share one rate limit.
- Don't also expose port 3000 directly when `TRUST_PROXY` is set: visitors could then fake their IP address and get around the login limit.
- Create the admin account before making a new install public. The first visitor gets to choose the password.

## Tests

```bash
cd backend && npm test
```

## Architecture

- **Backend**: Node.js + Express + Socket.io
- **Frontend**: React + Vite (served by Express in production)
- **Database**: SQLite (via better-sqlite3)
- **Real-time**: Socket.io for user join/match events
- **Plex Auth**: PIN-based OAuth
