import assert from 'node:assert/strict';
import test from 'node:test';
import { analyticsEndpoint, campaign, cleanProperties, MAX_EVENTS, pruneQueue, referrerHost, RETENTION_MS } from '../src/lib/analytics-model.mjs';

test('accepts only the defined event properties and drops message contents and identifiers', () => {
  assert.deepEqual(cleanProperties({ target: 'fastaqim', duration_ms: 1234.5678, email: 'visitor@example.com', message: 'Private message', url: 'https://example.com?secret=123', value: Infinity }), { target: 'fastaqim', duration_ms: 1234.568 });
  assert.deepEqual(cleanProperties({ target: 'visitor@example.com', percent: -1 }), {});
});

test('never retains a full referral URL or arbitrary query parameters', () => {
  assert.equal(referrerHost('https://search.example.com/private-path?q=secret#token'), 'search.example.com');
  assert.equal(referrerHost('not a URL'), '');
  assert.deepEqual(campaign('?utm_source=github&utm_medium=profile&utm_campaign=visitor%40example.com&email=secret'), { utm_source: 'github', utm_medium: 'profile' });
});

test('transport stays disconnected without an endpoint and rejects credential-bearing URLs', () => {
  assert.equal(analyticsEndpoint('', 'https://example.com'), null);
  assert.equal(analyticsEndpoint('https://user:secret@example.com/ingest', 'https://example.com'), null);
  assert.equal(analyticsEndpoint('https://example.com/ingest?api_key=secret', 'https://example.com'), null);
  assert.equal(analyticsEndpoint('http://remote.example.com/ingest', 'https://example.com'), null);
  assert.equal(analyticsEndpoint('/ingest', 'https://example.com'), 'https://example.com/ingest');
  assert.equal(analyticsEndpoint('http://localhost:9999/ingest', 'https://example.com'), 'http://localhost:9999/ingest');
});

test('bounded queue expires old entries and rejects invalid event names', () => {
  const now = Date.now();
  const make = (id, at = now, name = 'page_view') => ({ id: String(id), at, name });
  assert.deepEqual(pruneQueue([make('old', now - RETENTION_MS - 1), make('future', now + 1), make('unknown', now, 'capture_password'), make('valid')], now), [make('valid')]);
  assert.equal(pruneQueue(Array.from({ length: 500 }, (_, i) => make(i)), now).length, MAX_EVENTS);
  assert.deepEqual(pruneQueue({}), []);
});
