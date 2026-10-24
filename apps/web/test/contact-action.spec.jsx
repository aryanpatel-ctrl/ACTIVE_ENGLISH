import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.5, 10.0.0.1' }),
}));
const { submitContact } = await import('@/app/actions/contact');

/** docs/IMPROVEMENT_PLAN.md 4.18: the form must only say "submitted" when the API took the message. */
const form = (over = {}) => {
  const data = new FormData();
  const base = { name: 'Asha', company: 'Apex', email: 'a@b.com', phone: '+91 98765 43210', inquiryType: 'Classes', message: 'Hello there', ...over };
  for (const [k, v] of Object.entries(base)) data.set(k, v);
  return data;
};
const reply = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });

let fetchMock;
beforeEach(() => { fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); });
afterEach(() => vi.unstubAllGlobals());

describe('submitContact', () => {
  it('asks for the missing fields without calling the API', async () => {
    const out = await submitContact(null, form({ message: '' }));
    expect(out.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends the message to the API and only then says it was submitted', async () => {
    fetchMock.mockResolvedValue(reply(200, { ok: true }));
    const out = await submitContact(null, form());
    expect(out.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/contact$/);
    expect(JSON.parse(init.body)).toMatchObject({ name: 'Asha', company: 'Apex', email: 'a@b.com', inquiryType: 'Classes', message: 'Hello there' });
    expect(init.headers['x-forwarded-for']).toBe('203.0.113.5'); // the visitor, so the API can limit per visitor
  });

  it('passes the hidden trap field along so the API can drop bots', async () => {
    fetchMock.mockResolvedValue(reply(200, { ok: true }));
    await submitContact(null, form({ website: 'http://spam.example' }));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).website).toBe('http://spam.example');
  });

  it.each([
    [429, /too many/i],
    [400, /check your details/i],
    [500, /could not send/i],
  ])('does not claim success when the API answers %s', async (status, text) => {
    fetchMock.mockResolvedValue(reply(status, { message: 'x' }));
    const out = await submitContact(null, form());
    expect(out.ok).toBe(false);
    expect(out.message).toMatch(text);
  });

  it('does not claim success when the API cannot be reached', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
    const out = await submitContact(null, form());
    expect(out.ok).toBe(false);
    expect(out.message).toMatch(/could not send/i);
  });
});
