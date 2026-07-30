# Security Policy

Ping (the non-compliance dashboard) exists to help security teams, so we take
the security of the project itself seriously. Thank you for helping keep it and
its users safe.

## Supported versions

Ping is developed as a continuously deployed application rather than as numbered
releases. Security fixes are applied to the `main` branch, and deployments are
expected to track it.

| Version                | Supported          |
| ---------------------- | ------------------ |
| `main` (latest commit) | :white_check_mark: |
| Older commits / forks  | :x:                |

If you run a pinned build, please confirm an issue still reproduces against the
current `main` before reporting.

## Reporting a vulnerability

**Please do not open a public issue, pull request, or discussion for a security
vulnerability.** Public reports expose users before a fix is available.

Instead, report privately through GitHub's built-in **private vulnerability
reporting**:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability** (under *Advisories*).
3. Fill in the advisory form.

This opens a private channel visible only to you and the maintainers. If private
reporting is not enabled or you cannot access it, contact a repository
maintainer/owner directly and ask for a private channel — still without
disclosing details publicly.

### What to include

A good report lets us reproduce and triage quickly. Where possible, include:

- The type of issue (e.g. authentication bypass, injection, SSRF, secret
  exposure, privilege escalation).
- The affected component or endpoint (for example a specific `/api/...` route,
  the session/cookie handling, API-key handling, or a platform `Source`).
- Step-by-step reproduction, a proof-of-concept, or a minimal request sequence.
- The impact and any preconditions (required role, configuration, or network
  position).
- The commit SHA or deployment you tested against.

## What to expect

We handle reports on a best-effort basis and aim to:

- **Acknowledge** your report within a few business days.
- Provide an initial **assessment and severity** shortly after triage.
- Keep you **updated** on remediation progress.
- **Credit** you in the resulting advisory once a fix ships, unless you prefer
  to remain anonymous.

We ask that you practice **coordinated disclosure**: give us a reasonable chance
to release a fix before any public disclosure, and avoid accessing, modifying,
or exfiltrating data that is not yours while investigating.

## Scope

**In scope** — vulnerabilities in this repository's own code and configuration,
including:

- Authentication and authorization (Entra OIDC sign-in, encrypted sessions,
  `admin`/`viewer` role enforcement, managed API keys, the legacy static API
  key).
- The HTTP/WebSocket API and its middleware (rate limiting, throttling, request
  size limits, security headers).
- Handling of secrets and credentials for the platform integrations.
- Reconciliation/data-handling logic that could leak or corrupt device data.
- The build and CI configuration (for example a supply-chain weakness in the
  workflows).

**Out of scope** — for example:

- Vulnerabilities in the upstream platform vendors we integrate with (Sophos,
  Rapid7, Microsoft Entra/Intune, NinjaOne, Active Directory). Report those to
  the respective vendor.
- Vulnerabilities in third-party dependencies that are already tracked upstream.
  These are monitored automatically (see below); if a dependency advisory is not
  yet flagged here, a report is welcome.
- Findings that require a already-compromised host, a malicious administrator, or
  physical access.
- Best-practice or hardening suggestions with no concrete exploit — please open a
  normal issue or a roadmap proposal for those.

## Our ongoing security practices

To reduce the window for issues, CI on every change runs:

- **CodeQL** static analysis (Go and JavaScript/TypeScript).
- **`govulncheck`** for known Go vulnerabilities.
- **`gosec`** for Go security anti-patterns.
- **`gitleaks`** secret scanning.
- **`npm audit`** for the frontend.

Dependency updates are automated via **Dependabot**, and Dependabot security
alerts are monitored and resolved on `main`.

---

> Maintainers: tune the response timelines, contacts, and scope above to match
> your team's actual commitments, and enable **Private vulnerability reporting**
> in *Settings → Code security and analysis* so the reporting flow above works.
