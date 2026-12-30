import type { AgentsSnapshot } from '../../agents/api.ts';
import { STAGE_WORDS } from '../../agents/feed.ts';
import { isActive } from '../../agents/machine.ts';
import type { AgentRole, HiredAgent } from '../../agents/types.ts';
import { interactionStore } from '../../store/interaction.ts';

export const HIRING_TARGET = { id: 'hiring', label: 'Hiring desk' } as const;

export function openHiringDesk(): void {
  interactionStore.getState().activate(HIRING_TARGET);
}

/** Names offered for a new hire, first one not already taken. */
const NAMES = ['Ada', 'Bo', 'Cleo', 'Dev', 'Esme', 'Finn', 'Gia', 'Hugo', 'Iris', 'Jules', 'Kai', 'Lena', 'Milo', 'Nora', 'Otto', 'Pia', 'Quinn', 'Rex', 'Sana', 'Theo'];

export function suggestName(agents: readonly HiredAgent[]): string {
  const taken = new Set(agents.map((a) => a.name.toLowerCase()));
  return NAMES.find((n) => !taken.has(n.toLowerCase())) ?? `Agent ${String(agents.length + 1)}`;
}

export interface TeamMember {
  readonly agent: HiredAgent;
  /** What the agent is doing now, in plain words. */
  readonly doing: string;
  readonly busy: boolean;
}

export interface FloorTeam {
  readonly repo: string;
  readonly allowed: boolean;
  readonly members: readonly TeamMember[];
  /** Roles the floor still needs before its tasks can merge. */
  readonly openPositions: readonly AgentRole[];
  readonly waiting: number;
}

/** Who works on each project floor, what they do, and which positions are open. Counted from the runner's snapshot only. */
export function floorTeams(snapshot: AgentsSnapshot, repos: readonly string[]): FloorTeam[] {
  return repos.map((raw) => {
    const repo = raw.toLowerCase();
    const team = snapshot.agents.filter((a) => a.repo === repo);
    const tasks = snapshot.tasks.filter((t) => t.repo === repo);
    const members = team.map((agent) => {
      const own = tasks.find((t) => isActive(t.stage) && (t.assignee === agent.id || (t.stage === 'reviewing' && t.reviewer === agent.id)));
      return {
        agent,
        busy: own !== undefined,
        doing: own ? `${own.stage === 'reviewing' && own.reviewer === agent.id ? 'Reviewing' : STAGE_WORDS[own.stage]}${own.issue ? ` #${String(own.issue)}` : ''} · ${own.title}` : 'Free',
      };
    });
    const openPositions: AgentRole[] = [];
    if (!team.some((a) => a.role === 'developer')) openPositions.push('developer');
    if (!team.some((a) => a.role === 'reviewer')) openPositions.push('reviewer');
    return {
      repo,
      allowed: snapshot.projects.some((p) => p.repo === repo && p.allowed),
      members,
      openPositions,
      waiting: tasks.filter((t) => t.stage === 'queued').length,
    };
  });
}
