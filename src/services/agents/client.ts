import type { AgentsSnapshot } from '../../agents/api.ts';
import { parseAgentsSnapshot } from '../../agents/feed.ts';

/**
 * Talks to the agent runner (`npm run agents`, RA-02) on this computer: only
 * 127.0.0.1, only the paths below, with the pairing code it printed. The
 * runner, not this page, starts agents and writes to GitHub.
 */

export const AGENTS_HOST = 'http://127.0.0.1';
export const DEFAULT_AGENTS_PORT = 4318;

/** The only commands the office sends. */
export const AGENT_COMMANDS = ['/v1/projects', '/v1/hire', '/v1/fire', '/v1/tasks', '/v1/limits', '/v1/stop', '/v1/stop-all', '/v1/requeue'] as const;
export type AgentCommand = (typeof AGENT_COMMANDS)[number];

export type AgentsFetch = (input: string, init: { method: 'GET' | 'POST'; headers: Record<string, string>; body?: string; signal?: AbortSignal | undefined }) => Promise<Response>;

export type AgentsResult = { readonly ok: true; readonly snapshot: AgentsSnapshot } | { readonly ok: false; readonly kind: 'offline' | 'unauthorized' | 'refused' | 'bad-response' };

export type CommandResult = { readonly ok: true; readonly body: unknown } | { readonly ok: false; readonly error: string };

const send: AgentsFetch = (input, init) => fetch(input, { method: init.method, headers: init.headers, body: init.body ?? null, signal: init.signal ?? null });

export async function fetchAgents(port: number, code: string, options: { fetch?: AgentsFetch | undefined; signal?: AbortSignal | undefined } = {}): Promise<AgentsResult> {
  let res: Response;
  try {
    res = await (options.fetch ?? send)(`${AGENTS_HOST}:${String(port)}/v1/agents`, { method: 'GET', headers: { Authorization: `Bearer ${code}` }, signal: options.signal });
  } catch {
    return { ok: false, kind: 'offline' };
  }
  if (res.status === 401) return { ok: false, kind: 'unauthorized' };
  if (!res.ok) return { ok: false, kind: 'refused' };
  try {
    const snapshot = parseAgentsSnapshot(await res.json());
    return snapshot ? { ok: true, snapshot } : { ok: false, kind: 'bad-response' };
  } catch {
    return { ok: false, kind: 'bad-response' };
  }
}

export async function sendAgentCommand(port: number, code: string, command: AgentCommand, body: Record<string, unknown>, options: { fetch?: AgentsFetch | undefined } = {}): Promise<CommandResult> {
  if (!AGENT_COMMANDS.includes(command)) return { ok: false, error: 'Unknown command' };
  let res: Response;
  try {
    res = await (options.fetch ?? send)(`${AGENTS_HOST}:${String(port)}${command}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${code}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: 'The agent runner is not running' };
  }
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // no body
  }
  if (res.ok) return { ok: true, body: json };
  const error = typeof json === 'object' && json !== null && typeof (json as { error?: unknown }).error === 'string' ? (json as { error: string }).error : `Refused (${String(res.status)})`;
  return { ok: false, error: res.status === 401 ? 'Pairing code not accepted' : error };
}
