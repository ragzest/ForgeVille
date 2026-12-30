import { suggestName } from './names.ts';
import { busyAgents } from './pick.ts';
import type { AgentRole, AgentTool, AgentTask, HiredAgent } from './types.ts';

/** How long the oldest task on a floor waits for a free developer before the CEO hires. */
export const CEO_WAIT_MS = 10 * 60_000;
/** After a hire on a floor, the CEO waits this long before hiring there again. */
export const CEO_COOLDOWN_MS = 10 * 60_000;

export interface CeoHire {
  readonly repo: string;
  readonly role: AgentRole;
  readonly tool: AgentTool;
  readonly name: string;
}

const other = (tool: AgentTool): AgentTool => (tool === 'claude' ? 'codex' : 'claude');

/** The tool most developers on the floor use; Claude Code when there are none, or a tie. */
function floorTool(devs: readonly HiredAgent[]): AgentTool {
  const codex = devs.filter((a) => a.tool === 'codex').length;
  return codex > devs.length - codex ? 'codex' : 'claude';
}

/**
 * Who the CEO hires on its own now (RA-07). Only on floors the owner opened
 * to agents, only up to the owner's headcount (default 0: never), and only
 * when work is stuck: the oldest queued task has waited ten minutes and the
 * floor has no reviewer, or more queued tasks than free developers. One hire
 * per floor at a time, then a ten minute pause on that floor. The CEO never
 * lets anyone go; the owner does that at the hiring desk.
 */
export function ceoHires(input: {
  readonly tasks: readonly AgentTask[];
  readonly agents: readonly HiredAgent[];
  readonly allowedRepos: ReadonlySet<string>;
  readonly headcount: number;
  readonly stopAll: boolean;
  readonly now: number;
}): CeoHire[] {
  const { tasks, allowedRepos, now } = input;
  let room = input.headcount - input.agents.filter((a) => a.hiredBy === 'ceo').length;
  if (input.stopAll || room <= 0) return [];
  const busy = busyAgents(tasks);
  const team = [...input.agents];
  const hires: CeoHire[] = [];
  for (const repo of [...allowedRepos].sort()) {
    if (room <= 0) break;
    const queued = tasks.filter((t) => t.stage === 'queued' && t.repo.toLowerCase() === repo);
    const oldest = Math.min(...queued.map((t) => Date.parse(t.createdAt)));
    if (!queued.length || !(now - oldest >= CEO_WAIT_MS)) continue;
    const here = team.filter((a) => a.repo.toLowerCase() === repo);
    const lastCeo = Math.max(-Infinity, ...here.filter((a) => a.hiredBy === 'ceo').map((a) => Date.parse(a.hiredAt)));
    if (now - lastCeo < CEO_COOLDOWN_MS) continue;
    const devs = here.filter((a) => a.role === 'developer');
    const free = devs.filter((a) => !busy.has(a.id)).length;
    let hire: Omit<CeoHire, 'name'> | null = null;
    if (!here.some((a) => a.role === 'reviewer')) hire = { repo, role: 'reviewer', tool: other(floorTool(devs)) };
    else if (queued.length > free) hire = { repo, role: 'developer', tool: floorTool(devs) };
    if (!hire) continue;
    const name = suggestName(team);
    hires.push({ ...hire, name });
    team.push({ id: `pending-${name}`, name, role: hire.role, tool: hire.tool, model: null, repo, hiredAt: new Date(now).toISOString(), hiredBy: 'ceo' });
    room -= 1;
  }
  return hires;
}
