# Non-compliance dashboard 

Multi-platform device **compliance** dashboard. Ping pulls device inventories
from up to seven sources — **Sophos Central**, **Rapid7 InsightVM**,
**Microsoft Entra ID**, **Microsoft Intune**, **NinjaOne**,
**Active Directory (LDAP)**, and **Microsoft Defender for Endpoint** (opt-in) —
reconciles them into **one record per physical machine**, and flags each machine
as compliant or non-compliant based on which required security agents are
missing.

The backend is written in **Go**; the frontend is a small **Svelte + Vite** app
that the Go server hosts directly in production.

---

## Documentation

| Doc | What's in it |
| --- | --- |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | How the system works end to end: the pipeline, the union-find reconciliation algorithm, the package map, the data model, and the key design decisions. |
| [docs/CODE_GUIDE.md](./docs/CODE_GUIDE.md) | A section-by-section code walkthrough: every package, its key types/functions, and how they connect, with `file:line` references. The **what/where** companion to ARCHITECTURE's **why**. |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | Dev setup, everyday commands, code conventions, and a step-by-step **"add a new platform source"** recipe. |
| [docs/AUTHENTICATION.md](./docs/AUTHENTICATION.md) | Entra ID SSO in depth: the OIDC flow, session/cookie model, API protection matrix, and the Entra app-registration walkthrough. |
| [docs/SERVICE_ACCOUNTS.md](./docs/SERVICE_ACCOUNTS.md) | Least-privilege guide for the source credentials: the exact read-only role/scope to grant each platform, and why Ping only ever reads. |
| [docs/ROADMAP.md](./docs/ROADMAP.md) | The product vision and the phased plan for what's next. |
| [SECURITY.md](./SECURITY.md) | How to report a security vulnerability privately, what's in scope, and the automated scanning that runs on every change. |

---

## How it works

```
 sources ─┐
 Sophos   │
 Rapid7   │   fetch (concurrent)      reconcile              evaluate + store        serve
 Entra    ├──────────────────────►  union-find match  ──►  compliance status  ──►  REST + WebSocket
 Intune   │   each source client     (serial / MAC /        (missing agents)         + static SPA
 NinjaOne │                          hostname clusters)
 AD       ┘
```

1. **Fetch** — every configured source is fetched concurrently, each bounded by
   a timeout.
2. **Reconcile** — records are clustered into one machine using a union-find over
   strong identifiers (**serial number** and **MAC address**). Hostname-only
   records (Entra, AD, partial Rapid7) attach to a strong cluster only when the
   hostname is unambiguous, so two different machines sharing a name never merge.
3. **Evaluate** — a machine is **compliant** only when it is present in every
   *required* source. The required set is exactly the set of sources you have
   configured credentials for.
4. **Store** — reconciled machines and a sync-history log are persisted in
   Postgres.
5. **Serve** — a REST API plus a WebSocket feed drive the dashboard, which
   updates live as syncs run.

> **Consistency policy:** the inventory is replaced only when *every* enabled
> source succeeds. If any source fails, the previous snapshot is kept and the run
> is recorded as `partial` (some succeeded) or `failed` (all failed). This keeps a
> transient API outage from falsely flagging healthy machines.

### Device location

Each machine can be labeled with a physical **site**, resolved during
reconciliation. Signals are consulted in priority order, and the first match
wins:

1. **User email domain** — the device user's email/UPN domain matched against an
   operator-supplied domain→site map (`EMAILS_FILE`). This is the strongest
   signal: the regional org that owns the user owns the device, so it overrides
   every signal below (e.g. any `@pinggermany` / `@pingfrance` user is placed in
   GBR regardless of the machine's name, reported location, or IP).
2. **Hostname** — the machine's short name matched against an operator-supplied
   pattern→site map (`HOSTNAMES_FILE`; prefix, `*suffix`, or `=exact`), so a
   deliberate naming convention can place a device.
3. **NinjaOne** location (device `locationId` → location name),
4. **Active Directory** office attribute (`physicalDeliveryOfficeName` /
   `location` / `l`), or the top-most **OU** of the computer's DN when
   `AD_LOCATION_FROM_OU` is enabled,
5. **Rapid7** / **Sophos** device **IP** matched against an operator-supplied
   subnet→site map (`LOCATION_SUBNETS_FILE`, longest-prefix match).

IP is only a last fallback because VPN/DHCP addresses can mislead — explicit
management data and the operator maps win. Provide each map as a CSV (see
[`subnets.example.csv`](./subnets.example.csv)). The UI shows the site on each
device row and in the detail modal, offers a location filter, and — on the
**Security posture** view — draws a per-location **compliance donut** for each
branch (PHX, CAN, GBR, JPN, KOR) so you can see at a glance how each site is
tracking; clicking a donut opens the remediation queue filtered to that branch.

> **Per-device overrides.** The hostname map's `=exact` rule pins a single machine
> that follows no naming convention to a site with one `=<name>,<SITE>` line.
> Matching is case-insensitive and uses the host's **short name** — everything up
> to the first `.` — so an email/UPN-style device name such as `user@ping.com` is
> compared as `user@ping` (write the rule without the trailing `.com`). Exact
> rules always win over `prefix`/`*suffix` rules.

---

## Quick start (Docker)

Everything — app, Postgres, and Redis — runs from Docker Compose.

```bash
cp .env.example .env      # fill in credentials for the platforms you use
docker compose up --build
```

Open <http://localhost:8080>. Click **Sync now** to run reconciliation; the
dashboard updates live over the WebSocket.

> Ping fetches live inventories directly from the platform APIs, so the
> dashboard stays empty until you add real credentials to `.env` and run a sync.

---

## Local development

Requires **Go 1.26+**, **Node 22+**, and a reachable Postgres (and optionally
Redis). The easiest path is to run just the datastores in Docker:

```bash
docker compose up -d db redis
cp .env.example .env       # set DB_HOST=localhost, add platform credentials
```

**Backend** (serves the API on `:8080`):

```bash
go run ./cmd/pingd
```

**Frontend** (Vite dev server on `:5173`, proxies `/api` and `/ws` to `:8080`):

```bash
cd web
npm install
npm run dev
```

For a production-style run, build the frontend once and let the Go server host
it:

```bash
cd web && npm run build && cd ..
go run ./cmd/pingd            # serves web/dist at http://localhost:8080
```

---

## Configuration

All configuration comes from environment variables (optionally seeded from a
`.env` file in the working directory). See [`.env.example`](./.env.example) for
the full annotated list. Highlights:

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | HTTP listen port | `8080` |
| `CLIENT_ORIGIN` | Browser origin for cross-origin API + `/ws` access; empty locks both to **same-origin only** (no CORS, no WS leak) | — (same-origin) |
| `DATABASE_URL` / `DB_*` | Postgres connection | `localhost:5432/ping_dashboard` |
| `REDIS_URL` / `REDIS_*` | Optional sync lock (in-process if unset) | — |
| `SYNC_CRON` | Automatic sync schedule | `0 */6 * * *` |
| `SYNC_ON_START` | Run a sync on startup | `false` |
| `STALE_DAYS` | "Not seen recently" window | `30` |
| `LOCATION_SUBNETS_FILE` | CSV mapping subnets to site names for IP-based location (see [`subnets.example.csv`](./subnets.example.csv)); empty disables it | — |
| `HOSTNAMES_FILE` | CSV mapping hostname patterns (`prefix`, `*suffix`, `=exact`) to site names; outranks reported location and the subnet map; empty disables it | — |
| `EMAILS_FILE` | CSV mapping user email domains to site names; highest-precedence location signal (overrides hostname, reported location, and subnet map); empty disables it | — |
| `AD_LOCATION_FROM_OU` | Derive a computer's site from the top-most OU of its DN when no explicit AD location attribute is set (enable only if OUs map to sites) | `false` |
| `API_KEY` | Require `X-API-Key` for `POST /api/sync` | — (open) |
| `AUTH_*` / `SESSION_SECRET` | Entra ID SSO + roles (see [Authentication](#authentication)) | — (required unless `ALLOW_OPEN_ACCESS=true`) |
| `ALLOW_OPEN_ACCESS` | Allow starting **without** auth (unsafe; local/dev). Server fails closed otherwise | `false` |
| `RATE_LIMIT_PER_MINUTE` | Per-IP request budget across the API (0 disables) | `120` |
| `SYNC_RATE_LIMIT_PER_MINUTE` | Stricter per-IP budget for `POST /api/sync` (0 disables) | `6` |
| `TRUSTED_PROXIES` | Reverse-proxy IPs/CIDRs whose `X-Forwarded-For` is trusted for per-IP rate limiting (set when behind an SSO/ingress proxy) | — (use peer IP) |
| `MAX_CONCURRENT_REQUESTS` | Global in-flight REST request cap (0 disables) | `256` |
| `MAX_WS_CLIENTS` | Max simultaneous `/ws` clients (0 unlimited) | `256` |
| `WS_ALLOWED_ORIGINS` | Extra browser origins allowed on `/ws` (same-origin always allowed) | — |
| `CONTENT_SECURITY_POLICY` | CSP header sent on every response (`off` disables it) | SPA-safe policy |
| `HSTS_MAX_AGE_SECONDS` | `Strict-Transport-Security` max-age; `0` omits it (enable only over HTTPS) | `0` |
| `ALERT_WEBHOOK_URL` | Webhook (Slack/Teams/generic) POSTed on partial/failed/recovered syncs; empty = log-only | — (log-only) |
| `ALERT_CONSECUTIVE_FAILURES` | Failing syncs in a row before alerting (raise to ignore transient blips) | `1` |
| `ALERT_ON_PARTIAL` | Treat a partial sync (some sources failed) as alert-worthy | `true` |

**A source runs only when its credentials are present**, so you can start with a
single platform and add more later. Credential groups: `SOPHOS_*`, `RAPID7_*`,
`GRAPH_*` (shared by Entra + Intune, toggled with `ENTRA_ENABLED` /
`INTUNE_ENABLED`), `NINJAONE_*`, and `AD_*`. **Sophos** can span multiple
sub-estates (separate Sophos Central accounts): set `SOPHOS_CLIENT_ID` /
`SOPHOS_CLIENT_SECRET` for the first and numbered pairs (`SOPHOS_CLIENT_ID_2` /
`SOPHOS_CLIENT_SECRET_2`, then `_3`, ...) for the rest; all are merged under the
one `sophos` source.

> **Least privilege:** Ping only ever *reads* from these platforms, so provision
> each credential with a read-only role or scope. See
> [docs/SERVICE_ACCOUNTS.md](./docs/SERVICE_ACCOUNTS.md) for the exact minimum to
> grant per source.

Frontend build-time options (baked in by `npm run build`): `VITE_JIRA_BASE` for
a "Create Jira ticket" link on the device modal, and `VITE_SYNC_API_KEY` for
keyless/dev deployments where the sync endpoint is guarded by a static API key
rather than sign-in. When Entra SSO is enabled, leave `VITE_SYNC_API_KEY` unset:
the admin session cookie authorizes syncs, so no secret is embedded in the
client bundle.

---

## API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check (always public) |
| `GET` | `/readyz`, `/api/readyz` | Readiness probe — checks Postgres/Redis reachability (always public) |
| `GET` | `/api/summary/stats` | Aggregate counts, coverage, per-location compliance totals, last sync |
| `GET` | `/api/devices` | List machines (`?status=&missing=&search=&location=&stale=&limit=`) |
| `GET` | `/api/export/devices.csv` | Download the filtered device list as CSV (same filters as `/api/devices`) |
| `GET` | `/api/devices/{id}` | Single machine detail |
| `GET` | `/api/devices/grouped/by-missing-apps` | Non-compliant counts per missing agent |
| `GET` | `/api/devices/multi-missing` | Highest-risk machines missing 2+ agents, worst first (`?limit=`) |
| `GET` | `/api/locations` | Distinct site names for the location filter |
| `GET` | `/api/tickets` | Jira tickets raised from the dashboard (+ whether Jira is configured) |
| `POST` | `/api/devices/{id}/jira` | Create a Jira ticket for a device (when Jira is configured) |
| `GET` | `/api/devices/{id}/jira-link` | Jira "create issue" deep-link for a device |
| `POST` | `/api/sync` | Trigger a sync — `202` when started, `409` if one is already running (admin session, or `X-API-Key` if `API_KEY` is set) |
| `GET` | `/api/sync-status` | Whether a sync is running + latest run |
| `GET` | `/api/sync-logs` | Recent sync history (`?limit=`) |
| `GET` | `/ws` | WebSocket live event feed |

When [authentication](#authentication) is enabled, every endpoint except
`/api/health` and `/readyz` requires at least the `viewer` role, and `/api/sync`
requires `admin` (or a valid `X-API-Key`). A managed API key (see
[Authentication](#authentication)) can stand in for a session on any `/api`
route, carrying its own `viewer`/`admin` role. Admins manage keys through:

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/keys` | Mint a managed API key (`{name, role, expiresInDays}`); the token is shown once |
| `GET` | `/api/keys` | List active keys' metadata (never secrets) |
| `DELETE` | `/api/keys/{id}` | Revoke a key immediately |

The sign-in endpoints below are registered only while auth is configured:

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/auth/login` | Start Entra sign-in (`?returnTo=` optional local path) |
| `GET` | `/auth/callback` | OIDC redirect URI (handles the code exchange) |
| `POST` | `/auth/logout` | Clear the session; returns an Entra logout URL |
| `GET` | `/auth/me` | Current auth state `{authenticated, name, email, role}` |

WebSocket event types: `sync_started`, `sync_progress`, `sync_complete`,
`sync_error`.

---

## Authentication

Interactive sign-in uses **Microsoft Entra ID** via OpenID Connect. Auth turns on
automatically once `AUTH_TENANT_ID`, `AUTH_CLIENT_ID`, `AUTH_CLIENT_SECRET`,
`AUTH_REDIRECT_URL`, and `SESSION_SECRET` are all present. If they are **not** set
the server **fails closed and refuses to start**, so an unauthenticated API can
never be exposed by accident. To run without auth (local/dev only), set
`ALLOW_OPEN_ACCESS=true`.

When auth **is** configured (a real deployment), the server also refuses to start
on known-insecure defaults: the default database password (`DB_PASSWORD=postgres`),
an unencrypted database connection (`DB_SSLMODE=disable`), or a `SESSION_SECRET`
shorter than 32 characters. `ALLOW_OPEN_ACCESS=true` opts out of these production
checks for local development.

> **Full reference:** [docs/AUTHENTICATION.md](./docs/AUTHENTICATION.md) covers
> the OIDC flow, session model, API protection matrix, and security design in
> depth. The essentials are below.

**How it works**

- The browser is redirected to Entra (`/auth/login`), returns to
  `/auth/callback` with an authorization code, and the server exchanges it
  using OIDC + PKCE.
- The verified ID token's `roles` claim is mapped to a dashboard role, and an
  **encrypted, HttpOnly session cookie** (AES-256-GCM, keyed from
  `SESSION_SECRET`) is issued.
- Two roles: **`admin`** (read + trigger syncs) and **`viewer`** (read only).
  Both are assigned through Entra **App Roles**.

**Entra app-registration setup**

1. In the Entra admin center, **App registrations → New registration**. Give it
   a name (e.g. "Ping Dashboard").
2. Under **Authentication**, add a **Web** platform with redirect URI
   `https://<your-host>/auth/callback` (use `http://localhost:8080/auth/callback`
   for local testing). No implicit/hybrid flows are needed.
3. Under **Certificates & secrets**, create a **client secret** →
   `AUTH_CLIENT_SECRET`.
4. Copy **Application (client) ID** → `AUTH_CLIENT_ID` and **Directory (tenant)
   ID** → `AUTH_TENANT_ID`.
5. Under **App roles**, create two roles (allowed member type **Users/Groups**):
   - Display name "Admin", value `admin`
   - Display name "Viewer", value `viewer`
   (If you use different values, set `AUTH_ADMIN_ROLE` / `AUTH_VIEWER_ROLE` to
   match.)
6. In **Enterprise applications → your app → Users and groups**, assign users or
   groups to the Admin or Viewer role. A signed-in account with neither role is
   rejected.
7. Set a strong random `SESSION_SECRET` (e.g. `openssl rand -base64 32`).

The delegated scopes requested are `openid`, `profile`, and `email` — all
consented automatically for signed-in users, so no admin consent step is
required for sign-in itself.

For local HTTP testing you can set `AUTH_INSECURE_COOKIES=true` so the session
cookie is not marked `Secure`; never enable this in production.

**Managed API keys**

For programmatic callers (scripts, monitoring, CI) an admin can mint **managed
API keys** instead of sharing a session. Each key is **hashed at rest** (only the
hash is stored), carries its own **`viewer` or `admin`** role, and takes an
optional expiry. Present it as the `X-API-Key` header on any `/api` route; an
interactive session always takes precedence. Mint, list, and revoke keys through
the admin-only `/api/keys` endpoints — the full token is returned exactly once,
at creation, and can never be recovered afterward. The legacy static `API_KEY`
stays accepted as a sync-only fallback.

> Entra JWT bearer validation for service-to-service calls and the frontend login
> UI are planned follow-ups.

---

## Project layout

```
cmd/pingd/            program entrypoint + wiring
internal/
  config/             env-based configuration
  platform/           Source interface + Device model
    sophos/ rapid7/   one client per platform
    entra/ intune/
    ninjaone/ ad/
    msgraph/          shared Microsoft Graph helper
  reconcile/          union-find matching + compliance (see reconcile_test.go)
  store/              Postgres persistence (pgx) + schema
  lock/               sync lock (Redis or in-process)
  syncer/             fetch → reconcile → store → broadcast engine
  httpapi/            chi REST API + WebSocket hub + SPA hosting
  scheduler/          cron scheduler
web/                  Svelte + Vite frontend
```

---

## Testing

```bash
go test ./...
```

The reconciliation engine (`internal/reconcile`) has the most coverage; its
tests document the expected matching and compliance behavior.

## Continuous integration

Every push and pull request runs [`.github/workflows/ci.yml`](.github/workflows/ci.yml):

- **Go** — build, `go vet`, race-enabled tests with coverage, `golangci-lint`,
  `govulncheck` (known-CVE call-graph scan) and `gosec` (static security analysis).
- **Web** — `npm ci`, format check, tests, production build and `npm audit`.
- **Secrets** — [gitleaks](https://github.com/gitleaks/gitleaks) scans the working
  tree for committed credentials.

All third-party actions are pinned by commit SHA and the Dockerfile base images by
digest; Dependabot keeps the Go, npm, GitHub Actions and Docker pins current.

---

## Tech stack

**Backend:** Go · [chi](https://github.com/go-chi/chi) ·
[pgx](https://github.com/jackc/pgx) ·
[go-redis](https://github.com/redis/go-redis) ·
[robfig/cron](https://github.com/robfig/cron) ·
[coder/websocket](https://github.com/coder/websocket) ·
[go-ldap](https://github.com/go-ldap/ldap) ·
[golang.org/x/oauth2](https://pkg.go.dev/golang.org/x/oauth2)

**Frontend:** Svelte 5 · Vite 8

**Infra:** Postgres 16 · Redis 7 · Docker Compose
