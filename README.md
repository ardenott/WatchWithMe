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

2. **Create a Session**: The host configures filters (genre, decade, rating, content rating) and sets a match threshold. A 4-character session code is generated.

3. **Share**: The lobby shows a QR code, an invite link and the session code. People can join before or after you start.

4. **Swipe**: The host starts the session. All users see movies in the same randomized order. Swipe right to like, left to pass. Tap the **i** button for full movie details (synopsis, cast, director, etc.).

5. **Match**: When enough users (configurable, default: everyone) like the same movie, everyone sees a match screen. A match always needs at least two likes. If nobody agrees, the most-liked movies are listed and the host can pick one.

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
