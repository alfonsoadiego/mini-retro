# Mini Retro

Self-hosted collaborative retrospective board. Real-time, eye-candy, zero bullshit.

## Stack

- **Runtime**: Bun (SQLite, WebSocket, TypeScript built-in)
- **Backend**: Hono (~14KB framework)
- **Frontend**: Lit web components (~5KB)
- **Auth**: Keycloak OIDC
- **DB**: SQLite (WAL mode)
- **Real-time**: Bun native WebSocket

3 production dependencies: `hono`, `lit`, `arctic`.

## Features

- Create retrospective boards with customizable columns (default: What went well / What didn't / What can we improve)
- Real-time collaboration via WebSocket - all participants see changes instantly
- Customizable column colors with live sync
- Add up to 5 columns per board
- Cards with author attribution (from Keycloak identity)
- Only card authors can edit/delete their own cards (admins can delete any)
- Participant sidebar showing who's connected
- Glassmorphism UI with dark/light mode
- Ephemeral board URLs (UUID v4, 122 bits of entropy)
- Rate limiting on auth and API endpoints

## Auth

Uses Keycloak OIDC for both admin and participants:

- **Admin** (role `retro-admin`): Can create, manage, and delete boards
- **Participants**: Any authenticated Keycloak user can access shared board URLs
- No self-registration needed - admin creates users in Keycloak
- Roles extracted from the access token JWT (not userinfo endpoint)
- Sessions stored as HMAC-SHA256 signed cookies (httpOnly)

## Quick Start (Development)

```bash
# Install dependencies
bun install

# Copy and fill env vars
cp .env.example .env
# Edit .env with your Keycloak config

# Build frontend
bun run build

# Start dev server (with watch)
bun run dev

# Open http://localhost:3000
```

## Keycloak Setup

1. Create an OIDC client `mini-retro` in your realm:
   - Client authentication: ON
   - Standard flow: ON
   - PKCE method: S256
   - Valid redirect URIs: `http://localhost:3000/auth/callback` (dev) + `https://your-domain/auth/callback` (prod)
   - Web origins: `http://localhost:3000` + `https://your-domain`

2. Create a realm role `retro-admin`

3. Assign `retro-admin` to users who should manage boards

4. Users without the role can still access boards via shared links

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `3000` | Server port |
| `DATABASE_PATH` | No | `./data/retro.db` | SQLite DB file path |
| `OIDC_ISSUER` | Yes | | Keycloak realm URL (e.g. `https://kc.example.com/realms/master`) |
| `OIDC_CLIENT_ID` | Yes | | OIDC client ID |
| `OIDC_CLIENT_SECRET` | Yes | | OIDC client secret |
| `OIDC_REDIRECT_URI` | Yes | | Callback URL (e.g. `https://retro.example.com/auth/callback`) |
| `SESSION_SECRET` | Yes | | 32+ char random string for signing session cookies |
| `SESSION_TTL_HOURS` | No | `8` | Session duration in hours |
| `ADMIN_ROLE` | No | `retro-admin` | Keycloak role required for admin access |
| `TRUST_PROXY` | No | `false` | Set `true` behind reverse proxy (uses X-Forwarded-For) |
| `NODE_ENV` | No | | Set `production` for secure cookies |

## Scripts

```bash
bun run dev          # Dev server with watch mode
bun run build        # Bundle frontend (Lit components)
bun run start        # Production server
bun test             # Run 168 tests
bun run test:mutation # Mutation testing with Stryker (91% score)
```

## Project Structure

```
src/
  index.ts              # Entry point: Bun.serve + Hono + WebSocket
  config.ts             # Environment configuration
  auth/
    oidc.ts             # Keycloak OIDC client (arctic) + JWT decode
    session.ts          # HMAC-SHA256 session tokens
    routes.ts           # /auth/login, /callback, /logout, /me, /ws-token
  db/
    connection.ts       # SQLite singleton
    schema.ts           # Table definitions + migrations
  models/
    board.ts            # Board CRUD + full board with columns/cards
    column.ts           # Column CRUD + recolor
    card.ts             # Card CRUD + move
  routes/
    admin.ts            # Admin API (requires retro-admin role)
    board.ts            # Public board API (requires auth)
  ws/
    handler.ts          # WebSocket lifecycle + message dispatch
    rooms.ts            # In-memory participant tracking per board
    messages.ts         # Message type validation
  middleware/
    requireAuth.ts      # Auth + admin role middleware
    rateLimit.ts        # Sliding window rate limiter

public/
  index.html            # Admin SPA shell
  board.html            # Board SPA shell
  styles/               # CSS: glassmorphism, animations, dark/light
  src/
    shared/auth.ts      # Frontend auth helpers
    admin/              # Admin Lit components (board list, create dialog)
    board/              # Board Lit components (sidebar, columns, cards)
      store.ts          # Reactive state store
      ws-client.ts      # WebSocket client with auto-reconnect

tests/                  # 168 tests (bun:test)
  integration/          # API, models, WebSocket rooms
  *.test.ts             # Unit tests (session, messages, rate limit, store)
```

## Docker

```bash
docker build -t mini-retro .
docker run -p 3000:3000 \
  -v ./data:/app/data \
  -e OIDC_ISSUER=... \
  -e OIDC_CLIENT_ID=... \
  -e OIDC_CLIENT_SECRET=... \
  -e OIDC_REDIRECT_URI=... \
  -e SESSION_SECRET=... \
  mini-retro
```

## Kubernetes

Helm chart available in the infra-k8s repo at `apps/mini-retro/`. See the chart README for deployment instructions.

## WebSocket Protocol

Clients connect to `ws://host/ws/:boardId?token=<session-token>`.

**Client messages**: `card:add`, `card:update`, `card:delete`, `card:move`, `column:rename`, `column:add`, `column:delete`, `column:recolor`

**Server messages**: `board:state`, `participants:list`, `participant:joined`, `participant:left`, `card:added/updated/deleted/moved`, `column:renamed/added/deleted/recolored`, `error`

All mutations are persisted to SQLite before being broadcast. Author identity comes from the session token (server-side), not from the client.

## Limitations

- **Single instance only**: SQLite doesn't support concurrent writes from multiple processes. Don't scale beyond 1 replica.
- **No drag-and-drop**: Cards can be moved between columns via the API but there's no drag UI yet.
- **No voting**: Standard retro feature, not implemented yet.

## License

[MIT](LICENSE). This repository is a mirror of my self-hosted GitLab.
