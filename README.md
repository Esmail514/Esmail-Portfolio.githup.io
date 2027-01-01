# Esmail Ali | Data Scientist & Software Developer

A bilingual English and Arabic portfolio for data science, data engineering, Flutter apps, web platforms, and IoT projects. Built with Next.js App Router, TypeScript, and Tailwind CSS. The fonts are bundled with the site.

## Local development

Use Node.js 22 or later. The Node version files and CI use Node.js 22.

```bash
npm ci
npm run dev
```

Open [the development site](http://localhost:3000). On Windows, `start_dev.bat` also starts the development server.

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

The production build exports to `out/`. The local preview serves that folder at [127.0.0.1:3000](http://127.0.0.1:3000) by default. To use a different preview port, set `PORT`.

## Portfolio content

Edit `src/lib/data.ts` for projects, skills, experience, and certificates. Use `issuerUrl` for a program or issuer and `credentialUrl` for the certificate holder’s personal verification page.

The contact form uses [FormSubmit](https://formsubmit.co/ajax-documentation). It keeps the entered message if the submission fails, and the tests mock the provider. Live delivery requires a confirmed recipient in FormSubmit.

## Self-hosted production & CI/CD

- **Production layout:** `<APP_ROOT>` (atomic release layout: `releases/<revision>`, `current` symlink, `shared/runtime.env`, `shared/data/analytics`, `deployer/pull-agent.py`, and admin-managed `deployer/release.sh`). The development workspace is never used as production.
- **Automated CI/CD:** `.github/workflows/deploy.yml` pins all GitHub Actions to commit SHAs, runs on every push/PR to `master` (`npm ci`, `lint`, `typecheck`, `test`, production build), packages a zero-dependency runtime tarball (`portfolio-release.tar.gz`), generates SLSA build provenance with `actions/attest-build-provenance`, and uploads it as a verified artifact.
- **Automatic zero-downtime deployment:** the deployer service (`scripts/deploy/pull-agent.py`) verifies completed successful `master` workflow runs (`jobs?filter=latest`), verifies artifact provenance via `gh attestation verify`, validates tarball entries against links/traversal, and invokes the locally installed `deployer/release.sh` (never executing `release.sh` from inside the downloaded archive). `release.sh` atomically switches `<APP_ROOT>/current`, restarts the web service, verifies `/api/health`, `/` and `/ar/` with bounded `curl` timeouts, and rolls back automatically on failure or timeout.
- **Production server:** `scripts/serve.mjs` serves `out/` with in-memory caching, encoding-specific ETag validation, Brotli/Gzip compression (`Vary: Accept-Encoding`, `q=0` support), hash-based CSP (no `'unsafe-inline'` in `script-src`, `style-src`, or `style-src-elem`), `Accept-CH` Client Hints headers, and non-blocking endpoints (`/api/analytics`, `/api/contact`, `/api/health`, and protected `/api/analytics/report`).

Server environment variables (`<APP_ROOT>/shared/runtime.env`):

- `HOST` (default `127.0.0.1`) and `PORT` (default `3000`; set to your internal port in production).
- `ANALYTICS_DATA_DIR`: persistent directory for daily NDJSON logs (`<APP_ROOT>/shared/data/analytics`).
- `TRUST_PROXY` (default `true`): trusts forwarded IP/scheme headers only when `request.socket.remoteAddress` is in `TRUSTED_PROXY_IPS` (default `127.0.0.1,::1`).
- `PROXY_MODE` (default `auto`; recommended explicit `cloudflare` or `nginx`): `cloudflare` trusts only `CF-Connecting-IP` / `CF-Visitor`; `nginx` trusts `X-Real-IP` or the rightmost untrusted hop in `X-Forwarded-For` / `Forwarded`. Set `none` for direct exposure.
- `TRUST_GEO_HEADERS` (default `false`): opt-in only when an upstream reverse proxy explicitly strips client-supplied `X-Geo-*` and `X-Country-Code` headers.
- `GEOIP_ENABLED` (default `true`): enriches public visitor IPs asynchronously on the server via HTTPS (country, city, region, approximate coordinates, ISP, ASN, VPN/Proxy/Tor/hosting) with a bounded 24-hour in-memory cache and **0ms delay** to page responses. Set `GEOIP_API_URL` (HTTPS, with `{ip}` placeholder) to use a custom provider.
- `ANALYTICS_ADMIN_TOKEN`: enables `GET /api/analytics/report?days=30` when passed via `Authorization: Bearer <token>`. You can also run `ANALYTICS_DATA_DIR=<APP_ROOT>/shared/data/analytics npm run analytics:report` on the server.

Leave `NEXT_PUBLIC_BASE_PATH` unset for a site hosted at the domain root. For an export hosted under a subpath, set it at build time and use the same value when running the server. Set `NEXT_PUBLIC_SITE_URL` to the full deployed homepage URL to generate canonical and social preview URLs.

English is served at `/`; Arabic is served at `/ar/`. Both are static pages with localized metadata, page language, and text direction. Nunito and Baloo Bhaijaan 2 are served locally through Fontsource.

The `esmailx` bespoke wordmark pairs tight geometric typography with a custom negative-space vector `x` mark (matched in `src/app/icon.svg`). A header button switches between light and dark palettes, saves the choice in `localStorage` under `esmail-theme`, and uses the system preference until a choice is saved. A small inline initializer runs before the visible body content to prevent a theme flash when reloading or changing language. Supported browsers reveal the new theme from the switch with the View Transition API; older browsers use a short fade. Reduced motion switches immediately. Storage failures leave switching usable, and system dark mode also works without JavaScript.

Scroll motion is limited to one-time project and experience entrances (320–380ms, 10–14px travel, a 60ms paired-card stagger on larger screens). `ScrollMotion` uses one IntersectionObserver, skips content already in view, and reveals focused or anchor-linked content immediately. No animation library or scroll event listener is required. Content stays visible without JavaScript, without IntersectionObserver, in print, and with reduced motion enabled. Supporting browsers also show a 2px CSS scroll-driven reading-progress line. Motion guidance: [emilkowalski-motion](https://github.com/nexu-io/open-design/tree/de4359c6ee6b4f36f9585b7d6c146e26ccb7f2bf/skills/emilkowalski-motion).

Project and experience content lives in `src/lib/data.ts`. Certificates and personal Coursera verification links live in `src/lib/certificates.ts`; the original PDFs and optimized certificate scans are in `public/certificates/`. The two LIU IT support copies for the same academic year share one card.

The contact form submits to FormSubmit and forwards messages to `asasesmail514@gmail.com`, and also archives voluntary submissions non-blockingly to `/api/contact` when hosted on your own server. It includes the visitor's email as Reply-To, a honeypot, a 15-second timeout, and localized feedback. FormSubmit requires the recipient to activate the form using the confirmation email sent after its first submission. Delivery cannot be confirmed before that activation. No email credentials or API secrets are exposed in the website. The direct email link remains available if submission fails.

## Visitor analytics & zero-lag server telemetry

The analytics pipeline is split into two performance-optimized layers so page rendering and interaction stay fast:

1. **Zero-latency server layer (`scripts/serve.mjs`, `scripts/analytics-server.mjs`, `scripts/analytics-insights.mjs`):**
   - Captures HTTP request metadata (`User-Agent`, `Accept*`, `Referer`, `Origin`, `Host`, `Sec-CH-UA*`, `Sec-Fetch-*`, path, sanitized query params, HTTP version, TLS info, request/response byte sizes, and per-IP request frequency) without adding any client-side overhead.
   - Extracts public IP and IPv4/IPv6 classification and enriches Country, City, Region, approximate coordinates, ISP, ASN, and VPN/Proxy/Tor/hosting indicators asynchronously in the background with a 24-hour IP cache.
   - Writes daily NDJSON logs under `data/analytics/` (`events-*.ndjson`, `requests-*.ndjson`, `contacts-*.ndjson`) with event-ID deduplication and rate/size limits.
   - Runs offline behavioral & technical insights (`npm run analytics:report` or protected `GET /api/analytics/report`) completely off the visitor's browser.
2. **Ultra-lightweight browser layer (`src/lib/analytics.ts`, `src/components/VisitorAnalytics.tsx`):**
   - Collects instant device/network/browser/screen properties once per page view (`< 1ms`), and defers async Client Hints (`userAgentData`) and Battery status to `requestIdleCallback`.
   - Tracks discrete low-frequency events only: page views, visible sections, scroll milestones (25/50/75/100%), foreground time, tab switches, exit summary, inactivity (`idle`), debounced viewport resizes, click positions/counts, debounced text selections, copy/paste actions, project/certificate/contact interactions, theme/language switches, and Core Web Vitals (`FCP`, `LCP`, `CLS`, `INP`, `TTFB`).
   - Buffers writes in memory with debounced `localStorage` persistence and delivers batches via `navigator.sendBeacon` / `keepalive` fetch to `/api/analytics` by default (override with `NEXT_PUBLIC_ANALYTICS_ENDPOINT`, or set to `off` to disable transport).
   - Respects the footer pause button, Do Not Track, and Global Privacy Control. No third-party analytics SDK is loaded.

## ProjectOS database mirror

Visitor analytics can be mirrored to a ProjectOS project (`<PROJECTOS_PROJECT_ID>`) with zero impact on site latency:

- **Tables (created via ProjectOS auto-API, see `scripts/projectos/schema.mjs`):** `visitors`, `visitor_sessions`, `visitor_events`, `http_requests`, `contact_submissions`.
- **Worker:** `scripts/projectos/sync.mjs` tails `<APP_ROOT>/shared/data/analytics/*.ndjson` every 3 seconds and pushes new rows in batches of 100 through the ProjectOS API, with checkpoint file `shared/data/projectos-sync-state.json`, deterministic ids for idempotent retries, immutable aggregate snapshots with rollback on transient errors, and bounded LRU caches.
- **Configuration:** `<APP_ROOT>/shared/db-sync/projectos-sync.env` (`PROJECTOS_URL`, `PROJECTOS_PROJECT_ID`, `PROJECTOS_SECRET_KEY`, `ANALYTICS_DATA_DIR`, `PROJECTOS_SYNC_STATE`), mode `600`.
- **Operations:**
  - Create/verify tables: `node scripts/projectos/create-tables.mjs`
  - One-off backfill (process pending rows and exit): `node scripts/projectos/sync.mjs --once`
  - Live worker logs: `journalctl --user -u <db-sync-service> -f`
  - The publishable key (`pos_pk_...`) is read-only; writes require the project secret key (`pos_sk_...`).
