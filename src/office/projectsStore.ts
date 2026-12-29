import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import {
  byFloor,
  checkDraft,
  nextFreeFloor,
  parseRepo,
  reviveProjects,
  sameRepo,
  type DraftCheck,
  type ProjectDraft,
  type RepoRef,
  type UserProject,
  type UserProjectId,
} from './projects.ts';

/**
 * The user's projects, kept in this browser's local storage. There is no
 * server: projects live on the device that created them.
 */
export const PROJECTS_STORAGE_KEY = 'forgeville.projects.v1';

/** The slice of `Storage` the store needs, so tests can pass a fake. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem'>;

export type ProjectCommand = { readonly ok: true; readonly project: UserProject } | Extract<DraftCheck, { ok: false }> | { readonly ok: false; readonly field: 'project'; readonly reason: string };

export interface ProjectsState {
  /** Bottom floor first. */
  readonly projects: readonly UserProject[];
  readonly create: (draft: ProjectDraft) => ProjectCommand;
  readonly update: (id: UserProjectId, draft: ProjectDraft) => ProjectCommand;
  /** Connects, changes or (with an empty string) disconnects the repository. */
  readonly connectRepo: (id: UserProjectId, repo: string) => ProjectCommand;
  readonly remove: (id: UserProjectId) => void;
}

export type ProjectsStore = StoreApi<ProjectsState>;

export interface ProjectsStoreOptions {
  readonly storage?: KeyValueStorage | null;
  readonly now?: () => Date;
  readonly newId?: () => string;
}

function defaultStorage(): KeyValueStorage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null; // Storage can be blocked (private mode, policies); projects then last for the session.
  }
}

function defaultId(): string {
  return `prj_${globalThis.crypto.randomUUID().slice(0, 8)}`;
}

export function createProjectsStore(options: ProjectsStoreOptions = {}): ProjectsStore {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? defaultId;

  let initial: UserProject[] = [];
  try {
    const text = storage?.getItem(PROJECTS_STORAGE_KEY);
    initial = text ? reviveProjects(JSON.parse(text)) : [];
  } catch {
    initial = [];
  }

  return createStore<ProjectsState>()((set, get) => {
    const save = (projects: UserProject[]) => {
      const sorted = byFloor(projects);
      set({ projects: sorted });
      try {
        storage?.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(sorted));
      } catch {
        // Full or blocked storage: keep the change in memory for this visit.
      }
    };
    const missing = { ok: false, field: 'project', reason: 'That project no longer exists.' } as const;

    return {
      projects: initial,
      create: (draft) => {
        const { projects } = get();
        const check = checkDraft(draft, projects);
        if (!check.ok) return check;
        const project: UserProject = {
          id: newId(),
          name: check.name,
          description: check.description,
          repo: check.repo,
          floor: nextFreeFloor(projects),
          createdAt: now().toISOString(),
        };
        save([...projects, project]);
        return { ok: true, project };
      },
      update: (id, draft) => {
        const { projects } = get();
        const current = projects.find((p) => p.id === id);
        if (!current) return missing;
        const check = checkDraft(draft, projects.filter((p) => p.id !== id));
        if (!check.ok) return check;
        const project: UserProject = { ...current, name: check.name, description: check.description, repo: check.repo };
        save(projects.map((p) => (p.id === id ? project : p)));
        return { ok: true, project };
      },
      connectRepo: (id, repoText) => {
        const { projects } = get();
        const current = projects.find((p) => p.id === id);
        if (!current) return missing;
        let repo: RepoRef | null = null;
        if (repoText.trim()) {
          repo = parseRepo(repoText);
          if (!repo) return { ok: false, field: 'repo', reason: 'Use owner/name or a github.com link.' };
          const taken = projects.find((p) => p.id !== id && sameRepo(p.repo, repo));
          if (taken) return { ok: false, field: 'repo', reason: `${taken.name} already uses this repository.` };
        }
        const project: UserProject = { ...current, repo };
        save(projects.map((p) => (p.id === id ? project : p)));
        return { ok: true, project };
      },
      remove: (id) => {
        const { projects } = get();
        if (projects.some((p) => p.id === id)) save(projects.filter((p) => p.id !== id));
      },
    };
  });
}

export const projectsStore = createProjectsStore();

export function useProjects<T>(selector: (state: ProjectsState) => T): T {
  return useStore(projectsStore, selector);
}
