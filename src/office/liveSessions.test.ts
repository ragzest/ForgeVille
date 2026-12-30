import { describe, expect, it } from 'vitest';
import { BRIDGE_STORAGE_KEY, createLiveSessionsStore } from './liveSessions.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v; } };
}

const feed = { version: 1, generatedAt: '2026-12-30T05:00:00.000Z', sessions: [] };

describe('live sessions store', () => {
  it('pairs, saves only the pairing, and reads the feed with the code', async () => {
    const storage = memoryStorage();
    const calls: { url: string; auth: string | undefined }[] = [];
    const store = createLiveSessionsStore({
      storage,
      fetch: (url, init) => {
        calls.push({ url, auth: init.headers.Authorization });
        return Promise.resolve(new Response(JSON.stringify(feed), { status: 200 }));
      },
    });
    expect(store.getState().status).toBe('off');
    store.getState().pair(' abc123 ');
    await store.getState().refresh();
    expect(calls[0]).toEqual({ url: 'http://127.0.0.1:4317/v1/sessions', auth: 'Bearer abc123' });
    expect(store.getState()).toMatchObject({ status: 'ok', feed });
    expect(JSON.parse(storage.data[BRIDGE_STORAGE_KEY] ?? '')).toEqual({ code: 'abc123', port: 4317 });
  });

  it('remembers the pairing and reports a stopped helper or a wrong code', async () => {
    const storage = memoryStorage({ [BRIDGE_STORAGE_KEY]: JSON.stringify({ code: 'abc', port: 5000 }) });
    let answer: () => Promise<Response> = () => Promise.reject(new TypeError('Failed to fetch'));
    const store = createLiveSessionsStore({ storage, fetch: () => answer() });
    expect(store.getState()).toMatchObject({ status: 'connecting', pairing: { code: 'abc', port: 5000 } });
    await store.getState().refresh();
    expect(store.getState().status).toBe('offline');
    answer = () => Promise.resolve(new Response('{"error":"bad-code"}', { status: 401 }));
    await store.getState().refresh();
    expect(store.getState()).toMatchObject({ status: 'unauthorized', feed: null });
    store.getState().unpair();
    expect(store.getState()).toMatchObject({ status: 'off', pairing: null });
    expect(storage.data[BRIDGE_STORAGE_KEY]).toBe('');
  });
});
