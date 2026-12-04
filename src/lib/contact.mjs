/**
 * Sends a contact message to FormSubmit AJAX endpoint.
 * @param {{ name: string; email: string; message: string; _honey?: string }} data
 * @param {{ signal?: AbortSignal; fetchImpl?: typeof fetch; recipient?: string; pageUrl?: string }} [options]
 */
export async function sendContactMessage(data, { signal, fetchImpl = fetch, recipient = 'asasesmail514@gmail.com', pageUrl } = {}) {
  const response = await fetchImpl(`https://formsubmit.co/ajax/${encodeURIComponent(recipient).replace('%40', '@')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ ...data, _replyto: data.email, _captcha: 'false', _subject: 'Portfolio contact · Esmail Ali', _template: 'table', ...(pageUrl && { _url: pageUrl }) }),
    signal,
  });

  const result = await response.json().catch(() => null);
  if (/activat|confirm your (?:form|email)/i.test(result?.message ?? '')) {
    const error = new Error('The recipient needs to activate this form. Please contact me by email.');
    Object.assign(error, { code: 'ACTIVATION_REQUIRED' });
    throw error;
  }
  if (!response.ok || (result?.success !== true && result?.success !== 'true')) {
    throw new Error('Your message could not be sent. Please try again or contact me by email.');
  }
  return result;
}
