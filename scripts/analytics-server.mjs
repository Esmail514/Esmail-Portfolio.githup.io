import { appendFile, mkdir } from 'node:fs/promises';
import { isIP } from 'node:net';
import { join, resolve } from 'node:path';
import { EVENT_NAMES, cleanProfile, cleanProperties, safeShortText, VISITOR_COOKIE } from '../src/lib/analytics-model.mjs';
import { detectForwardedScheme } from './security.mjs';

const GEO_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const GEO_CACHE_MAX = 5000;
const DEDUPE_MAX = 10_000;
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_ANALYTICS = 120;
const CONTACT_RATE_WINDOW_MS = 10 * 60_000;
const RATE_MAX_CONTACT = 5;
const IP_FREQ_WINDOW_MS = 60 * 60 * 1000;
const IP_FREQ_MAX_ENTRIES = 10_000;
const EVENT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const EVENT_MAX_FUTURE_MS = 5 * 60 * 1000;
const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
const VPN_DATACENTER_PATTERN =
  /vpn|proxy|tor|mullvad|nordvpn|expressvpn|surfshark|proton|cloudflare|digitalocean|hetzner|ovh|linode|vultr|amazon|aws|google cloud|google llc|azure|microsoft|oracle cloud|contabo|scaleway|m247|tencent|ucloud|alibaba|aliyun|datacenter|hosting|leaseweb|choopa|kamatera|ionos|datacamp|cdn77/i;

export function normalizeIp(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let ip = raw.trim().replace(/^\[|\]$/g, '');
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  // Strip IPv4 port if present (e.g. "203.0.113.10:54321")
  if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(ip)) ip = ip.split(':')[0];
  return isIP(ip) ? ip : '';
}

export function ipVersion(ip) {
  const kind = isIP(ip);
  return kind === 4 ? 'IPv4' : kind === 6 ? 'IPv6' : 'unknown';
}

export function isPrivateIp(ip) {
  if (!ip) return true;
  if (ip === '::1' || ip === '::') return true;
  if (ip.includes(':')) {
    const lower = ip.toLowerCase();
    return lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:');
  }
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return true;
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

export function extractClientIp(request, trustProxy = true) {
  if (trustProxy) {
    const cfIp = normalizeIp(String(request.headers['cf-connecting-ip'] ?? ''));
    if (cfIp) return cfIp;
    const xff = request.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      for (const candidate of xff.split(',')) {
        const ip = normalizeIp(candidate);
        if (ip) return ip;
      }
    }
    const xReal = normalizeIp(String(request.headers['x-real-ip'] ?? ''));
    if (xReal) return xReal;
    const forwarded = request.headers.forwarded;
    if (typeof forwarded === 'string') {
      const match = forwarded.match(/for=(?:"?\[?([^;\],"]+)\]?"?)/i);
      const ip = normalizeIp(match?.[1] ?? '');
      if (ip) return ip;
    }
  }
  return normalizeIp(request.socket?.remoteAddress ?? '');
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (typeof cookieHeader !== 'string' || !cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const name = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (name) out[name] = val;
  }
  return out;
}

function sanitizeQuery(searchParams) {
  const out = {};
  let count = 0;
  for (const [key, value] of searchParams.entries()) {
    if (count >= 20) break;
    const k = safeShortText(key, 40);
    if (!k || /pass|token|secret|auth|key/i.test(k)) continue;
    const v = safeShortText(value, 120);
    if (v !== undefined) {
      out[k] = v;
      count += 1;
    }
  }
  return out;
}

function headerStr(headers, name, maxLen = 256) {
  const value = headers[name];
  if (typeof value !== 'string') return undefined;
  return safeShortText(value, maxLen);
}

export function extractRequestMeta(request, urlObj, { trustProxy = true, requestBytes = 0, responseBytes = 0, requestCount = 1 } = {}) {
  const h = request.headers || {};
  const cookies = parseCookies(h.cookie);
  const vidCookie = safeShortText(cookies[VISITOR_COOKIE], 64);
  const ip = extractClientIp(request, trustProxy);
  const socketTls = Boolean(request.socket?.encrypted);
  const forwardedScheme = detectForwardedScheme(request, trustProxy);
  const encrypted = socketTls || forwardedScheme === 'https';
  const tlsCipher = socketTls && typeof request.socket.getCipher === 'function' ? request.socket.getCipher() : null;
  const tlsProtocol =
    (socketTls && typeof request.socket.getProtocol === 'function' ? request.socket.getProtocol() : undefined) ||
    headerStr(h, 'x-ssl-protocol', 32) ||
    headerStr(h, 'x-tls-protocol', 32) ||
    (encrypted && h['cf-ray'] ? 'TLS (Cloudflare)' : undefined);

  return {
    received_at: new Date().toISOString(),
    ip,
    ip_version: ipVersion(ip),
    is_private_ip: isPrivateIp(ip),
    method: request.method || 'GET',
    path: safeShortText(urlObj.pathname, 200) || '/',
    query: sanitizeQuery(urlObj.searchParams),
    http_version: request.httpVersion || '1.1',
    tls: {
      encrypted,
      protocol: tlsProtocol || undefined,
      cipher: tlsCipher?.name || headerStr(h, 'x-ssl-cipher', 64) || undefined,
    },
    headers: {
      user_agent: headerStr(h, 'user-agent', 300),
      accept: headerStr(h, 'accept', 160),
      accept_language: headerStr(h, 'accept-language', 120),
      accept_encoding: headerStr(h, 'accept-encoding', 80),
      referer: headerStr(h, 'referer', 300),
      origin: headerStr(h, 'origin', 120),
      host: headerStr(h, 'host', 120),
      has_cookie: Boolean(h.cookie),
      visitor_cookie: vidCookie,
      has_authorization: Boolean(h.authorization),
      sec_ch_ua: headerStr(h, 'sec-ch-ua', 200),
      sec_ch_ua_mobile: headerStr(h, 'sec-ch-ua-mobile', 16),
      sec_ch_ua_platform: headerStr(h, 'sec-ch-ua-platform', 48),
      sec_ch_ua_platform_version: headerStr(h, 'sec-ch-ua-platform-version', 48),
      sec_ch_ua_model: headerStr(h, 'sec-ch-ua-model', 64),
      sec_ch_ua_arch: headerStr(h, 'sec-ch-ua-arch', 32),
      sec_ch_ua_bitness: headerStr(h, 'sec-ch-ua-bitness', 16),
      sec_ch_ua_full_version_list: headerStr(h, 'sec-ch-ua-full-version-list', 256),
      sec_fetch_site: headerStr(h, 'sec-fetch-site', 32),
      sec_fetch_mode: headerStr(h, 'sec-fetch-mode', 32),
      sec_fetch_dest: headerStr(h, 'sec-fetch-dest', 32),
    },
    request_bytes: requestBytes,
    response_bytes: responseBytes,
    request_count: requestCount,
  };
}

function geoFromProxyHeaders(headers) {
  const country = headerStr(headers, 'x-geo-country', 64) || headerStr(headers, 'x-country-code', 16);
  const city = headerStr(headers, 'x-geo-city', 64);
  if (!country && !city) return null;
  const lat = Number(headers['x-geo-lat']);
  const lon = Number(headers['x-geo-lon']);
  const isp = headerStr(headers, 'x-geo-isp', 120);
  const org = headerStr(headers, 'x-geo-org', 120);
  return {
    source: 'proxy-headers',
    country,
    country_code: headerStr(headers, 'x-geo-country-code', 8),
    region: headerStr(headers, 'x-geo-region', 64),
    city,
    latitude: Number.isFinite(lat) ? lat : undefined,
    longitude: Number.isFinite(lon) ? lon : undefined,
    timezone: headerStr(headers, 'x-geo-timezone', 64),
    isp,
    org,
    asn: headerStr(headers, 'x-geo-asn', 32),
    is_vpn_or_proxy: headers['x-geo-proxy'] === 'true' || VPN_DATACENTER_PATTERN.test(`${isp ?? ''} ${org ?? ''}`),
    is_tor: headers['x-geo-tor'] === 'true',
    is_hosting: headers['x-geo-hosting'] === 'true',
  };
}

function geoFromCloudflareHeaders(headers) {
  const cfCountry = headerStr(headers, 'cf-ipcountry', 8)?.toUpperCase();
  if (!cfCountry || cfCountry === 'XX') return null;
  if (cfCountry === 'T1') {
    return {
      source: 'cloudflare-headers',
      country: 'Tor Network',
      country_code: 'T1',
      is_vpn_or_proxy: true,
      is_tor: true,
      is_hosting: false,
    };
  }
  if (!/^[A-Z]{2}$/.test(cfCountry)) return null;
  let countryName = cfCountry;
  try {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    countryName = names.of(cfCountry) || cfCountry;
  } catch {
    countryName = cfCountry;
  }
  return {
    source: 'cloudflare-headers',
    country: safeShortText(countryName, 64),
    country_code: cfCountry,
    city: headerStr(headers, 'cf-ipcity', 64),
    region: headerStr(headers, 'cf-region', 64),
    timezone: headerStr(headers, 'cf-timezone', 64),
  };
}

function normalizeGeoPayload(data, source) {
  if (!data || typeof data !== 'object') return null;
  // ipwho.is format
  if (data.success === true) {
    const conn = data.connection || {};
    const sec = data.security || {};
    const isp = safeShortText(conn.isp, 120);
    const org = safeShortText(conn.org, 120);
    const asn = conn.asn ? `AS${conn.asn}` : undefined;
    const isVpn = Boolean(sec.vpn || sec.proxy) || VPN_DATACENTER_PATTERN.test(`${isp ?? ''} ${org ?? ''}`);
    return {
      source,
      country: safeShortText(data.country, 64),
      country_code: safeShortText(data.country_code, 8),
      region: safeShortText(data.region, 64),
      city: safeShortText(data.city, 64),
      latitude: typeof data.latitude === 'number' ? Math.round(data.latitude * 1000) / 1000 : undefined,
      longitude: typeof data.longitude === 'number' ? Math.round(data.longitude * 1000) / 1000 : undefined,
      timezone: safeShortText(data.timezone?.id, 64),
      isp,
      org,
      asn,
      is_vpn_or_proxy: isVpn,
      is_tor: Boolean(sec.tor),
      is_hosting: Boolean(sec.hosting) || VPN_DATACENTER_PATTERN.test(`${isp ?? ''} ${org ?? ''}`),
    };
  }
  // ip-api.com format
  if (data.status === 'success') {
    const isp = safeShortText(data.isp, 120);
    const org = safeShortText(data.org, 120);
    const asnMatch = typeof data.as === 'string' ? data.as.match(/AS\d+/i)?.[0] : undefined;
    const isVpn = Boolean(data.proxy) || VPN_DATACENTER_PATTERN.test(`${isp ?? ''} ${org ?? ''}`);
    return {
      source,
      country: safeShortText(data.country, 64),
      country_code: safeShortText(data.countryCode, 8),
      region: safeShortText(data.regionName, 64),
      city: safeShortText(data.city, 64),
      latitude: typeof data.lat === 'number' ? Math.round(data.lat * 1000) / 1000 : undefined,
      longitude: typeof data.lon === 'number' ? Math.round(data.lon * 1000) / 1000 : undefined,
      timezone: safeShortText(data.timezone, 64),
      isp,
      org,
      asn: asnMatch,
      is_mobile_network: typeof data.mobile === 'boolean' ? data.mobile : undefined,
      is_vpn_or_proxy: isVpn,
      is_tor: /tor\s?exit|tor\s?project/i.test(`${isp ?? ''} ${org ?? ''}`),
      is_hosting: Boolean(data.hosting) || VPN_DATACENTER_PATTERN.test(`${isp ?? ''} ${org ?? ''}`),
    };
  }
  return null;
}

function dateStamp(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function createAnalyticsStore({
  dataDir = process.env.ANALYTICS_DATA_DIR || resolve(process.cwd(), 'data', 'analytics'),
  trustProxy = process.env.TRUST_PROXY !== 'false',
  geoIpEnabled = process.env.GEOIP_ENABLED !== 'false',
  geoApiTemplate = process.env.GEOIP_API_URL || '',
  logPrivateRequests = process.env.LOG_PRIVATE_REQUESTS === 'true',
  fetchImpl = fetch,
} = {}) {
  const geoCache = new Map();
  const geoInFlight = new Map();
  const seenEventIds = new Set();
  const rateBuckets = new Map();
  const ipFrequency = new Map();
  let dirReady = false;
  let writeChain = Promise.resolve();

  async function ensureDir() {
    if (dirReady) return;
    await mkdir(dataDir, { recursive: true });
    dirReady = true;
  }

  function appendLine(prefix, record) {
    const file = join(dataDir, `${prefix}-${dateStamp()}.ndjson`);
    const line = `${JSON.stringify(record)}\n`;
    writeChain = writeChain
      .then(async () => {
        await ensureDir();
        await appendFile(file, line, 'utf8');
      })
      .catch(() => {
        /* Never crash the HTTP server on disk write error. */
      });
    return writeChain;
  }

  function checkRateLimit(bucketKey, maxPerWindow, windowMs = RATE_WINDOW_MS) {
    const now = Date.now();
    const entry = rateBuckets.get(bucketKey);
    if (!entry || now - entry.start > windowMs) {
      if (rateBuckets.size > 10_000) rateBuckets.clear();
      rateBuckets.set(bucketKey, { start: now, count: 1 });
      return true;
    }
    entry.count += 1;
    return entry.count <= maxPerWindow;
  }

  function trackIpRequest(ip) {
    if (!ip) return 1;
    const now = Date.now();
    const entry = ipFrequency.get(ip);
    if (!entry || now - entry.start > IP_FREQ_WINDOW_MS) {
      if (ipFrequency.size >= IP_FREQ_MAX_ENTRIES) {
        const oldestKey = ipFrequency.keys().next().value;
        if (oldestKey) ipFrequency.delete(oldestKey);
      }
      ipFrequency.set(ip, { start: now, count: 1 });
      return 1;
    }
    entry.count += 1;
    return entry.count;
  }

  function rememberEventId(id) {
    if (seenEventIds.has(id)) return false;
    if (seenEventIds.size >= DEDUPE_MAX) {
      const oldest = seenEventIds.values().next().value;
      if (oldest) seenEventIds.delete(oldest);
    }
    seenEventIds.add(id);
    return true;
  }

  function fastGeoOnly(ip, headers = {}) {
    if (!ip || isPrivateIp(ip)) return { scope: 'private' };
    const fromProxy = geoFromProxyHeaders(headers);
    if (fromProxy) return fromProxy;
    const cached = geoCache.get(ip);
    if (cached && Date.now() - cached.at < GEO_CACHE_TTL_MS) return cached.value;
    const fromCf = geoFromCloudflareHeaders(headers);
    if (fromCf) return fromCf;
    return { scope: 'public', lookup: 'skipped' };
  }

  async function lookupGeoIp(ip, headers = {}) {
    if (!ip || isPrivateIp(ip)) return { scope: 'private' };

    const fromProxy = geoFromProxyHeaders(headers);
    if (fromProxy) return fromProxy;
    if (!geoIpEnabled) return geoFromCloudflareHeaders(headers) || { scope: 'public', lookup: 'disabled' };

    const cached = geoCache.get(ip);
    if (cached && Date.now() - cached.at < GEO_CACHE_TTL_MS) {
      return cached.value;
    }
    if (geoInFlight.has(ip)) return geoInFlight.get(ip);

    const providers = geoApiTemplate
      ? [{ name: 'custom', url: geoApiTemplate.replace('{ip}', encodeURIComponent(ip)) }]
      : [
          { name: 'ipwho.is', url: `https://ipwho.is/${encodeURIComponent(ip)}` },
          {
            name: 'ip-api',
            url: `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,countryCode,regionName,city,lat,lon,timezone,isp,org,as,mobile,proxy,hosting`,
          },
        ];

    const promise = (async () => {
      for (const provider of providers) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        try {
          const res = await fetchImpl(provider.url, {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          });
          if (!res.ok) continue;
          const json = await res.json();
          const normalized = normalizeGeoPayload(json, provider.name);
          if (normalized) {
            if (geoCache.size >= GEO_CACHE_MAX) {
              const oldestKey = geoCache.keys().next().value;
              if (oldestKey) geoCache.delete(oldestKey);
            }
            geoCache.set(ip, { at: Date.now(), value: normalized });
            return normalized;
          }
        } catch {
          /* Try next provider silently without affecting site traffic. */
        } finally {
          clearTimeout(timeout);
        }
      }
      const fallback = geoFromCloudflareHeaders(headers) || { scope: 'public', lookup: 'unavailable' };
      geoCache.set(ip, { at: Date.now() - GEO_CACHE_TTL_MS + 5 * 60_000, value: fallback });
      return fallback;
    })().finally(() => {
      geoInFlight.delete(ip);
    });

    geoInFlight.set(ip, promise);
    return promise;
  }

  function sanitizeIncomingEvent(raw) {
    if (!raw || typeof raw !== 'object') return null;
    if (typeof raw.id !== 'string' || !/^[a-f0-9-]{8,64}$/i.test(raw.id)) return null;
    if (!EVENT_NAMES.has(raw.name)) return null;
    if (typeof raw.at !== 'number' || !Number.isFinite(raw.at)) return null;
    const now = Date.now();
    if (raw.at > now + EVENT_MAX_FUTURE_MS || raw.at < now - EVENT_MAX_AGE_MS) return null;
    if (!rememberEventId(raw.id)) return null;

    const event = {
      id: raw.id,
      name: raw.name,
      at: raw.at,
      visitor_id: safeShortText(raw.visitor_id, 64),
      session_id: safeShortText(raw.session_id, 64),
      page_id: safeShortText(raw.page_id, 64),
      path: safeShortText(raw.path, 120),
      locale: raw.locale === 'ar' ? 'ar' : 'en',
      language: safeShortText(raw.language, 16),
      device: safeShortText(raw.device, 16),
      browser: safeShortText(raw.browser, 32),
      os: safeShortText(raw.os, 32),
      properties: cleanProperties(raw.properties),
    };

    if (raw.profile && typeof raw.profile === 'object') {
      const cleaned = cleanProfile(raw.profile);
      if (Object.keys(cleaned).length) event.profile = cleaned;
    }

    if (raw.acquisition && typeof raw.acquisition === 'object') {
      const ref = safeShortText(raw.acquisition.referrer_host, 120) || '';
      const camp = {};
      if (raw.acquisition.campaign && typeof raw.acquisition.campaign === 'object') {
        for (const [k, v] of Object.entries(raw.acquisition.campaign)) {
          if (['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].includes(k)) {
            const val = safeShortText(v, 60);
            if (val) camp[k] = val;
          }
        }
      }
      event.acquisition = { referrer_host: ref, campaign: camp };
    }

    return event;
  }

  function ingestBatchAsync(request, urlObj, payload, requestBytes) {
    const ip = extractClientIp(request, trustProxy);
    if (!checkRateLimit(`analytics:${ip}`, RATE_MAX_ANALYTICS)) {
      return { status: 429, accepted: 0 };
    }
    if (!payload || !Array.isArray(payload.events) || payload.events.length === 0) {
      return { status: 400, accepted: 0 };
    }

    const events = payload.events
      .slice(0, 50)
      .map(sanitizeIncomingEvent)
      .filter(Boolean);

    const requestCount = trackIpRequest(ip);
    const requestMeta = extractRequestMeta(request, urlObj, {
      trustProxy,
      requestBytes,
      responseBytes: 0,
      requestCount,
    });

    if (events.length > 0) {
      // Completely asynchronous enrichment & disk persistence: caller already gets 202 immediately!
      void lookupGeoIp(ip, request.headers).then(geo => {
        for (const event of events) {
          void appendLine('events', {
            schema_version: 2,
            event,
            server: { ...requestMeta, geo },
          });
        }
      });
    }

    return { status: 202, accepted: events.length };
  }

  function logPageRequestAsync(request, urlObj, { statusCode, responseBytes }) {
    if (request.headers?.['x-health-check'] === '1') return;
    const ip = extractClientIp(request, trustProxy);
    if (!logPrivateRequests && isPrivateIp(ip)) return;

    const requestCount = trackIpRequest(ip);
    const requestMeta = extractRequestMeta(request, urlObj, {
      trustProxy,
      requestBytes: Number(request.headers['content-length'] || 0) || 0,
      responseBytes,
      requestCount,
    });

    // Avoid wasting external GeoIP API quota on 404/error probes; use cached or Cloudflare geo headers
    if (statusCode >= 400) {
      const geo = fastGeoOnly(ip, request.headers);
      void appendLine('requests', {
        status_code: statusCode,
        server: { ...requestMeta, geo },
      });
      return;
    }

    void lookupGeoIp(ip, request.headers).then(geo => {
      void appendLine('requests', {
        status_code: statusCode,
        server: { ...requestMeta, geo },
      });
    });
  }

  function logSecurityEventAsync(request, urlObj, { statusCode, responseBytes = 0, reason = '' }) {
    if (request.headers?.['x-health-check'] === '1') return;
    const ip = extractClientIp(request, trustProxy);
    if (!logPrivateRequests && isPrivateIp(ip)) return;

    const requestCount = trackIpRequest(ip);
    const requestMeta = extractRequestMeta(request, urlObj, {
      trustProxy,
      requestBytes: Number(request.headers['content-length'] || 0) || 0,
      responseBytes,
      requestCount,
    });
    // Zero external GeoIP calls for blocked security events — rely strictly on cache or Cloudflare headers
    const geo = fastGeoOnly(ip, request.headers);
    void appendLine('requests', {
      status_code: statusCode,
      security_reason: safeShortText(reason, 48),
      server: { ...requestMeta, geo },
    });
  }

  function ingestContactAsync(request, urlObj, payload, requestBytes) {
    const ip = extractClientIp(request, trustProxy);
    if (!checkRateLimit(`contact:${ip}`, RATE_MAX_CONTACT, CONTACT_RATE_WINDOW_MS)) {
      return { status: 429, saved: false };
    }
    // Reject honeypot spam silently/firmly
    if (typeof payload?._honey === 'string' && payload._honey.trim().length > 0) {
      return { status: 400, saved: false };
    }
    const name = safeShortText(payload?.name, 100);
    const email = safeShortText(payload?.email, 254);
    const message = safeShortText(payload?.message, 5000);
    if (!name || name.length < 2 || !email || !EMAIL_RE.test(email) || !message || message.length < 10) {
      return { status: 400, saved: false };
    }
    const requestCount = trackIpRequest(ip);
    const requestMeta = extractRequestMeta(request, urlObj, {
      trustProxy,
      requestBytes,
      responseBytes: 0,
      requestCount,
    });

    void lookupGeoIp(ip, request.headers).then(geo => {
      void appendLine('contacts', {
        received_at: requestMeta.received_at,
        contact: {
          name,
          email,
          message,
          locale: payload?.locale === 'ar' ? 'ar' : 'en',
          page_url: safeShortText(payload?.page_url, 300),
        },
        server: { ...requestMeta, geo },
      });
    });

    return { status: 202, saved: true };
  }

  async function flushDisk() {
    await Promise.allSettled([...geoInFlight.values()]);
    await writeChain;
  }

  return {
    ingestBatchAsync,
    logPageRequestAsync,
    logSecurityEventAsync,
    ingestContactAsync,
    lookupGeoIp,
    flushDisk,
    dataDir,
    trustProxy,
  };
}
