# Contributing

Thanks for working on Ping Dashboard. This guide covers the dev environment,
the everyday commands, the conventions the codebase follows, and step-by-step
recipes for the most common changes.

If you want to understand *how the system works* first, read
[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).

---

## Prerequisites

- **Go 1.26+**
- **Node 22+** (frontend)
- **Docker + Docker Compose** (Postgres, Redis, and a production-style run)
- **golangci-lint v2** (linting) — install with
  `go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@latest`

---

## Local setup

Run just the datastores in Docker and the app on your host for the fastest loop:

```bash
docker compose up -d db redis      # Postgres + Redis only
cp .env.example .env               # set DB_HOST=localhost, add any credentials
go run ./cmd/pingd                 # API on :8080
```

Frontend dev server (proxies `/api` and `/ws` to `:8080`):

```bash
cd web
npm install
npm run dev                        # http://localhost:5173
```

Production-style run (Go server hosts the built SPA):

```bash
cd web && npm run build && cd ..
go run ./cmd/pingd                 # serves web/dist at http://localhost:8080
```

Or run the whole stack in containers: `docker compose up --build`.

---

## Everyday commands

**Backend (Go):**

```bash
go build ./...                     # compile everything
go test ./...                      # run all tests
golangci-lint run ./...            # lint (must report 0 issues)
gofmt -w .                         # format
```

**Frontend (web/):**

```bash
npm run build                      # production build
npm run test                       # vitest unit tests
npm run format                     # apply Prettier
npm run format:check               # verify formatting (CI-style)
```

Before opening a PR, the baseline is: `go build ./...`, `go test ./...`,
`golangci-lint run ./...` (0 issues), and — if you touched `web/` —
`npm run test` and `npm run format:check`.

---

## Conventions

- **Formatting is non-negotiable.** Go code must be `gofmt`-clean and pass
  `golangci-lint run ./...` with **zero** issues. Frontend code must pass
  `npm run format:check` (Prettier + `prettier-plugin-svelte`).
- **Every package has a doc comment.** New packages start with a
  `// Package xyz ...` comment describing their responsibility.
- **Wrap errors with context**: `fmt.Errorf("acquire sync lock: %w", err)`.
  Compare sentinel errors with `errors.Is`.
- **Comment the "why", not the "what".** The code should be self-explanatory;
  comments explain non-obvious decisions.
- **Tests are table-driven** where it helps, and live next to the code
  (`*_test.go`). The reconciliation engine has the richest tests and doubles as
  executable documentation of the matching rules.
- **Config follows the "enabled when configured" pattern**: add an `Enabled()`
  method rather than a separate boolean toggle where possible.

### Line endings (Windows contributors)

The repo stores files with LF. With `core.autocrlf=true`, formatters may rewrite
files and Git will show them as modified even when `git diff` is empty (the
content is normalized on `add`). Harmless
`LF will be replaced by CRLF` warnings are expected. To see only *real* changes:

```bash
git diff --numstat | Where-Object { $_ -notmatch '^0\t0\t' }   # PowerShell
```

---

## Recipe: add a new platform source

Adding a security/inventory platform is the most common extension. The
architecture is pluggable — a source only has to implement one interface. Here
is the full checklist using a hypothetical `Acme` platform.

**1. Add configuration** (`internal/config/config.go`)

Define an `Acme` struct with its credentials and an `Enabled()` method, add it
to the top-level `Config`, and load it from env in `Load()`:

```go
type Acme struct {
    BaseURL      string
    ClientID     string
    ClientSecret string
}

func (a Acme) Enabled() bool { return a.ClientID != "" && a.ClientSecret != "" }

// in Load():
Acme: Acme{
    BaseURL:      env("ACME_BASE_URL", "https://api.acme.com"),
    ClientID:     env("ACME_CLIENT_ID", ""),
    ClientSecret: env("ACME_CLIENT_SECRET", ""),
},
```

**2. Implement the `Source` interface** (`internal/platform/acme/acme.go`)

The interface (`internal/platform/platform.go`) is tiny:

```go
type Source interface {
    Name() string                                   // stable key, e.g. "acme"
    Fetch(ctx context.Context) ([]Device, error)    // list what this source sees
}
```

Your client authenticates, pages through the vendor API, and maps each result
into a `platform.Device`, leaving unknown fields as their zero value
(reconciliation fills gaps from other sources):

```go
func (c *Client) Name() string { return "acme" }

func (c *Client) Fetch(ctx context.Context) ([]platform.Device, error) {
    // call the API, honoring ctx for cancellation/timeout, then:
    return devices, nil
}
```

Follow an existing client as a template — `internal/platform/rapid7` is a good
HTTP Basic example; the `entra`/`intune` clients share `internal/platform/msgraph`.

**3. Register the source** (`cmd/pingd/main.go`, `buildSources`)

```go
if cfg.Acme.Enabled() {
    s = append(s, acme.New(cfg.Acme))
}
```

Because the required set is "the sources you configured," simply enabling Acme
makes it a *required* agent that machines are checked against.

**4. Add display metadata** (`internal/reconcile/reconcile.go`)

- Add `"acme": "Acme"` to the `Labels` map so the UI shows a friendly name.
- Optionally insert `"acme"` into `sourcePriority` at the right quality tier so
  Acme wins/loses field-fill ties appropriately.

**5. Tests**

Add `internal/platform/acme/acme_test.go` covering `Name()` and `Fetch()`
against a mocked HTTP server (see `rapid7_test.go` for the pattern). If Acme
introduces a new identifier behavior, add a `reconcile` test too.

**6. Documentation**

- Add the `ACME_*` variables to `.env.example` with comments.
- Add Acme to the source list in `README.md` and the package map in
  `docs/ARCHITECTURE.md`.

That's it — no changes to the syncer, store, or API are needed. The new source
flows through fetch → reconcile → evaluate automatically.

---

## Commits and pull requests

- Make **small, logical commits** that each build cleanly.
- Include the co-author trailer on commits:

  ```
  Co-authored-by: Copilot <223556219+Copilot@users.noreply.github.com>
  ```
- CI runs CodeQL for Go and JavaScript/TypeScript (`.github/workflows/codeql.yml`).
  Keep the build, tests, and lint green.
- Update the relevant docs in the same PR as the code change.
