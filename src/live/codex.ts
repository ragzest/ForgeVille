import { shortenPaths } from './redact.ts';
import { exitCode, obj, parseJson, patchFiles, repoFromRemote, step, str } from './steps.ts';
import type { LiveSessionMeta, LiveStep, ReaderOptions, SessionLineReader } from './types.ts';

/**
 * Codex CLI session files: `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl`.
 * Each line is `{ timestamp, type, payload }`: `session_meta` first, then
 * `turn_context`, `response_item` (messages, tool calls and their output) and
 * `event_msg`. Only `response_item` is read for steps, so nothing is doubled.
 */

const SHELL_TOOLS = new Set(['shell', 'container.exec', 'exec_command', 'local_shell', 'shell_command']);

type ToolKind = 'command' | 'edit' | 'other';

function parseArgs(v: unknown): Record<string, unknown> {
  if (typeof v === 'string') {
    try {
      return obj(JSON.parse(v)) ?? {};
    } catch {
      return {};
    }
  }
  return obj(v) ?? {};
}

/** The command a shell call ran, as one string: `["bash","-lc","npm test"]` → `npm test`. */
function commandText(args: Record<string, unknown>): string {
  const cmd = args.command ?? args.cmd;
  if (typeof cmd === 'string') return cmd;
  if (Array.isArray(cmd)) {
    const parts = cmd.filter((p): p is string => typeof p === 'string');
    if (parts.length >= 3 && /(^|\/)(ba|z)?sh$/.test(parts[0] ?? '') && /^-\w*c$/.test(parts[1] ?? '')) return parts.slice(2).join(' ');
    return parts.join(' ');
  }
  return 'command';
}

function messageText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map(obj)
    .filter((c) => c && (c.type === 'input_text' || c.type === 'output_text' || c.type === 'text'))
    .map((c) => str(c?.text) ?? '')
    .join('\n');
}

export function createCodexReader(options: ReaderOptions): SessionLineReader {
  let meta: LiveSessionMeta = { id: options.fallbackId, cli: 'codex', cwd: '', branch: null, model: null, repo: null, cliVersion: null };
  let rawCwd: string | null = null;
  const openTools = new Map<string, ToolKind>();
  const ctx = () => ({ home: options.home, cwd: rawCwd });

  function setCwd(cwd: string | null) {
    if (!cwd) return;
    rawCwd = cwd;
    meta = { ...meta, cwd: shortenPaths(cwd, options.home, null) };
  }

  function edits(at: string, patch: string): LiveStep[] {
    const files = patchFiles(patch);
    if (files.length === 0) return step(ctx(), at, 'edit', 'files');
    return files.flatMap((f) => step(ctx(), at, 'edit', f.path));
  }

  function call(at: string, p: Record<string, unknown>): LiveStep[] {
    const name = str(p.name) ?? '';
    const id = str(p.call_id) ?? str(p.id);
    let kind: ToolKind = 'other';
    let out: LiveStep[];
    if (p.type === 'local_shell_call') {
      kind = 'command';
      out = step(ctx(), at, 'command', commandText(obj(p.action) ?? {}));
    } else if (name === 'apply_patch' || p.type === 'custom_tool_call') {
      const input = str(p.input) ?? str(parseArgs(p.arguments).input) ?? '';
      if (name === 'apply_patch') {
        kind = 'edit';
        out = edits(at, input);
      } else out = step(ctx(), at, 'tool', name || 'tool');
    } else if (SHELL_TOOLS.has(name)) {
      const command = commandText(parseArgs(p.arguments));
      if (/^\s*apply_patch\b/.test(command)) {
        kind = 'edit';
        out = edits(at, command);
      } else {
        kind = 'command';
        out = step(ctx(), at, 'command', command);
      }
    } else if (name === 'update_plan') {
      const plan = parseArgs(p.arguments).plan;
      const items = Array.isArray(plan) ? plan.map(obj) : [];
      const done = items.filter((i) => i?.status === 'completed').length;
      out = step(ctx(), at, 'plan', `Updated plan (${String(done)}/${String(items.length)} done)`);
    } else if (name === 'web_search' || p.type === 'web_search_call') out = step(ctx(), at, 'search', 'web search');
    else if (name.includes('__')) {
      const [server = '', tool = ''] = name.replace(/^mcp__/, '').split('__');
      out = step(ctx(), at, 'tool', `${server} · ${tool}`);
    } else out = step(ctx(), at, 'tool', name || 'tool');
    if (id) openTools.set(id, kind);
    return out;
  }

  function output(at: string, p: Record<string, unknown>): LiveStep[] {
    const id = str(p.call_id);
    const kind = id ? openTools.get(id) : undefined;
    if (id) openTools.delete(id);
    if (kind !== 'command' && kind !== 'edit') return [];
    const raw = p.output;
    const parsed = parseArgs(raw);
    const text = str(parsed.output) ?? str(raw) ?? '';
    const metaCode = obj(parsed.metadata)?.exit_code;
    const code = typeof metaCode === 'number' ? metaCode : exitCode(text);
    const failed = (code !== null && code !== 0) || obj(raw)?.success === false;
    if (kind === 'edit') return failed ? step(ctx(), at, 'result', 'Edit failed', false) : [];
    if (!failed) return step(ctx(), at, 'result', 'Done', true);
    return step(ctx(), at, 'result', code === null ? 'Failed' : `Failed (exit ${String(code)})`, false);
  }

  return {
    cli: 'codex',
    meta: () => meta,
    folder: () => rawCwd,
    push(line) {
      const rec = parseJson(line);
      if (!rec) return [];
      const at = str(rec.timestamp) ?? '';
      const p = obj(rec.payload);
      if (!p) return [];

      if (rec.type === 'session_meta') {
        const git = obj(p.git);
        setCwd(str(p.cwd));
        meta = {
          ...meta,
          id: str(p.id) ?? meta.id,
          branch: str(git?.branch) ?? meta.branch,
          repo: repoFromRemote(str(git?.repository_url)) ?? meta.repo,
          cliVersion: str(p.cli_version) ?? meta.cliVersion,
        };
        return [];
      }
      if (rec.type === 'turn_context') {
        setCwd(str(p.cwd));
        meta = { ...meta, model: str(p.model) ?? meta.model };
        return [];
      }
      if (rec.type === 'event_msg') {
        return p.type === 'turn_aborted' ? step(ctx(), at, 'note', 'Interrupted by user') : [];
      }
      if (rec.type !== 'response_item') return [];

      if (p.type === 'message') {
        const text = messageText(p.content);
        if (p.role === 'user') return /^\s*(<|# AGENTS\.md instructions)/.test(text) ? [] : step(ctx(), at, 'prompt', text);
        if (p.role === 'assistant') return step(ctx(), at, 'reply', text);
        return [];
      }
      if (p.type === 'function_call' || p.type === 'custom_tool_call' || p.type === 'local_shell_call' || p.type === 'web_search_call') return call(at, p);
      if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') return output(at, p);
      return [];
    },
  };
}
