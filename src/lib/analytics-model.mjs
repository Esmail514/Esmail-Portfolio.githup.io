export const QUEUE_KEY = 'esmail-analytics-queue-v1';
export const OPT_OUT_KEY = 'esmail-analytics-opt-out';
export const MAX_EVENTS = 150;
export const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const EVENT_NAMES = new Set(['page_view', 'section_view', 'scroll_depth', 'engagement', 'navigation', 'project_open', 'project_link', 'certificate_open', 'certificate_verify', 'certificate_filter', 'certificates_expand', 'external_link', 'contact_link', 'contact_submit', 'contact_result', 'theme_toggle', 'language_switch', 'web_vital']);

export function safeSlug(value) {
  return typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{0,59}$/.test(value) ? value : undefined;
}

export function campaign(search) {
  const params = new URLSearchParams(search);
  return Object.fromEntries(['utm_source', 'utm_medium', 'utm_campaign'].flatMap(key => {
    const value = safeSlug(params.get(key));
    return value ? [[key, value]] : [];
  }));
}

export function referrerHost(value) {
  try { return new URL(value).hostname; } catch { return ''; }
}

export function analyticsEndpoint(value, origin) {
  if (!value) return null;
  try {
    const url = new URL(value, origin);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.username || url.password || url.search || url.hash || !(url.protocol === 'https:' || (local && url.protocol === 'http:'))) return null;
    return url.href;
  } catch { return null; }
}

export function cleanProperties(input = {}) {
  const result = {};
  const target = safeSlug(input.target);
  if (target) result.target = target;
  for (const key of ['percent', 'duration_ms', 'value']) {
    if (typeof input[key] === 'number' && Number.isFinite(input[key]) && input[key] >= 0) result[key] = Math.round(input[key] * 1000) / 1000;
  }
  return result;
}

export function pruneQueue(events, now = Date.now()) {
  if (!Array.isArray(events)) return [];
  return events.filter(event => event && typeof event.id === 'string' && EVENT_NAMES.has(event.name) && Number.isFinite(event.at) && event.at <= now && event.at > now - RETENTION_MS).slice(-MAX_EVENTS);
}
