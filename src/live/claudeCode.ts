import { shortenPaths } from './redact.ts';
import { exitCode, obj, parseJson, step, str } from './steps.ts';
import type { LiveSessionMeta, LiveStep, ReaderOptions, SessionLineReader } from './types.ts';

/**
 * Claude Code session files: `~/.claude/projects/<folder>/<session>.jsonl`.
 * One JSON object per line; `type` is `user`, `assistant`, `summary`, `system`
 * and a few bookkeeping kinds. Only the main conversation is read
 * (`isSidechain` lines are sub-agents).
 */

type ToolKind = 'command' | 'edit' | 'other';

const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit']);
const SKIP_PROMPT = /^\s*(<(local-command-|command-message|command-args|system-reminder|user-memory|bash-|task-notification)|Caveat:)/;

export function createClaudeCodeReader(options: ReaderOptions): SessionLineReader {
  let meta: LiveSessionMeta = { id: options.fallbackId, cli: 'claude', cwd: '', branch: null, model: null, repo: null, cliVersion: null };
  let rawCwd: string | null = null;
  const openTools = new Map<string, ToolKind>();

  const ctx = () => ({ home: options.home, cwd: rawCwd });

  function toolUse(at: string, block: Record<string, unknown>): LiveStep[] {
    const name = str(block.name) ?? 'Tool';
    const input = obj(block.input) ?? {};
    const id = str(block.id);
    const path = str(input.file_path) ?? str(input.notebook_path) ?? str(input.path);
    let kind: ToolKind = 'other';
    let out: LiveStep[];
    if (name === 'Read' && path) out = step(ctx(), at, 'read', path);
    else if (EDIT_TOOLS.has(name) && path) {
      kind = 'edit';
      out = step(ctx(), at, 'edit', path);
    } else if (name === 'Bash') {
      kind = 'command';
      out = step(ctx(), at, 'command', str(input.command) ?? 'command');
    } else if (name === 'Grep' || name === 'Glob') out = step(ctx(), at, 'search', str(input.pattern) ?? name);
    else if (name === 'WebSearch') out = step(ctx(), at, 'search', `web: ${str(input.query) ?? ''}`);
    else if (name === 'WebFetch') {
      let host = 'a page';
      try {
        host = new URL(str(input.url) ?? '').host;
      } catch {
        /* keep the placeholder */
      }
      out = step(ctx(), at, 'tool', `Fetch ${host}`);
    } else if (name === 'TodoWrite') {
      const todos = Array.isArray(input.todos) ? input.todos.map(obj) : [];
      const done = todos.filter((t) => t?.status === 'completed').length;
      out = step(ctx(), at, 'plan', `Updated todos (${String(done)}/${String(todos.length)} done)`);
    } else if (name === 'Task' || name === 'Agent') out = step(ctx(), at, 'tool', `Task: ${str(input.description) ?? 'sub-agent'}`);
    else if (name.startsWith('mcp__')) {
      const [, server = '', tool = ''] = name.split('__');
      out = step(ctx(), at, 'tool', `${server} · ${tool}`);
    } else out = step(ctx(), at, 'tool', name);
    if (id) openTools.set(id, kind);
    return out;
  }

  function toolResult(at: string, block: Record<string, unknown>): LiveStep[] {
    const id = str(block.tool_use_id);
    const kind = id ? openTools.get(id) : undefined;
    if (id) openTools.delete(id);
    const failed = block.is_error === true;
    if (kind === 'command') {
      if (!failed) return step(ctx(), at, 'result', 'Done', true);
      const content = typeof block.content === 'string' ? block.content : JSON.stringify(block.content ?? '');
      const code = exitCode(content);
      return step(ctx(), at, 'result', code === null ? 'Failed' : `Failed (exit ${String(code)})`, false);
    }
    if (kind === 'edit' && failed) return step(ctx(), at, 'result', 'Edit failed', false);
    return [];
  }

  function userText(at: string, text: string, isMeta: boolean): LiveStep[] {
    if (isMeta || SKIP_PROMPT.test(text)) return [];
    if (text.startsWith('[Request interrupted')) return step(ctx(), at, 'note', 'Interrupted by user');
    const command = /<command-name>([^<]+)<\/command-name>/.exec(text);
    if (command) return step(ctx(), at, 'prompt', (command[1] ?? '').trim());
    return step(ctx(), at, 'prompt', text);
  }

  return {
    cli: 'claude',
    meta: () => meta,
    folder: () => rawCwd,
    push(line) {
      const rec = parseJson(line);
      if (!rec || rec.isSidechain === true) return [];
      const at = str(rec.timestamp) ?? '';
      const cwd = str(rec.cwd);
      if (cwd && !rawCwd) rawCwd = cwd;
      meta = {
        ...meta,
        id: str(rec.sessionId) ?? meta.id,
        cwd: rawCwd ? shortenPaths(rawCwd, options.home, null) : meta.cwd,
        branch: (str(rec.gitBranch) ?? '') !== '' ? str(rec.gitBranch) : meta.branch,
        cliVersion: str(rec.version) ?? meta.cliVersion,
      };
      const message = obj(rec.message);
      if (!message) return [];
      const content = message.content;
      const out: LiveStep[] = [];

      if (rec.type === 'assistant') {
        const model = str(message.model);
        if (model && model !== '<synthetic>') meta = { ...meta, model };
        if (rec.isApiErrorMessage === true) return step(ctx(), at, 'note', 'API error');
        for (const b of Array.isArray(content) ? content : []) {
          const block = obj(b);
          if (!block) continue;
          if (block.type === 'text') out.push(...step(ctx(), at, 'reply', str(block.text) ?? ''));
          else if (block.type === 'tool_use') out.push(...toolUse(at, block));
        }
        return out;
      }

      if (rec.type === 'user') {
        const isMeta = rec.isMeta === true || rec.isCompactSummary === true;
        if (typeof content === 'string') return userText(at, content, isMeta);
        for (const b of Array.isArray(content) ? content : []) {
          const block = obj(b);
          if (!block) continue;
          if (block.type === 'text') out.push(...userText(at, str(block.text) ?? '', isMeta));
          else if (block.type === 'tool_result') out.push(...toolResult(at, block));
        }
      }
      return out;
    },
  };
}
