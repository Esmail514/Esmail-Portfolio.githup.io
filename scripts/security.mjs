import { isIP } from 'node:net';

const STRIKE_WINDOW_MS = 5 * 60 * 1000;
const BAN_DURATION_MS = 30 * 60 * 1000;
const BAN_THRESHOLD = 10;
const GENERAL_RATE_WINDOW_MS = 60 * 1000;
const GENERAL_RATE_MAX = 180;
const AUTH_FAIL_WINDOW_MS = 15 * 60 * 1000;
const AUTH_FAIL_MAX = 10;
const MAX_TRACKED_IPS = 10_000;

const PATH_TRAVERSAL_RE = /\0|\\|(?:^|\/)\.\.(?:\/|$)|%2e%2e|%252e|%5c/i;
const WORDPRESS_PROBE_RE =
  /(?:^|\/)(?:wp-admin|wp-login|wp-includes|wp-content|wp-json|wp-config|wp-cron|wp-signup|wp-trackback|xmlrpc\.php|wlwmanifest\.xml|wordpress|wp[0-9]+\/wp-)(?:\/|$|\.)/i;
const DOTFILE_PROBE_RE = /(?:^|\/)\.(?!well-known(?:\/|$))/i;
const BACKUP_CONFIG_EXT_RE =
  /\.(?:bak|backup|old|orig|save|swp|swo|sql|sqlite|db|dump|tar|tgz|gz|bz2|xz|zip|rar|7z|log|ini|conf|cfg|yml|yaml|toml|pem|key|crt|p12|pfx|kdbx)$/i;
const LEGACY_SCRIPT_EXT_RE =
  /\.(?:php[0-9]?|phtml|phar|asp|aspx|ashx|asmx|jsp|jspx|do|action|cgi|pl|py|rb|sh|bash|exe|dll|bat|cmd)$/i;
const ADMIN_DEV_PROBE_RE =
  /(?:^|\/)(?:phpmyadmin|pma|myadmin|mysql|adminer|cpanel|webmail|roundcube|cgi-bin|@vite|__vite|node_modules|vendor|phpunit|eval-stdin|actuator|swagger|api-docs|graphql|graphiql|console|manager\/html|solr|jenkins|hudson|telescope|horizon|elfinder|ckfinder|fckeditor|tinymce|webshell|server-status|server-info|_profiler|debug\/default|ecp|owa|autodiscover|boaform|hnap1|_next\/image)(?:\/|$)/i;
const HOSTILE_UA_RE =
  /^(?:https?:\/\/)|(?:\b(?:sqlmap|nikto|nuclei|masscan|zgrab|wpscan|acunetix|nessus|openvas|dirbuster|gobuster|ffuf|feroxbuster|wfuzz|hydra|medusa|havij|netsparker|appscan|burpsuite|jorgee|morfeus|paros|pmafind|zmeu|libwww-perl)\b)/i;

const DEFAULT_TRUSTED_PROXIES = new Set(['127.0.0.1', '::1']);
const VALID_PROXY_MODES = new Set(['auto', 'cloudflare', 'nginx', 'none']);

function canonicalizeIpv6(raw) {
  try {
    const parsed = new URL(`http://[${raw}]/`).hostname.toLowerCase();
    const bare = parsed.replace(/^\[|\]$/g, '');
    // Canonicalize IPv4-mapped IPv6 (e.g. ::ffff:7f00:1 or ::FFFF:127.0.0.1) to dotted IPv4
    const mappedHex = bare.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = Number.parseInt(mappedHex[1], 16);
      const lo = Number.parseInt(mappedHex[2], 16);
      return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    }
    const mappedDotted = bare.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mappedDotted && isIP(mappedDotted[1]) === 4) {
      return mappedDotted[1];
    }
    return isIP(bare) ? bare : '';
  } catch {
    return '';
  }
}

export function normalizeIp(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let ip = raw.trim();
  const bracketed = ip.match(/^\[([^\]]+)\](?::\d{1,5})?$/);
  if (bracketed) ip = bracketed[1];
  // Strip IPv4 port if present (e.g. "203.0.113.10:54321")
  if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(ip)) ip = ip.split(':')[0];
  const lower = ip.toLowerCase();
  if (lower.startsWith('::ffff:')) {
    const tail = ip.slice(7);
    if (isIP(tail) === 4) return tail;
  }
  const kind = isIP(ip);
  if (kind === 4) return ip;
  if (kind === 6) return canonicalizeIpv6(ip);
  return '';
}

export function ipVersion(ip) {
  const normalized = normalizeIp(ip);
  const kind = isIP(normalized);
  return kind === 4 ? 'IPv4' : kind === 6 ? 'IPv6' : 'unknown';
}

export function isPrivateIp(rawIp) {
  const ip = normalizeIp(rawIp);
  if (!ip) return true;
  if (ip === '::1' || ip === '::') return true;
  if (ip.includes(':')) {
    const firstGroup = ip.split(':')[0];
    const g0 = firstGroup ? Number.parseInt(firstGroup, 16) : 0;
    // fc00::/7 (ULA) and fe80::/10 (link-local: fe80..febf)
    if ((g0 & 0xfe00) === 0xfc00) return true;
    if ((g0 & 0xffc0) === 0xfe80) return true;
    return false;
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

export function parseTrustedProxyIps(raw) {
  if (!raw) return DEFAULT_TRUSTED_PROXIES;
  const items = Array.isArray(raw) ? raw : String(raw).split(',');
  const set = new Set();
  for (const item of items) {
    const ip = normalizeIp(String(item));
    if (ip) set.add(ip);
  }
  return set.size > 0 ? set : DEFAULT_TRUSTED_PROXIES;
}

export function resolveProxyMode(raw = process.env.PROXY_MODE) {
  const mode = String(raw || 'auto').trim().toLowerCase();
  return VALID_PROXY_MODES.has(mode) ? mode : 'auto';
}

export function isTrustedProxyRemote(remoteAddress, trustedProxyIps = DEFAULT_TRUSTED_PROXIES) {
  const remoteIp = normalizeIp(remoteAddress);
  if (!remoteIp) return false;
  if (trustedProxyIps instanceof Set) return trustedProxyIps.has(remoteIp);
  return parseTrustedProxyIps(trustedProxyIps).has(remoteIp);
}

function normalizeProxyOptions(optionsOrTrustProxy) {
  if (typeof optionsOrTrustProxy === 'boolean') {
    return {
      trustProxy: optionsOrTrustProxy,
      proxyMode: resolveProxyMode(),
      trustedProxyIps: DEFAULT_TRUSTED_PROXIES,
    };
  }
  const opts = optionsOrTrustProxy || {};
  return {
    trustProxy: opts.trustProxy !== false,
    proxyMode: resolveProxyMode(opts.proxyMode),
    trustedProxyIps: opts.trustedProxyIps ? parseTrustedProxyIps(opts.trustedProxyIps) : DEFAULT_TRUSTED_PROXIES,
  };
}

function hasForwardedIpHeaders(headers = {}) {
  return Boolean(
    (typeof headers['cf-connecting-ip'] === 'string' && headers['cf-connecting-ip'].trim()) ||
      (typeof headers['x-forwarded-for'] === 'string' && headers['x-forwarded-for'].trim()) ||
      (typeof headers['x-real-ip'] === 'string' && headers['x-real-ip'].trim()) ||
      (typeof headers.forwarded === 'string' && headers.forwarded.trim()),
  );
}

function pickRightmostUntrustedIp(candidates, trustedProxyIps) {
  let rightmostValid = '';
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const ip = normalizeIp(candidates[i]);
    if (!ip) continue;
    if (!rightmostValid) rightmostValid = ip;
    if (!trustedProxyIps.has(ip) && !isPrivateIp(ip)) return ip;
  }
  return rightmostValid;
}

export function extractClientIp(request, optionsOrTrustProxy = true) {
  const remoteIp = normalizeIp(request?.socket?.remoteAddress ?? '');
  const { trustProxy, proxyMode, trustedProxyIps } = normalizeProxyOptions(optionsOrTrustProxy);
  if (!trustProxy || proxyMode === 'none' || !isTrustedProxyRemote(remoteIp, trustedProxyIps)) {
    return remoteIp;
  }
  const headers = request?.headers || {};

  if (proxyMode === 'cloudflare' || proxyMode === 'auto') {
    const cfIp = normalizeIp(String(headers['cf-connecting-ip'] ?? ''));
    if (cfIp) return cfIp;
    if (proxyMode === 'cloudflare') return remoteIp;
  }

  if (proxyMode === 'nginx' || proxyMode === 'auto') {
    const xReal = normalizeIp(String(headers['x-real-ip'] ?? ''));
    if (xReal) return xReal;
    const xff = headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const picked = pickRightmostUntrustedIp(xff.split(','), trustedProxyIps);
      if (picked) return picked;
    }
    const forwarded = headers.forwarded;
    if (typeof forwarded === 'string' && forwarded.trim()) {
      const matches = [...forwarded.matchAll(/for=(?:"?\[?([^;\],"]+)\]?"?)/gi)].map((m) => m[1]);
      const picked = pickRightmostUntrustedIp(matches, trustedProxyIps);
      if (picked) return picked;
    }
  }

  return remoteIp;
}

export function isLocalHealthCheck(request, clientIp) {
  if (request?.headers?.['x-health-check'] !== '1') return false;
  const remoteIp = normalizeIp(request?.socket?.remoteAddress ?? '');
  if (remoteIp !== '127.0.0.1' && remoteIp !== '::1') return false;
  if (hasForwardedIpHeaders(request?.headers)) return false;
  return isPrivateIp(clientIp ?? remoteIp);
}

export function parseCanonicalHost(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const url = trimmed.includes('://') ? new URL(trimmed) : new URL(`https://${trimmed}`);
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function isLoopbackHost(hostname) {
  if (!hostname) return false;
  const clean = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return clean === 'localhost' || clean === '127.0.0.1' || clean === '::1';
}

export function parseHostHeader(hostHeader) {
  if (typeof hostHeader !== 'string' || !hostHeader.trim()) {
    return { hostname: '', port: '', valid: false };
  }
  const value = hostHeader.trim().toLowerCase();
  if (/[\s/\\@#?]/.test(value)) return { hostname: '', port: '', valid: false };

  // Bracketed IPv6 host: "[::1]:3050" or "[::1]"
  if (value.startsWith('[')) {
    const end = value.indexOf(']');
    if (end <= 1) return { hostname: '', port: '', valid: false };
    const hostname = value.slice(1, end);
    const rest = value.slice(end + 1);
    if (!rest) return { hostname, port: '', valid: isIP(hostname) === 6 };
    if (!/^:\d{1,5}$/.test(rest)) return { hostname: '', port: '', valid: false };
    return { hostname, port: rest.slice(1), valid: isIP(hostname) === 6 };
  }

  const colonIdx = value.indexOf(':');
  if (colonIdx === -1) {
    return { hostname: value, port: '', valid: /^[a-z0-9.-]+$/.test(value) };
  }
  const hostname = value.slice(0, colonIdx);
  const port = value.slice(colonIdx + 1);
  if (!/^[a-z0-9.-]+$/.test(hostname) || !/^\d{1,5}$/.test(port)) {
    return { hostname: '', port: '', valid: false };
  }
  return { hostname, port, valid: true };
}

export function detectForwardedScheme(request, optionsOrTrustProxy = true) {
  if (request?.socket?.encrypted) return 'https';
  const { trustProxy, proxyMode, trustedProxyIps } = normalizeProxyOptions(optionsOrTrustProxy);
  if (!trustProxy || proxyMode === 'none' || !isTrustedProxyRemote(request?.socket?.remoteAddress, trustedProxyIps)) {
    return 'http';
  }
  const headers = request.headers || {};

  if (proxyMode === 'cloudflare' || proxyMode === 'auto') {
    const cfVisitor = headers['cf-visitor'];
    if (typeof cfVisitor === 'string' && cfVisitor.includes('scheme')) {
      try {
        const parsed = JSON.parse(cfVisitor);
        if (parsed?.scheme === 'https' || parsed?.scheme === 'http') return parsed.scheme;
      } catch {
        const match = cfVisitor.match(/"scheme"\s*:\s*"(https?)"/i);
        if (match) return match[1].toLowerCase();
      }
    }
    if (proxyMode === 'cloudflare') return '';
  }

  const xfp = headers['x-forwarded-proto'];
  if (typeof xfp === 'string' && xfp.trim()) {
    const first = xfp.split(',')[0].trim().toLowerCase();
    if (first === 'https' || first === 'http') return first;
  }

  return '';
}

export function isRequestHttps(request, optionsOrTrustProxy = true) {
  return detectForwardedScheme(request, optionsOrTrustProxy) === 'https';
}

export function detectSecurityThreat(pathname, userAgent = '', rawUrl = '') {
  const path = typeof pathname === 'string' ? pathname : '';
  const raw = typeof rawUrl === 'string' ? rawUrl : '';
  const ua = typeof userAgent === 'string' ? userAgent.trim() : '';

  if (PATH_TRAVERSAL_RE.test(path) || PATH_TRAVERSAL_RE.test(raw)) return 'path_traversal';
  if (WORDPRESS_PROBE_RE.test(path)) return 'wordpress_probe';
  if (DOTFILE_PROBE_RE.test(path)) return 'dotfile_probe';
  if (LEGACY_SCRIPT_EXT_RE.test(path)) return 'script_probe';
  if (BACKUP_CONFIG_EXT_RE.test(path)) return 'backup_probe';
  if (ADMIN_DEV_PROBE_RE.test(path)) return 'admin_dev_probe';
  if (ua && HOSTILE_UA_RE.test(ua)) return 'hostile_user_agent';
  return null;
}

export function sanitizeRedirectTarget(pathname, search = '') {
  const cleanPath = `/${String(pathname || '/').replace(/^\/+/, '').replace(/[\r\n]/g, '')}`;
  const cleanSearch = typeof search === 'string' ? search.replace(/[\r\n]/g, '') : '';
  return `${cleanPath}${cleanSearch}`;
}

export function evaluateHostAndHttps(
  request,
  urlObj,
  { canonicalHost = '', trustProxy = true, proxyMode, trustedProxyIps, enforceHttps = true, clientIp } = {},
) {
  const proxyOpts = { trustProxy, proxyMode, trustedProxyIps };
  const parsedHost = parseHostHeader(request.headers?.host);
  if (!parsedHost.valid && canonicalHost) {
    return { action: 'reject', status: 421, reason: 'invalid_host' };
  }

  const resolvedClientIp = clientIp !== undefined ? normalizeIp(clientIp) : extractClientIp(request, proxyOpts);
  const remoteIp = normalizeIp(request.socket?.remoteAddress ?? '');
  const isActuallyLocal =
    Boolean(remoteIp) &&
    isPrivateIp(remoteIp) &&
    (!resolvedClientIp || isPrivateIp(resolvedClientIp));
  const loopback = isLoopbackHost(parsedHost.hostname) && isActuallyLocal;

  if (!canonicalHost || loopback) {
    return { action: 'allow', isHttps: isRequestHttps(request, proxyOpts) };
  }

  // Reject non-standard ports (e.g. :8080, :8443, :2096, :2082) immediately
  if (parsedHost.port && parsedHost.port !== '80' && parsedHost.port !== '443') {
    return { action: 'reject', status: 421, reason: 'non_standard_port' };
  }

  const allowedApex = parsedHost.hostname === canonicalHost;
  const allowedWww = parsedHost.hostname === `www.${canonicalHost}`;
  if (!allowedApex && !allowedWww) {
    return { action: 'reject', status: 421, reason: 'unknown_host' };
  }

  const forwardedScheme = detectForwardedScheme(request, proxyOpts);
  const isHttps = forwardedScheme === 'https';
  const needsHttpsRedirect = enforceHttps && forwardedScheme === 'http';
  const needsCanonicalRedirect = allowedWww;

  if (needsHttpsRedirect || needsCanonicalRedirect) {
    const method = request.method || 'GET';
    if (method === 'GET' || method === 'HEAD') {
      const target = sanitizeRedirectTarget(urlObj.pathname, urlObj.search);
      return {
        action: 'redirect',
        status: 301,
        location: `https://${canonicalHost}${target}`,
        reason: needsCanonicalRedirect ? 'canonical_host' : 'enforce_https',
      };
    }
    return { action: 'reject', status: 403, reason: 'insecure_or_noncanonical_write' };
  }

  return { action: 'allow', isHttps };
}

function normalizedOriginPort(url) {
  if (url.port) return url.port;
  return url.protocol === 'https:' ? '443' : url.protocol === 'http:' ? '80' : '';
}

export function isSameOriginPost(request, canonicalHost = '', { isHttps = false } = {}) {
  const headers = request.headers || {};
  const fetchSite = String(headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return false;
  }

  const origin = headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    if (origin.trim() === 'null') return false;
    try {
      const originUrl = new URL(origin);
      if (originUrl.protocol !== 'https:' && originUrl.protocol !== 'http:') return false;
      if (isHttps && originUrl.protocol !== 'https:') return false;

      const originHost = originUrl.hostname.toLowerCase();
      const originPort = normalizedOriginPort(originUrl);
      const parsedHost = parseHostHeader(headers.host);
      if (parsedHost.valid) {
        const expectedPort = parsedHost.port || (isHttps ? '443' : originUrl.protocol === 'https:' ? '443' : '80');
        const expectedScheme = isHttps ? 'https:' : originUrl.protocol;
        if (originUrl.protocol === expectedScheme && originHost === parsedHost.hostname && originPort === expectedPort) {
          return true;
        }
      }
      if (
        canonicalHost &&
        originUrl.protocol === 'https:' &&
        originPort === '443' &&
        (originHost === canonicalHost || originHost === `www.${canonicalHost}`)
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  return true;
}

export function buildSecurityHeaders({ isHttps = false, isHtml = false, scriptHashes, styleHashes } = {}) {
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };

  if (isHttps) {
    headers['Strict-Transport-Security'] = 'max-age=31536000';
  }

  if (isHtml) {
    const validScriptHashes = Array.isArray(scriptHashes)
      ? scriptHashes.filter((h) => /^'sha256-[A-Za-z0-9+/=]+'$/.test(h))
      : [];
    const validStyleHashes = Array.isArray(styleHashes)
      ? styleHashes.filter((h) => /^'sha256-[A-Za-z0-9+/=]+'$/.test(h))
      : [];
    const scriptSrc = validScriptHashes.length ? `'self' ${validScriptHashes.join(' ')}` : "'self'";
    const styleSrc = validStyleHashes.length ? `'self' ${validStyleHashes.join(' ')}` : "'self'";
    const csp =
      `default-src 'self'; script-src ${scriptSrc}; style-src ${styleSrc}; style-src-elem ${styleSrc}; style-src-attr 'unsafe-inline'; ` +
      "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://formsubmit.co; form-action 'self' https://formsubmit.co; base-uri 'self'; object-src 'none'; frame-ancestors 'none'";
    headers['Content-Security-Policy'] = isHttps ? `${csp}; upgrade-insecure-requests` : csp;
  }

  return headers;
}

function setBounded(map, key, value, maxSize = MAX_TRACKED_IPS) {
  if (!map.has(key) && map.size >= maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
  map.set(key, value);
}

export function createSecurityGuard({
  strikeWindowMs = STRIKE_WINDOW_MS,
  banDurationMs = BAN_DURATION_MS,
  banThreshold = BAN_THRESHOLD,
  generalRateWindowMs = GENERAL_RATE_WINDOW_MS,
  generalRateMax = GENERAL_RATE_MAX,
  authFailWindowMs = AUTH_FAIL_WINDOW_MS,
  authFailMax = AUTH_FAIL_MAX,
} = {}) {
  const strikes = new Map();
  const bans = new Map();
  const generalRates = new Map();
  const authFails = new Map();

  function checkBan(ip, now = Date.now()) {
    if (!ip) return { banned: false, retryAfterSec: 0, shouldLog: true };
    const entry = bans.get(ip);
    if (!entry) return { banned: false, retryAfterSec: 0, shouldLog: true };
    if (now >= entry.until) {
      bans.delete(ip);
      return { banned: false, retryAfterSec: 0, shouldLog: true };
    }
    entry.blockedCount += 1;
    const retryAfterSec = Math.max(1, Math.ceil((entry.until - now) / 1000));
    // Log first blocked request after ban + periodic summary every 50 hits to prevent log flooding
    const shouldLog = entry.blockedCount === 1 || entry.blockedCount % 50 === 0;
    return { banned: true, retryAfterSec, shouldLog };
  }

  function recordStrike(ip, weight = 1, isPrivate = false, now = Date.now()) {
    if (!ip || isPrivate) return { banned: false, strikes: 0 };
    const existing = strikes.get(ip);
    if (!existing || now - existing.start > strikeWindowMs) {
      const count = weight;
      setBounded(strikes, ip, { start: now, count });
      if (count >= banThreshold) {
        setBounded(bans, ip, { until: now + banDurationMs, blockedCount: 0 });
        return { banned: true, strikes: count };
      }
      return { banned: false, strikes: count };
    }
    existing.count += weight;
    if (existing.count >= banThreshold) {
      setBounded(bans, ip, { until: now + banDurationMs, blockedCount: 0 });
      strikes.delete(ip);
      return { banned: true, strikes: existing.count };
    }
    return { banned: false, strikes: existing.count };
  }

  function checkGeneralRate(ip, isPrivate = false, now = Date.now()) {
    if (!ip || isPrivate) return { allowed: true, retryAfterSec: 0 };
    const entry = generalRates.get(ip);
    if (!entry || now - entry.start > generalRateWindowMs) {
      setBounded(generalRates, ip, { start: now, count: 1 });
      return { allowed: true, retryAfterSec: 0 };
    }
    entry.count += 1;
    if (entry.count > generalRateMax) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.start + generalRateWindowMs - now) / 1000));
      return { allowed: false, retryAfterSec };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  function isAdminAuthLocked(ip, now = Date.now()) {
    if (!ip) return { locked: false, retryAfterSec: 0 };
    const entry = authFails.get(ip);
    if (!entry) return { locked: false, retryAfterSec: 0 };
    if (now - entry.start > authFailWindowMs) {
      authFails.delete(ip);
      return { locked: false, retryAfterSec: 0 };
    }
    if (entry.count >= authFailMax) {
      return { locked: true, retryAfterSec: Math.max(1, Math.ceil((entry.start + authFailWindowMs - now) / 1000)) };
    }
    return { locked: false, retryAfterSec: 0 };
  }

  function recordAdminAuthFailure(ip, now = Date.now()) {
    if (!ip) return;
    const entry = authFails.get(ip);
    if (!entry || now - entry.start > authFailWindowMs) {
      setBounded(authFails, ip, { start: now, count: 1 });
    } else {
      entry.count += 1;
    }
  }

  function clearAdminAuthFailure(ip) {
    if (ip) authFails.delete(ip);
  }

  return {
    checkBan,
    recordStrike,
    checkGeneralRate,
    isAdminAuthLocked,
    recordAdminAuthFailure,
    clearAdminAuthFailure,
  };
}
