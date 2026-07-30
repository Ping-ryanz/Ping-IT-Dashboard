# syntax=docker/dockerfile:1

# --- Stage 1: build the Svelte frontend -------------------------------------
FROM node:26-alpine@sha256:e88a35be04478413b7c71c455cd9865de9b9360e1f43456be5951032d7ac1a66 AS web
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# --- Stage 2: build the Go binary -------------------------------------------
FROM golang:1.26-alpine@sha256:0178a641fbb4858c5f1b48e34bdaabe0350a330a1b1149aabd498d0699ff5fb2 AS build
WORKDIR /src
# Cache module downloads.
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/pingd ./cmd/pingd

# --- Stage 3: minimal runtime image -----------------------------------------
FROM alpine:3.24@sha256:28bd5fe8b56d1bd048e5babf5b10710ebe0bae67db86916198a6eec434943f8b
RUN apk add --no-cache ca-certificates tzdata && adduser -D -u 10001 app
WORKDIR /app
COPY --from=build /out/pingd ./pingd
COPY --from=web /web/dist ./web/dist
USER app
EXPOSE 8080
ENV PORT=8080 STATIC_DIR=/app/web/dist

# Container-level liveness probe. /api/health is public (no auth) and exempt from
# rate limiting, so it stays reachable with SSO enabled or under load. wget ships
# with Alpine's BusyBox userland (no extra package). ${PORT} is honored so the
# probe follows an overridden port.
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/health" || exit 1

ENTRYPOINT ["./pingd"]
