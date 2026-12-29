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

const BASE_CSP =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://formsubmit.co; form-action 'self' https://formsubmit.co; base-uri 'self'; object-src 'none'; frame-ancestors 'none'";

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

export function detectForwardedScheme(request, trustProxy = true) {
  if (request.socket?.encrypted) return 'https';
  if (!trustProxy) return 'http';
  const headers = request.headers || {};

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

  const xfp = headers['x-forwarded-proto'];
  if (typeof xfp === 'string' && xfp.trim()) {
    const first = xfp.split(',')[0].trim().toLowerCase();
    if (first === 'https' || first === 'http') return first;
  }

  return '';
}

export function isRequestHttps(request, trustProxy = true) {
  return detectForwardedScheme(request, trustProxy) === 'https';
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

export function evaluateHostAndHttps(request, urlObj, { canonicalHost = '', trustProxy = true, enforceHttps = true } = {}) {
  const parsedHost = parseHostHeader(request.headers?.host);
  if (!parsedHost.valid && canonicalHost) {
    return { action: 'reject', status: 421, reason: 'invalid_host' };
  }

  const loopback = isLoopbackHost(parsedHost.hostname);
  if (!canonicalHost || loopback) {
    return { action: 'allow', isHttps: isRequestHttps(request, trustProxy) };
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

  const forwardedScheme = detectForwardedScheme(request, trustProxy);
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

export function isSameOriginPost(request, canonicalHost = '') {
  const headers = request.headers || {};
  const fetchSite = String(headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
    return false;
  }

  const origin = headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    if (origin.trim() === 'null') return false;
    try {
      const originHost = new URL(origin).hostname.toLowerCase();
      const reqHost = parseHostHeader(headers.host).hostname;
      if (originHost === reqHost) return true;
      if (canonicalHost && (originHost === canonicalHost || originHost === `www.${canonicalHost}`)) return true;
      return false;
    } catch {
      return false;
    }
  }

  return true;
}

export function buildSecurityHeaders({ isHttps = false, isHtml = false } = {}) {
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
    headers['Content-Security-Policy'] = isHttps ? `${BASE_CSP}; upgrade-insecure-requests` : BASE_CSP;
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
