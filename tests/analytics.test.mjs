import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyticsEndpoint,
  campaign,
  cleanProfile,
  cleanProperties,
  MAX_EVENTS,
  pruneQueue,
  referrerHost,
  resolveAnalyticsEndpoint,
  RETENTION_MS,
  safeMultilineText,
} from '../src/lib/analytics-model.mjs';

test('accepts only defined event properties and drops message contents and identifiers', () => {
  assert.deepEqual(
    cleanProperties({
      target: 'fastaqim',
      section: 'projects',
      duration_ms: 1234.5678,
      x_pct: 42.1234,
      y_pct: 88.9,
      email: 'visitor@example.com',
      message: 'Private message',
      url: 'https://example.com?secret=123',
      value: Infinity,
    }),
    { target: 'fastaqim', section: 'projects', duration_ms: 1234.568, x_pct: 42.123, y_pct: 88.9 }
  );
  assert.deepEqual(cleanProperties({ target: 'visitor@example.com', percent: -1 }), {});
});

test('sanitizes lightweight browser/device/screen profile fields and drops unknown fields', () => {
  const profile = cleanProfile({
    effective_type: '4g',
    downlink_mbps: 10.456,
    rtt_ms: 50,
    device_type: 'desktop',
    os_name: 'Linux',
    cpu_cores: 8,
    ram_gb: 16,
    battery_level: 85,
    battery_charging: true,
    languages: ['ar', 'en-US'],
    timezone: 'Asia/Riyadh',
    utc_offset_min: 180,
    screen_w: 1920,
    screen_h: 1080,
    dpr: 1.5,
    color_scheme: 'dark',
    hdr: true,
    features: { wasm: true, webgl: true, webgpu: false, ignored: true },
    storage: { local_storage: true, session_storage: true, cookies: true },
    secret_field: 'must-not-appear',
  });

  assert.equal(profile.effective_type, '4g');
  assert.equal(profile.downlink_mbps, 10.46);
  assert.equal(profile.cpu_cores, 8);
  assert.equal(profile.battery_level, 85);
  assert.deepEqual(profile.languages, ['ar', 'en-US']);
  assert.deepEqual(profile.features, { wasm: true, webgl: true, webgpu: false });
  assert.equal('secret_field' in profile, false);
});

test('never retains a full referral URL or arbitrary query parameters', () => {
  assert.equal(referrerHost('https://search.example.com/private-path?q=secret#token'), 'search.example.com');
  assert.equal(referrerHost('not a URL'), '');
  assert.deepEqual(
    campaign('?utm_source=github&utm_medium=profile&utm_campaign=visitor%40example.com&email=secret'),
    { utm_source: 'github', utm_medium: 'profile' }
  );
});

test('validates analytics endpoints and defaults to same-origin /api/analytics for self-hosting', () => {
  assert.equal(analyticsEndpoint('', 'https://example.com'), null);
  assert.equal(analyticsEndpoint('off', 'https://example.com'), null);
  assert.equal(analyticsEndpoint('https://user:secret@example.com/ingest', 'https://example.com'), null);
  assert.equal(analyticsEndpoint('https://example.com/ingest?api_key=secret', 'https://example.com'), null);
  assert.equal(analyticsEndpoint('http://remote.example.com/ingest', 'https://example.com'), null);
  assert.equal(analyticsEndpoint('/ingest', 'https://example.com'), 'https://example.com/ingest');
  assert.equal(analyticsEndpoint('http://localhost:9999/ingest', 'http://localhost:3000'), 'http://localhost:9999/ingest');

  assert.equal(resolveAnalyticsEndpoint(undefined, 'https://esmail.dev'), 'https://esmail.dev/api/analytics');
  assert.equal(resolveAnalyticsEndpoint(undefined, 'https://esmail.dev', '/portfolio'), 'https://esmail.dev/portfolio/api/analytics');
  assert.equal(resolveAnalyticsEndpoint('off', 'https://esmail.dev'), null);
});

test('bounded queue expires old entries and rejects invalid event names', () => {
  const now = Date.now();
  const make = (id, at = now, name = 'page_view') => ({ id: String(id), at, name });
  assert.deepEqual(
    pruneQueue([make('old', now - RETENTION_MS - 1), make('future', now + 1), make('unknown', now, 'capture_password'), make('valid', now, 'device_profile')], now),
    [make('valid', now, 'device_profile')]
  );
  assert.equal(pruneQueue(Array.from({ length: 500 }, (_, i) => make(i)), now).length, MAX_EVENTS);
  assert.deepEqual(pruneQueue({}), []);
});

test('safeMultilineText preserves newlines and tabs while stripping unsafe control characters', () => {
  assert.equal(
    safeMultilineText('Hello Esmail,\r\n\tI want to hire you.\rThanks!\u0000\u0007', 200),
    'Hello Esmail,\n\tI want to hire you.\nThanks!'
  );
});
