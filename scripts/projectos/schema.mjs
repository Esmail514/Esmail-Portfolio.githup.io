/**
 * ProjectOS table definitions + record mappers for the portfolio analytics.
 *
 * These tables mirror the analytics data written by scripts/analytics-server.mjs
 * to the NDJSON files, and are created through the ProjectOS auto-API.
 */

import { createHash } from 'node:crypto';

const c = (name, type, isRequired = false, isUnique = false) => ({ name, type, isRequired, isUnique });

export const TABLES = [
  {
    name: 'visitors',
    displayName: 'Visitors',
    description: 'One row per unique visitor with first/last seen and last known context.',
    columns: [
      c('visitor_id', 'string', true, true),
      c('first_seen_at', 'datetime', true),
      c('last_seen_at', 'datetime', true),
      c('visit_count', 'number'),
      c('is_returning', 'boolean'),
      c('last_locale', 'string'),
      c('last_device', 'string'),
      c('last_os', 'string'),
      c('last_browser', 'string'),
      c('last_country', 'string'),
      c('last_country_code', 'string'),
      c('last_city', 'string'),
      c('last_isp', 'string'),
      c('last_path', 'string'),
      c('updated_at', 'datetime'),
    ],
  },
  {
    name: 'visitor_sessions',
    displayName: 'Visitor sessions',
    description: 'One row per visit session: network/GeoIP, device, screen and engagement.',
    columns: [
      c('session_id', 'string', true, true),
      c('visitor_id', 'string'),
      c('started_at', 'datetime', true),
      c('ended_at', 'datetime'),
      c('duration_ms', 'number'),
      c('max_scroll_pct', 'number'),
      c('total_clicks', 'number'),
      c('page_views', 'number'),
      c('entry_path', 'string'),
      c('exit_path', 'string'),
      c('locale', 'string'),
      c('referrer_host', 'string'),
      c('utm_source', 'string'),
      c('utm_medium', 'string'),
      c('utm_campaign', 'string'),
      c('ip_address', 'string'),
      c('ip_version', 'string'),
      c('country', 'string'),
      c('country_code', 'string'),
      c('region', 'string'),
      c('city', 'string'),
      c('latitude', 'number'),
      c('longitude', 'number'),
      c('geo_timezone', 'string'),
      c('isp', 'string'),
      c('org', 'string'),
      c('asn', 'string'),
      c('is_vpn_or_proxy', 'boolean'),
      c('is_tor', 'boolean'),
      c('is_hosting', 'boolean'),
      c('device_type', 'string'),
      c('os_name', 'string'),
      c('os_version', 'string'),
      c('browser_name', 'string'),
      c('browser_version', 'string'),
      c('browser_engine', 'string'),
      c('cpu_arch', 'string'),
      c('cpu_cores', 'number'),
      c('ram_gb', 'number'),
      c('battery_level', 'number'),
      c('battery_charging', 'boolean'),
      c('effective_type', 'string'),
      c('downlink_mbps', 'number'),
      c('rtt_ms', 'number'),
      c('timezone', 'string'),
      c('utc_offset_min', 'number'),
      c('screen_w', 'number'),
      c('screen_h', 'number'),
      c('viewport_w', 'number'),
      c('viewport_h', 'number'),
      c('dpr', 'number'),
      c('color_scheme', 'string'),
      c('reduced_motion', 'boolean'),
      c('hdr_support', 'boolean'),
      c('webdriver', 'boolean'),
      c('touch_support', 'boolean'),
      c('max_touch_points', 'number'),
      c('profile_json', 'json'),
      c('is_engaged_reader', 'boolean'),
      c('has_hiring_intent', 'boolean'),
      c('is_high_tech', 'boolean'),
      c('bot_risk', 'boolean'),
    ],
  },
  {
    name: 'visitor_events',
    displayName: 'Visitor events',
    description: 'Every client event: page views, sections, scroll, clicks, vitals, exit.',
    columns: [
      c('event_id', 'string', true, true),
      c('visitor_id', 'string'),
      c('session_id', 'string'),
      c('page_id', 'string'),
      c('event_name', 'string', true),
      c('occurred_at', 'datetime', true),
      c('path', 'string'),
      c('locale', 'string'),
      c('language', 'string'),
      c('device', 'string'),
      c('browser', 'string'),
      c('os', 'string'),
      c('target', 'string'),
      c('section', 'string'),
      c('percent', 'number'),
      c('duration_ms', 'number'),
      c('metric_value', 'number'),
      c('x_pct', 'number'),
      c('y_pct', 'number'),
      c('properties_json', 'json'),
      c('profile_json', 'json'),
      c('country', 'string'),
      c('country_code', 'string'),
      c('region', 'string'),
      c('city', 'string'),
      c('ip_address', 'string'),
      c('user_agent', 'string'),
      c('referrer_host', 'string'),
    ],
  },
  {
    name: 'http_requests',
    displayName: 'HTTP requests',
    description: 'Server-side HTTP request log with headers, TLS and GeoIP enrichment.',
    columns: [
      c('request_id', 'string', true, true),
      c('received_at', 'datetime', true),
      c('ip_address', 'string'),
      c('ip_version', 'string'),
      c('method', 'string'),
      c('path', 'string'),
      c('status_code', 'number'),
      c('http_version', 'string'),
      c('tls_encrypted', 'boolean'),
      c('tls_protocol', 'string'),
      c('tls_cipher', 'string'),
      c('request_bytes', 'number'),
      c('response_bytes', 'number'),
      c('request_count', 'number'),
      c('visitor_cookie', 'string'),
      c('user_agent', 'string'),
      c('accept_language', 'string'),
      c('referer', 'string'),
      c('origin', 'string'),
      c('host', 'string'),
      c('sec_ch_ua_platform', 'string'),
      c('sec_fetch_site', 'string'),
      c('country', 'string'),
      c('country_code', 'string'),
      c('region', 'string'),
      c('city', 'string'),
      c('isp', 'string'),
      c('asn', 'string'),
      c('is_vpn_or_proxy', 'boolean'),
      c('is_tor', 'boolean'),
      c('is_hosting', 'boolean'),
      c('headers_json', 'json'),
      c('query_json', 'json'),
    ],
  },
  {
    name: 'contact_submissions',
    displayName: 'Contact submissions',
    description: 'Voluntary messages submitted through the contact form.',
    columns: [
      c('contact_id', 'string', true, true),
      c('received_at', 'datetime', true),
      c('name', 'string', true),
      c('email', 'string', true),
      c('message', 'string', true),
      c('locale', 'string'),
      c('page_url', 'string'),
      c('ip_address', 'string'),
      c('country', 'string'),
      c('city', 'string'),
      c('visitor_cookie', 'string'),
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const str = (v, max = 500) => {
  if (v == null) return undefined;
  const s = String(v);
  return s.length > max ? s.slice(0, max) : s;
};

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

const bool = (v) => (typeof v === 'boolean' ? v : undefined);

const iso = (ms) => {
  if (typeof ms === 'number' && Number.isFinite(ms)) return new Date(ms).toISOString();
  if (typeof ms === 'string' && ms) {
    const t = Date.parse(ms);
    if (Number.isFinite(t)) return new Date(t).toISOString();
  }
  return undefined;
};

const isBotUserAgent = (ua) =>
  typeof ua === 'string' &&
  /(?:^https?:\/\/|bot|crawler|spider|headless|phantomjs|puppeteer|playwright|selenium|curl|wget|python-requests|python-urllib|go-http-client|scrapy|sqlmap|nikto|nuclei|masscan|zgrab|wpscan|libwww-perl)/i.test(ua);

/* ------------------------------------------------------------------ */
/* Mappers                                                             */
/* ------------------------------------------------------------------ */

export function mapEvent(record) {
  const event = record?.event;
  if (!event || typeof event.id !== 'string' || typeof event.name !== 'string') return null;
  const server = record.server || {};
  const geo = server.geo || {};
  const headers = server.headers || {};
  const profile = event.profile || {};
  const props = event.properties || {};
  const acquisition = event.acquisition || {};

  const row = {
    event_id: event.id,
    visitor_id: str(event.visitor_id, 64),
    session_id: str(event.session_id, 64),
    page_id: str(event.page_id, 64),
    event_name: str(event.name, 40),
    occurred_at: iso(event.at),
    path: str(event.path, 120),
    locale: str(event.locale, 8),
    language: str(event.language, 16),
    device: str(event.device, 16),
    browser: str(event.browser, 32),
    os: str(event.os, 32),
    target: str(props.target, 64),
    section: str(props.section ?? (event.name === 'section_view' ? props.target : props.tag), 64),
    percent: num(props.percent),
    duration_ms: num(props.duration_ms),
    metric_value: num(props.value),
    x_pct: num(props.x_pct),
    y_pct: num(props.y_pct),
    properties_json: Object.keys(props).length ? props : undefined,
    profile_json: Object.keys(profile).length ? profile : undefined,
    country: str(geo.country, 64),
    country_code: str(geo.country_code, 8),
    region: str(geo.region, 64),
    city: str(geo.city, 64),
    ip_address: str(server.ip, 64),
    user_agent: str(headers.user_agent, 300),
    referrer_host: str(acquisition.referrer_host, 120),
  };
  return compact(row);
}

export function mapRequest(record) {
  const server = record?.server;
  if (!server || typeof server.received_at !== 'string') return null;
  const geo = server.geo || {};
  const headers = server.headers || {};
  const tls = server.tls || {};
  return compact({
    request_id: requestId(record),
    received_at: iso(server.received_at),
    ip_address: str(server.ip, 64),
    ip_version: str(server.ip_version, 8),
    method: str(server.method, 12),
    path: str(server.path, 200),
    status_code: num(record.status_code ?? server.status_code),
    http_version: str(server.http_version, 12),
    tls_encrypted: bool(tls.encrypted),
    tls_protocol: str(tls.protocol, 32),
    tls_cipher: str(tls.cipher, 64),
    request_bytes: num(server.request_bytes),
    response_bytes: num(server.response_bytes),
    request_count: num(server.request_count),
    visitor_cookie: str(headers.visitor_cookie, 64),
    user_agent: str(headers.user_agent, 300),
    accept_language: str(headers.accept_language, 120),
    referer: str(headers.referer, 300),
    origin: str(headers.origin, 120),
    host: str(headers.host, 120),
    sec_ch_ua_platform: str(headers.sec_ch_ua_platform, 48),
    sec_fetch_site: str(headers.sec_fetch_site, 32),
    country: str(geo.country, 64),
    country_code: str(geo.country_code, 8),
    region: str(geo.region, 64),
    city: str(geo.city, 64),
    isp: str(geo.isp, 120),
    asn: str(geo.asn, 32),
    is_vpn_or_proxy: bool(geo.is_vpn_or_proxy),
    is_tor: bool(geo.is_tor),
    is_hosting: bool(geo.is_hosting),
    headers_json: headers,
    query_json: Object.keys(server.query || {}).length ? server.query : undefined,
  });
}

export function mapContact(record) {
  const contact = record?.contact;
  if (!contact) return null;
  const server = record.server || {};
  const geo = server.geo || {};
  const headers = server.headers || {};
  return compact({
    contact_id: contactId(record),
    received_at: iso(record.received_at ?? server.received_at),
    name: str(contact.name, 100),
    email: str(contact.email, 254),
    message: str(contact.message, 5000),
    locale: str(contact.locale, 8),
    page_url: str(contact.page_url, 300),
    ip_address: str(server.ip, 64),
    country: str(geo.country, 64),
    city: str(geo.city, 64),
    visitor_cookie: str(headers.visitor_cookie, 64),
  });
}

/* ------------------------------------------------------------------ */
/* Aggregations (sessions + visitors)                                  */
/* ------------------------------------------------------------------ */

const CLICK_EVENT_NAMES = new Set([
  'click',
  'project_open',
  'project_link',
  'certificate_open',
  'certificate_verify',
  'external_link',
  'contact_link',
  'contact_submit',
]);

export function mergeSession(current, record) {
  const event = record?.event;
  if (!event || !event.session_id) return current;
  const server = record.server || {};
  const geo = server.geo || {};
  const profile = event.profile || {};
  const props = event.properties || {};
  const acquisition = event.acquisition || {};
  const at = num(event.at) ?? Date.now();

  const next = current
    ? {
        ...current,
        ...(current.profile_json ? { profile_json: { ...current.profile_json } } : {}),
      }
    : {
        session_id: event.session_id,
        visitor_id: event.visitor_id,
        started_at: iso(at),
        ended_at: iso(at),
        entry_path: event.path,
        locale: event.locale,
        page_views: 0,
        total_clicks: 0,
        max_scroll_pct: 0,
      };

  const prevStartMs = Date.parse(next.started_at);
  const prevEndMs = Date.parse(next.ended_at || next.started_at);
  const startMs = Number.isFinite(prevStartMs) ? Math.min(prevStartMs, at) : at;
  const endMs = Number.isFinite(prevEndMs) ? Math.max(prevEndMs, at) : at;

  next.visitor_id = next.visitor_id || event.visitor_id;
  if (!Number.isFinite(prevStartMs) || at < prevStartMs) {
    if (event.path) next.entry_path = event.path;
  }
  next.started_at = iso(startMs);
  next.ended_at = iso(endMs);
  next.duration_ms = Math.max(0, endMs - startMs);
  next.page_views = (next.page_views || 0) + (event.name === 'page_view' ? 1 : 0);
  next.total_clicks = (next.total_clicks || 0) + (CLICK_EVENT_NAMES.has(event.name) ? 1 : 0);
  if (typeof props.percent === 'number') next.max_scroll_pct = Math.max(next.max_scroll_pct || 0, props.percent);
  if ((event.name === 'page_exit' || event.name === 'navigation') && (!Number.isFinite(prevEndMs) || at >= prevEndMs)) {
    next.exit_path = event.path;
  }
  if (acquisition.referrer_host && !next.referrer_host) next.referrer_host = acquisition.referrer_host;
  const campaign = acquisition.campaign || {};
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign']) {
    if (campaign[key] && !next[key]) next[key] = campaign[key];
  }

  // Network / GeoIP (server-side enrichment).
  next.ip_address = next.ip_address || server.ip;
  next.ip_version = next.ip_version || server.ip_version;
  for (const key of ['country', 'country_code', 'region', 'city', 'latitude', 'longitude', 'isp', 'org', 'asn']) {
    if (geo[key] !== undefined && next[key] === undefined) next[key] = geo[key];
  }
  if (geo.timezone && !next.geo_timezone) next.geo_timezone = geo.timezone;
  for (const key of ['is_vpn_or_proxy', 'is_tor', 'is_hosting']) {
    if (typeof geo[key] === 'boolean' && next[key] === undefined) next[key] = geo[key];
  }

  // Device / browser / screen (client-side profile).
  if (Object.keys(profile).length) {
    next.profile_json = next.profile_json ? { ...next.profile_json, ...profile } : { ...profile };
  }

  const map = {
    device_type: profile.device_type ?? event.device,
    os_name: profile.os_name ?? event.os,
    os_version: profile.os_version,
    browser_name: profile.browser_name ?? event.browser,
    browser_version: profile.browser_version,
    browser_engine: profile.browser_engine,
    cpu_arch: profile.cpu_arch,
    cpu_cores: profile.cpu_cores,
    ram_gb: profile.ram_gb,
    battery_level: profile.battery_level,
    battery_charging: profile.battery_charging,
    effective_type: profile.effective_type ?? profile.connection_type,
    downlink_mbps: profile.downlink_mbps,
    rtt_ms: profile.rtt_ms,
    timezone: profile.timezone,
    utc_offset_min: profile.utc_offset_min,
    screen_w: profile.screen_w,
    screen_h: profile.screen_h,
    viewport_w: profile.viewport_w,
    viewport_h: profile.viewport_h,
    dpr: profile.dpr,
    color_scheme: profile.color_scheme,
    reduced_motion: profile.reduced_motion,
    hdr_support: profile.hdr,
    webdriver: profile.webdriver,
    touch_support: profile.touch_support,
    max_touch_points: profile.max_touch_points,
  };
  for (const [key, value] of Object.entries(map)) {
    if (value !== undefined && value !== null) next[key] = value;
  }

  const features = profile.features || {};
  const targetStr = String(props.target || '');
  next.is_engaged_reader = Boolean(
    (next.duration_ms || 0) >= 60_000 || (next.max_scroll_pct || 0) >= 100 || (next.page_views || 0) >= 3,
  );
  next.has_hiring_intent = Boolean(
    next.has_hiring_intent ||
      event.name === 'contact_submit' ||
      event.name === 'contact_link' ||
      (event.name === 'external_link' && targetStr === 'linkedin') ||
      (event.name === 'navigation' && /contact|hire/i.test(targetStr)) ||
      (event.name === 'click' && /contact|email|mail|hire|resume|cv/i.test(targetStr)),
  );
  next.is_high_tech = Boolean(next.is_high_tech || features.webgpu === true || features.webgl2 === true);
  next.bot_risk = Boolean(next.bot_risk || profile.webdriver === true || isBotUserAgent(server.headers?.user_agent));

  return compact(next);
}

export function mergeVisitor(current, record) {
  const event = record?.event;
  if (!event || !event.visitor_id) return current;
  const profile = event.profile || {};
  const server = record.server || {};
  const geo = server.geo || {};
  const at = num(event.at) ?? Date.now();

  const next = current
    ? { ...current }
    : {
        visitor_id: event.visitor_id,
        first_seen_at: iso(at),
        last_seen_at: iso(at),
        visit_count: 0,
      };

  const prevFirstMs = Date.parse(next.first_seen_at);
  const prevLastMs = Date.parse(next.last_seen_at || next.first_seen_at);
  next.first_seen_at = iso(Number.isFinite(prevFirstMs) ? Math.min(prevFirstMs, at) : at);
  next.last_seen_at = iso(Number.isFinite(prevLastMs) ? Math.max(prevLastMs, at) : at);
  if (typeof profile.visit_count === 'number') next.visit_count = Math.max(next.visit_count || 0, profile.visit_count);
  if (typeof profile.returning === 'boolean') next.is_returning = profile.returning;
  next.last_locale = event.locale ?? next.last_locale;
  next.last_device = profile.device_type ?? event.device ?? next.last_device;
  next.last_os = profile.os_name ?? event.os ?? next.last_os;
  next.last_browser = profile.browser_name ?? event.browser ?? next.last_browser;
  next.last_path = event.path ?? next.last_path;
  next.last_country = geo.country ?? next.last_country;
  next.last_country_code = geo.country_code ?? next.last_country_code;
  next.last_city = geo.city ?? next.last_city;
  next.last_isp = geo.isp ?? next.last_isp;
  next.updated_at = new Date().toISOString();
  return compact(next);
}

/* ------------------------------------------------------------------ */
/* Utilities                                                           */
/* ------------------------------------------------------------------ */

function compact(obj) {
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined) continue;
    out[key] = value;
  }
  return out;
}

// Deterministic ids so a re-run/backfill cannot create duplicate HTTP/contact rows.
function digest(value) {
  return createHash('sha256').update(value).digest('hex').slice(0, 40);
}

export function requestId(record) {
  const s = record?.server || {};
  const h = s.headers || {};
  return digest(
    [
      s.received_at,
      s.ip,
      s.method,
      s.path,
      s.status_code ?? record?.status_code,
      h.user_agent,
      s.request_count,
    ].join('|'),
  );
}

export function contactId(record) {
  const contact = record?.contact || {};
  return digest([record?.received_at, contact.email, contact.message].join('|'));
}
