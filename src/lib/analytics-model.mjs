export const QUEUE_KEY = 'esmail-analytics-queue-v1';
export const OPT_OUT_KEY = 'esmail-analytics-opt-out';
export const VISITOR_KEY = 'esmail-analytics-visitor-v1';
export const VISITOR_COOKIE = 'esmail_vid';
export const MAX_EVENTS = 150;
export const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export const EVENT_NAMES = new Set([
  'page_view',
  'device_profile',
  'section_view',
  'scroll_depth',
  'engagement',
  'tab_hidden',
  'tab_visible',
  'page_exit',
  'idle',
  'viewport_resize',
  'click',
  'text_select',
  'copy',
  'paste',
  'navigation',
  'project_open',
  'project_link',
  'certificate_open',
  'certificate_verify',
  'certificate_filter',
  'certificates_expand',
  'external_link',
  'contact_link',
  'contact_submit',
  'contact_result',
  'theme_toggle',
  'language_switch',
  'web_vital',
]);

export function safeSlug(value) {
  return typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,59}$/.test(value) ? value : undefined;
}

export function safeShortText(value, maxLen = 64) {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return cleaned ? cleaned.slice(0, maxLen) : undefined;
}

export function safeMultilineText(value, maxLen = 5000) {
  if (typeof value !== 'string') return undefined;
  const cleaned = value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .trim();
  return cleaned ? cleaned.slice(0, maxLen) : undefined;
}

function roundNum(value, decimals = 3) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function campaign(search) {
  const params = new URLSearchParams(search);
  return Object.fromEntries(
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].flatMap(key => {
      const value = safeSlug(params.get(key));
      return value ? [[key, value]] : [];
    })
  );
}

export function referrerHost(value, currentHost = '') {
  try {
    const host = new URL(value).hostname.toLowerCase();
    if (!host) return '';
    if (currentHost) {
      const stripWww = h => h.toLowerCase().replace(/^www\./, '');
      if (stripWww(host) === stripWww(currentHost)) return '';
    }
    return host;
  } catch {
    return '';
  }
}

export function analyticsEndpoint(value, origin) {
  if (!value || value === 'off' || value === 'none') return null;
  try {
    const url = new URL(value, origin);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const sameOrigin = Boolean(origin && url.origin === origin);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !(url.protocol === 'https:' || ((local || sameOrigin) && url.protocol === 'http:'))
    ) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

export function resolveAnalyticsEndpoint(configuredValue, origin, basePath = '') {
  if (configuredValue === 'off' || configuredValue === 'none') return null;
  if (configuredValue) return analyticsEndpoint(configuredValue, origin);
  const normalizedBase = typeof basePath === 'string' ? basePath.replace(/\/+$/, '') : '';
  return analyticsEndpoint(`${normalizedBase}/api/analytics`, origin);
}

export function cleanProperties(input = {}) {
  const result = {};
  for (const key of ['target', 'section', 'tag', 'orientation', 'mode']) {
    const slug = safeSlug(input[key]);
    if (slug) result[key] = slug;
  }
  for (const key of ['percent', 'duration_ms', 'value', 'x_pct', 'y_pct', 'width', 'height', 'length', 'count']) {
    if (typeof input[key] === 'number' && Number.isFinite(input[key]) && input[key] >= 0) {
      result[key] = roundNum(input[key]);
    }
  }
  return result;
}

export function cleanProfile(input = {}) {
  if (!input || typeof input !== 'object') return {};
  const out = {};

  const strFields = [
    ['effective_type', 16],
    ['connection_type', 24],
    ['device_type', 16],
    ['os_name', 32],
    ['os_version', 32],
    ['device_vendor', 48],
    ['device_model', 64],
    ['cpu_arch', 24],
    ['cpu_bitness', 16],
    ['browser_name', 32],
    ['browser_version', 32],
    ['browser_engine', 24],
    ['timezone', 64],
    ['orientation', 24],
    ['color_scheme', 16],
    ['contrast_pref', 24],
    ['color_gamut', 16],
    ['do_not_track', 16],
  ];
  for (const [key, maxLen] of strFields) {
    const val = safeShortText(input[key], maxLen);
    if (val !== undefined) out[key] = val;
  }

  const numFields = [
    'downlink_mbps',
    'rtt_ms',
    'cpu_cores',
    'ram_gb',
    'max_touch_points',
    'battery_level',
    'utc_offset_min',
    'screen_w',
    'screen_h',
    'avail_w',
    'avail_h',
    'viewport_w',
    'viewport_h',
    'dpr',
    'color_depth',
    'pixel_depth',
    'zoom_approx',
    'visit_count',
  ];
  for (const key of numFields) {
    const num = roundNum(input[key], 2);
    if (num !== undefined) out[key] = num;
  }

  const boolFields = [
    'save_data',
    'touch_support',
    'battery_charging',
    'js_enabled',
    'cookies_enabled',
    'global_privacy_control',
    'webdriver',
    'reduced_motion',
    'hdr',
    'returning',
  ];
  for (const key of boolFields) {
    if (typeof input[key] === 'boolean') out[key] = input[key];
  }

  if (Array.isArray(input.languages)) {
    const langs = input.languages
      .map(item => safeShortText(item, 16))
      .filter(Boolean)
      .slice(0, 8);
    if (langs.length) out.languages = langs;
  }

  if (input.features && typeof input.features === 'object') {
    const features = {};
    for (const key of ['wasm', 'webrtc', 'webgl', 'webgl2', 'webgpu', 'service_worker']) {
      if (typeof input.features[key] === 'boolean') features[key] = input.features[key];
    }
    if (Object.keys(features).length) out.features = features;
  }

  if (input.storage && typeof input.storage === 'object') {
    const storage = {};
    for (const key of ['local_storage', 'session_storage', 'cookies']) {
      if (typeof input.storage[key] === 'boolean') storage[key] = input.storage[key];
    }
    if (Object.keys(storage).length) out.storage = storage;
  }

  return out;
}

export function pruneQueue(events, now = Date.now()) {
  if (!Array.isArray(events)) return [];
  return events
    .filter(
      event =>
        event &&
        typeof event.id === 'string' &&
        EVENT_NAMES.has(event.name) &&
        Number.isFinite(event.at) &&
        event.at <= now &&
        event.at > now - RETENTION_MS
    )
    .slice(-MAX_EVENTS);
}
