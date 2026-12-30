import { dayKey, sanitizeLimits } from './limits.ts';
import { advance, newTask } from './machine.ts';
import type { Runner } from './runner.ts';
import type { RunnerState } from './state.ts';
import type { AgentRole, AgentTool, HiredAgent } from './types.ts';

/**
 * The agent runner's local API on 127.0.0.1, served by `npm run agents` and
 * called only by ForgeVille's agents client. Pure: the helper passes in the
 * request's parts and writes out what this returns.
 */
export const AGENTS_API_VERSION = 1;
export const AGENTS_PORT = 4318;
export const MAX_BODY_BYTES = 64 * 1024;

export interface ApiRequest {
  readonly method: string;
  readonly host: string | undefined;
  readonly origin: string | undefined;
  readonly authorization: string | undefined;
  readonly contentType: string | undefined;
}

export type ApiVerdict = 'ok' | 'preflight' | 'bad-host' | 'bad-origin' | 'bad-method' | 'bad-code' | 'bad-type';

/**
 * Who may talk to the runner: the right host (stops DNS rebinding), a known
 * page origin, the pairing code, and JSON bodies only (so a plain form on
 * another site can never post here).
 */
export function checkApiRequest(req: ApiRequest, port: number, origins: readonly string[], code: string): ApiVerdict {
  const hosts = [`127.0.0.1:${String(port)}`, `localhost:${String(port)}`];
  if (!req.host || !hosts.includes(req.host.toLowerCase())) return 'bad-host';
  if (req.origin !== undefined && !origins.includes(req.origin)) return 'bad-origin';
  if (req.method === 'OPTIONS') return 'preflight';
  if (req.method !== 'GET' && req.method !== 'POST') return 'bad-method';
  if (req.authorization !== `Bearer ${code}`) return 'bad-code';
  if (req.method === 'POST' && !(req.contentType ?? '').toLowerCase().startsWith('application/json')) return 'bad-type';
  return 'ok';
}

export interface ApiResponse {
  readonly status: number;
  readonly body: unknown;
}

export interface AgentsSnapshot {
  readonly version: typeof AGENTS_API_VERSION;
  readonly generatedAt: string;
  readonly agents: RunnerState['agents'];
  readonly tasks: RunnerState['tasks'];
  readonly projects: RunnerState['projects'];
  readonly limits: RunnerState['limits'];
  readonly stopAll: boolean;
  readonly usage: { readonly running: number; readonly startedToday: number; readonly costUsdToday: number };
}

export function snapshot(runner: Runner, now: number): AgentsSnapshot {
  const s = runner.state();
  const key = dayKey(now);
  return {
    version: AGENTS_API_VERSION,
    generatedAt: new Date(now).toISOString(),
    agents: s.agents,
    tasks: s.tasks,
    projects: s.projects,
    limits: s.limits,
    stopAll: s.stopAll,
    usage: { running: runner.running().length, startedToday: s.day.key === key ? s.day.started : 0, costUsdToday: s.costUsd.key === key ? s.costUsd.total : 0 },
  };
}

const REPO = /^[A-Za-z0-9][\w-]*\/(?!\.\.?$)[\w.-]+$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const isRole = (v: unknown): v is AgentRole => v === 'developer' || v === 'reviewer';
const isTool = (v: unknown): v is AgentTool => v === 'claude' || v === 'codex';
const bad = (error: string): ApiResponse => ({ status: 400, body: { error } });

export interface ApiContext {
  readonly runner: Runner;
  readonly now: () => number;
  /** A new short unique id with the given prefix. */
  readonly newId: (prefix: string) => string;
}

export function handleApi(ctx: ApiContext, method: string, path: string, body: unknown): ApiResponse {
  const { runner } = ctx;
  if (method === 'GET' && path === '/v1/agents') return { status: 200, body: snapshot(runner, ctx.now()) };
  if (method !== 'POST') return { status: 404, body: { error: 'not-found' } };
  if (!isObj(body)) return bad('Send a JSON object');
  const at = new Date(ctx.now()).toISOString();
  const s = runner.state();

  switch (path) {
    case '/v1/projects': {
      const repo = text(body.repo, 200)?.toLowerCase();
      if (!repo || !REPO.test(repo)) return bad('repo must be owner/name');
      const testCommand = Array.isArray(body.testCommand) && body.testCommand.length && body.testCommand.every((p) => typeof p === 'string' && p.length < 200) ? (body.testCommand as string[]).slice(0, 12) : null;
      const project = { repo, allowed: body.allowed === true, testCommand };
      runner.update((st) => ({ ...st, projects: [...st.projects.filter((p) => p.repo !== repo), project] }));
      return { status: 200, body: project };
    }
    case '/v1/hire': {
      const name = text(body.name, 40);
      const repo = text(body.repo, 200)?.toLowerCase();
      const { role, tool } = body;
      if (!name) return bad('name is required');
      if (!repo || !REPO.test(repo)) return bad('repo must be owner/name');
      if (!isRole(role)) return bad('role must be developer or reviewer');
      if (!isTool(tool)) return bad('tool must be claude or codex');
      const model = text(body.model, 80);
      if (model && !/^[\w.:-]+$/.test(model)) return bad('model has odd characters');
      const agent: HiredAgent = { id: ctx.newId('agent'), name, role, tool, model, repo, hiredAt: at, hiredBy: body.hiredBy === 'ceo' ? 'ceo' : 'owner' };
      runner.update((st) => ({ ...st, agents: [...st.agents, agent] }));
      return { status: 201, body: agent };
    }
    case '/v1/fire': {
      const id = text(body.agent, 80);
      if (!id || !s.agents.some((a) => a.id === id)) return { status: 404, body: { error: 'No such agent' } };
      for (const t of s.tasks) if (t.assignee === id && runner.running().includes(t.id)) runner.stop(t.id, 'The agent was let go');
      runner.update((st) => ({ ...st, agents: st.agents.filter((a) => a.id !== id) }));
      return { status: 200, body: { ok: true } };
    }
    case '/v1/tasks': {
      const repo = text(body.repo, 200)?.toLowerCase();
      const title = text(body.title, 200);
      if (!repo || !REPO.test(repo)) return bad('repo must be owner/name');
      if (!title) return bad('title is required');
      if (!s.projects.some((p) => p.repo === repo && p.allowed)) return { status: 403, body: { error: 'Agents may not work on this project yet' } };
      const issue = typeof body.issue === 'number' && Number.isInteger(body.issue) && body.issue > 0 ? body.issue : null;
      const task = newTask({ id: ctx.newId('task'), repo, title, body: typeof body.body === 'string' ? body.body : '', issue, now: at });
      runner.update((st) => ({ ...st, tasks: [...st.tasks, task] }));
      runner.tick();
      return { status: 201, body: runner.state().tasks.find((t) => t.id === task.id) ?? task };
    }
    case '/v1/limits': {
      runner.update((st) => ({ ...st, limits: sanitizeLimits({ ...st.limits, ...body }) }));
      return { status: 200, body: runner.state().limits };
    }
    case '/v1/stop': {
      const id = text(body.task, 80);
      if (!id) return bad('task is required');
      return runner.stop(id) ? { status: 200, body: { ok: true } } : { status: 409, body: { error: 'That task is not running' } };
    }
    case '/v1/stop-all': {
      runner.setStopAll(body.on !== false);
      return { status: 200, body: { stopAll: runner.state().stopAll } };
    }
    case '/v1/requeue': {
      const id = text(body.task, 80);
      const task = s.tasks.find((t) => t.id === id);
      const r = task ? advance(task, { type: 'requeue' }, s.limits, at) : null;
      if (!r?.ok) return { status: 409, body: { error: 'Only stopped or handed-back tasks go back in the queue' } };
      runner.update((st) => ({ ...st, tasks: st.tasks.map((t) => (t.id === r.task.id ? r.task : t)) }));
      runner.tick();
      return { status: 200, body: { ok: true } };
    }
    default:
      return { status: 404, body: { error: 'not-found' } };
  }
}
