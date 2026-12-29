/**
 * Projects the user creates in the app. Each one may connect one GitHub
 * repository and works on its own floor of the building. The ground floor is
 * mission control and never holds a project; the rooftop sits above the top
 * project floor.
 *
 * Pure functions only. Storage lives in `projectsStore.ts`.
 */

export type UserProjectId = string;

/** A GitHub repository, as `owner/name`. */
export interface RepoRef {
  readonly owner: string;
  readonly name: string;
}

export interface UserProject {
  readonly id: UserProjectId;
  readonly name: string;
  readonly description: string;
  /** The connected repository, or null when none is connected yet. */
  readonly repo: RepoRef | null;
  /** Project floor, 1 and up. Kept when other projects are removed, so nobody moves floors. */
  readonly floor: number;
  /** ISO time the project was created. */
  readonly createdAt: string;
}

export const MAX_PROJECT_NAME = 60;
export const MAX_PROJECT_DESCRIPTION = 280;

// GitHub's own limits: owners are 1-39 letters, digits or single hyphens; repo names 1-100 of [A-Za-z0-9._-].
const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const NAME = /^[A-Za-z0-9._-]{1,100}$/;

/**
 * Reads `owner/name`, `github.com/owner/name` or a full GitHub URL (with or
 * without `.git`, a trailing slash or a deeper path). Null when it is not one.
 */
export function parseRepo(input: string): RepoRef | null {
  let text = input.trim();
  if (!text) return null;
  text = text.replace(/^git@github\.com:/i, '');
  text = text.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '');
  const [owner = '', rawName = ''] = text.split(/[/?#]/);
  const name = rawName.replace(/\.git$/i, '');
  if (!OWNER.test(owner) || !NAME.test(name) || name === '.' || name === '..') return null;
  return { owner, name };
}

export function repoSlug(repo: RepoRef): string {
  return `${repo.owner}/${repo.name}`;
}

export function repoUrl(repo: RepoRef): string {
  return `https://github.com/${repo.owner}/${repo.name}`;
}

export function sameRepo(a: RepoRef | null, b: RepoRef | null): boolean {
  return !!a && !!b && a.owner.toLowerCase() === b.owner.toLowerCase() && a.name.toLowerCase() === b.name.toLowerCase();
}

export interface ProjectDraft {
  readonly name: string;
  readonly description?: string;
  /** Free text the user typed for the repository; empty for none. */
  readonly repo?: string;
}

export type DraftCheck =
  | { readonly ok: true; readonly name: string; readonly description: string; readonly repo: RepoRef | null }
  | { readonly ok: false; readonly field: 'name' | 'description' | 'repo'; readonly reason: string };

/** Validates what the user typed. Other projects are passed in to refuse duplicates. */
export function checkDraft(draft: ProjectDraft, others: readonly UserProject[]): DraftCheck {
  const name = draft.name.trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, field: 'name', reason: 'Give the project a name.' };
  if (name.length > MAX_PROJECT_NAME) return { ok: false, field: 'name', reason: `Keep the name under ${String(MAX_PROJECT_NAME)} characters.` };
  if (others.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, field: 'name', reason: 'Another project already has this name.' };
  }
  const description = (draft.description ?? '').trim();
  if (description.length > MAX_PROJECT_DESCRIPTION) {
    return { ok: false, field: 'description', reason: `Keep the description under ${String(MAX_PROJECT_DESCRIPTION)} characters.` };
  }
  const repoText = (draft.repo ?? '').trim();
  let repo: RepoRef | null = null;
  if (repoText) {
    repo = parseRepo(repoText);
    if (!repo) return { ok: false, field: 'repo', reason: 'Use owner/name or a github.com link.' };
    const taken = others.find((p) => sameRepo(p.repo, repo));
    if (taken) return { ok: false, field: 'repo', reason: `${taken.name} already uses this repository.` };
  }
  return { ok: true, name, description, repo };
}

/** The lowest project floor nobody uses. */
export function nextFreeFloor(projects: readonly UserProject[]): number {
  const used = new Set(projects.map((p) => p.floor));
  let floor = 1;
  while (used.has(floor)) floor += 1;
  return floor;
}

/** Projects bottom floor first. */
export function byFloor(projects: readonly UserProject[]): UserProject[] {
  return [...projects].sort((a, b) => a.floor - b.floor);
}

/** Reads stored projects, dropping anything malformed rather than failing the app. */
export function reviveProjects(raw: unknown): UserProject[] {
  if (!Array.isArray(raw)) return [];
  const out: UserProject[] = [];
  const floors = new Set<number>();
  for (const item of raw as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.name !== 'string' || !r.name.trim()) continue;
    if (typeof r.floor !== 'number' || !Number.isInteger(r.floor) || r.floor < 1 || floors.has(r.floor)) continue;
    let repo: RepoRef | null = null;
    if (r.repo && typeof r.repo === 'object') {
      const rr = r.repo as Record<string, unknown>;
      repo = typeof rr.owner === 'string' && typeof rr.name === 'string' ? parseRepo(`${rr.owner}/${rr.name}`) : null;
    }
    floors.add(r.floor);
    out.push({
      id: r.id,
      name: r.name,
      description: typeof r.description === 'string' ? r.description : '',
      repo,
      floor: r.floor,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date(0).toISOString(),
    });
  }
  return byFloor(out);
}
