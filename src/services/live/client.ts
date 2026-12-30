import { parseFeed } from '../../live/feed.ts';
import type { LiveFeed } from '../../live/store.ts';

/**
 * Reads the local sessions helper (`npm run bridge`, LS-02) on this computer.
 * GET only, only to 127.0.0.1, with the pairing code the helper printed.
 * Nothing is ever sent to the helper but that code.
 */

export const BRIDGE_HOST = 'http://127.0.0.1';
export const DEFAULT_BRIDGE_PORT = 4317;

export type LiveFetch = (input: string, init: { headers: Record<string, string>; signal?: AbortSignal | undefined }) => Promise<Response>;

export type LiveFeedResult =
  | { readonly ok: true; readonly feed: LiveFeed }
  | { readonly ok: false; readonly kind: 'offline' | 'unauthorized' | 'refused' | 'bad-response' };

export function bridgeUrl(port: number): string {
  return `${BRIDGE_HOST}:${String(port)}/v1/sessions`;
}

export async function fetchLiveFeed(port: number, code: string, options: { fetch?: LiveFetch | undefined; signal?: AbortSignal | undefined } = {}): Promise<LiveFeedResult> {
  const get = options.fetch ?? ((input, init) => fetch(input, { headers: init.headers, signal: init.signal ?? null }));
  let res: Response;
  try {
    res = await get(bridgeUrl(port), { headers: { Authorization: `Bearer ${code}` }, signal: options.signal });
  } catch {
    return { ok: false, kind: 'offline' };
  }
  if (res.status === 401) return { ok: false, kind: 'unauthorized' };
  if (!res.ok) return { ok: false, kind: 'refused' };
  try {
    const feed = parseFeed(await res.json());
    return feed ? { ok: true, feed } : { ok: false, kind: 'bad-response' };
  } catch {
    return { ok: false, kind: 'bad-response' };
  }
}
