import assert from 'node:assert/strict';
import test from 'node:test';
import { sendContactMessage } from '../src/lib/contact.mjs';

const data = { name: 'Test visitor', email: 'visitor@example.com', message: 'A local test message.' };

test('sends JSON to the AJAX endpoint and passes the cancellation signal', async () => {
  const controller = new AbortController();
  const result = await sendContactMessage(data, {
    signal: controller.signal,
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://formsubmit.co/ajax/asasesmail514@gmail.com');
      assert.equal(options.method, 'POST');
      assert.equal(options.signal, controller.signal);
      assert.equal(options.headers['Content-Type'], 'application/json');
      assert.equal(JSON.parse(options.body).email, data.email);
      assert.equal(JSON.parse(options.body)._replyto, data.email);
      return { ok: true, json: async () => ({ success: 'true' }) };
    },
  });
  assert.equal(result.success, 'true');
});

test('uses the configured recipient and includes the source page', async () => {
  await sendContactMessage(data, { recipient: 'owner@example.com', pageUrl: 'https://example.com/ar/', fetchImpl: async (url, options) => {
    assert.equal(url, 'https://formsubmit.co/ajax/owner@example.com');
    assert.equal(JSON.parse(options.body)._url, 'https://example.com/ar/');
    return { ok: true, json: async () => ({ success: true }) };
  } });
});

test('does not report delivery when the provider requires activation', async () => {
  await assert.rejects(sendContactMessage(data, { fetchImpl: async () => ({ ok: true, json: async () => ({ success: true, message: 'Please activate your form.' }) }) }), { code: 'ACTIVATION_REQUIRED' });
});

test('accepts a boolean success response', async () => {
  await sendContactMessage(data, { fetchImpl: async () => ({ ok: true, json: async () => ({ success: true }) }) });
});

for (const [name, response] of [
  ['an HTTP error', { ok: false, json: async () => ({ success: true }) }],
  ['a provider rejection with HTTP 200', { ok: true, json: async () => ({ success: 'false' }) }],
  ['an HTML or malformed response', { ok: true, json: async () => { throw new SyntaxError('Invalid JSON'); } }],
  ['a response without confirmation', { ok: true, json: async () => ({}) }],
]) {
  test(`preserves failure for ${name}`, async () => {
    await assert.rejects(sendContactMessage(data, { fetchImpl: async () => response }), /could not be sent/);
  });
}

test('propagates network errors and cancellation', async () => {
  const error = new DOMException('Request aborted', 'AbortError');
  await assert.rejects(sendContactMessage(data, { fetchImpl: async () => { throw error; } }), { name: 'AbortError' });
});
