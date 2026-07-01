# Ping Dashboard

Multi-platform device compliance dashboard. Ping pulls device inventories from
five sources — **Sophos**, **Rapid7**, **Microsoft Entra**, **Intune**, and
**NinjaOne** — reconciles them into one record per physical machine, and flags
each device compliant or non-compliant based on which security agents are
missing.

## Quick start (mock data, no credentials needed)

```bash
# 1. Start Postgres + Redis
docker compose up -d

# 2. Install server deps and configure env
npm install
cp .env.example .env          # USE_MOCK_DATA=true is the default

# 3. Seed the database with a synthetic 60-device fleet
npm run seed

# 4. Run server (:5000) + client (:3000) together
cd client && npm install && cd ..
npm run dev
```

Open http://localhost:3000. Click **Sync now** to re-run reconciliation; the
dashboard updates live over Socket.io.

To connect real platforms, set `USE_MOCK_DATA=false` and fill in the credentials
in `.env`.

## How it works

```
 Sophos  Rapid7  Entra  Intune  NinjaOne     (5 platform clients)
    \       \      |      /        /
     \       \     |     /        /
        deviceReconciliation.js            fetch -> match -> evaluate
                   |
        match by serial -> MAC -> hostname   (one row per machine)
                   |
         devices + device_compliance        (Postgres upsert)
                   |
              sync_logs                      (run history)
                   |
        REST API  +  Socket.io events
                   |
             React dashboard
```

A device is **compliant** only if it reports into all five platforms. Otherwise
its `missing_apps` lists the gaps (e.g. `Sophos, Rapid7`), which the dashboard
groups so you can see the most common coverage holes.

## Project layout

```
server/
  index.js                           Express + Socket.io entry point
  config/database.js                 pg pool + schema bootstrap
  config/redis.js                    Redis client + distributed sync lock
  routes/devices.js                  device + summary endpoints
  routes/apis.js                     sync trigger, status, logs
  services/deviceReconciliation.js   fetch + match + persist
  services/platforms/*.js            one client per platform (+ mock mode)
  utils/complianceHelper.js          compliance rules + aggregation
  middleware/auth.js                 optional x-api-key gate
  scheduler/syncScheduler.js         cron sync (shares Redis lock)
  db/schema.sql                      tables
  db/seed.js                         one-shot populate
client/                              React dashboard
```

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/devices` | all devices with compliance flags |
| GET | `/api/devices/compliant` | compliant devices |
| GET | `/api/devices/non-compliant` | non-compliant devices |
| GET | `/api/devices/grouped/by-missing-apps` | gaps grouped by missing agents |
| GET | `/api/devices/summary/stats` | totals + per-platform coverage |
| GET | `/api/devices/:id` | single device |
| POST | `/api/sync` | trigger a sync (locked) |
| GET | `/api/sync-status` | last sync summary |
| GET | `/api/sync-logs` | recent sync history |
| GET | `/health` | unauthenticated health check |

If `API_KEY` is set, all `/api` routes require an `x-api-key` header.

## Concurrency

Both the scheduler and the manual `POST /api/sync` acquire the same lock
(`ping:sync:lock` in Redis, with a TTL so a crashed process can't hold it
forever), so a manual and scheduled sync can never run at the same time. If
Redis is unavailable, the lock degrades to an in-process guard.

## Tests

```bash
npm test
```

Covers the compliance rules, the aggregation helpers, and the cross-platform
matching logic (run in mock mode).
