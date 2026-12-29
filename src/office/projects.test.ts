import { describe, expect, it } from 'vitest';
import { checkDraft, nextFreeFloor, parseRepo, reviveProjects, type UserProject } from './projects.ts';
import { createProjectsStore, PROJECTS_STORAGE_KEY, type KeyValueStorage } from './projectsStore.ts';

const project = (over: Partial<UserProject>): UserProject => ({
  id: 'p1',
  name: 'Portal',
  description: '',
  repo: null,
  floor: 1,
  createdAt: '2026-12-29T09:00:00.000Z',
  ...over,
});

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

describe('parseRepo', () => {
  it.each([
    ['ragzest/ForgeVille', 'ragzest', 'ForgeVille'],
    ['https://github.com/ragzest/ForgeVille', 'ragzest', 'ForgeVille'],
    ['github.com/ragzest/ForgeVille.git', 'ragzest', 'ForgeVille'],
    ['https://www.github.com/a-b/c.d_e/tree/main/src', 'a-b', 'c.d_e'],
    ['git@github.com:ragzest/ForgeVille.git', 'ragzest', 'ForgeVille'],
    ['  owner/repo/  ', 'owner', 'repo'],
  ])('reads %s', (input, owner, name) => {
    expect(parseRepo(input)).toEqual({ owner, name });
  });

  it.each(['', 'just-a-name', '-bad/repo', 'a--b/repo', 'owner/', 'https://gitlab.com/a/b', 'owner/..', 'own er/repo'])('refuses %s', (input) => {
    expect(parseRepo(input)).toBeNull();
  });
});

describe('checkDraft', () => {
  it('tidies the name and reads the repo', () => {
    expect(checkDraft({ name: '  Customer   Portal ', repo: 'acme/portal' }, [])).toEqual({
      ok: true,
      name: 'Customer Portal',
      description: '',
      repo: { owner: 'acme', name: 'portal' },
    });
  });

  it('refuses an empty name, a duplicate name and a repo another project uses', () => {
    const others = [project({ name: 'Portal', repo: { owner: 'acme', name: 'portal' } })];
    expect(checkDraft({ name: ' ' }, others)).toMatchObject({ ok: false, field: 'name' });
    expect(checkDraft({ name: 'portal' }, others)).toMatchObject({ ok: false, field: 'name' });
    expect(checkDraft({ name: 'Other', repo: 'ACME/Portal' }, others)).toMatchObject({ ok: false, field: 'repo', reason: 'Portal already uses this repository.' });
    expect(checkDraft({ name: 'Other', repo: 'not a repo' }, others)).toMatchObject({ ok: false, field: 'repo' });
  });
});

describe('floors', () => {
  it('fills the lowest free floor', () => {
    expect(nextFreeFloor([])).toBe(1);
    expect(nextFreeFloor([project({ floor: 1 }), project({ floor: 3 })])).toBe(2);
  });
});

describe('reviveProjects', () => {
  it('drops malformed records and duplicate floors', () => {
    const out = reviveProjects([
      project({ id: 'b', floor: 2 }),
      { id: 'x' },
      project({ id: 'a', floor: 1, repo: { owner: 'acme', name: 'portal' } }),
      project({ id: 'dup', floor: 2 }),
      { ...project({ id: 'bad-repo', floor: 4 }), repo: { owner: '', name: 3 } },
      'nonsense',
    ]);
    expect(out.map((p) => p.id)).toEqual(['a', 'b', 'bad-repo']);
    expect(out[0]?.repo).toEqual({ owner: 'acme', name: 'portal' });
    expect(out[2]?.repo).toBeNull();
    expect(reviveProjects({})).toEqual([]);
  });
});

describe('projects store', () => {
  const options = (storage: KeyValueStorage | null) => {
    let n = 0;
    return { storage, now: () => new Date('2026-12-29T10:00:00.000Z'), newId: () => `p${String(++n)}` };
  };

  it('creates projects on floors 1, 2… and saves them', () => {
    const storage = memoryStorage();
    const store = createProjectsStore(options(storage));
    const a = store.getState().create({ name: 'Portal', repo: 'acme/portal' });
    const b = store.getState().create({ name: 'Billing' });
    expect(a).toMatchObject({ ok: true, project: { id: 'p1', floor: 1, repo: { owner: 'acme', name: 'portal' } } });
    expect(b).toMatchObject({ ok: true, project: { id: 'p2', floor: 2, repo: null } });
    expect(JSON.parse(storage.data[PROJECTS_STORAGE_KEY] ?? '[]')).toHaveLength(2);

    const reloaded = createProjectsStore(options(storage));
    expect(reloaded.getState().projects.map((p) => p.name)).toEqual(['Portal', 'Billing']);
  });

  it('keeps floors when a project is removed, and reuses the gap', () => {
    const store = createProjectsStore(options(null));
    store.getState().create({ name: 'A' });
    store.getState().create({ name: 'B' });
    store.getState().create({ name: 'C' });
    store.getState().remove('p2');
    expect(store.getState().projects.map((p) => [p.name, p.floor])).toEqual([['A', 1], ['C', 3]]);
    expect(store.getState().create({ name: 'D' })).toMatchObject({ ok: true, project: { floor: 2 } });
  });

  it('connects, changes and disconnects a repository', () => {
    const store = createProjectsStore(options(null));
    store.getState().create({ name: 'A', repo: 'acme/a' });
    store.getState().create({ name: 'B' });
    expect(store.getState().connectRepo('p2', 'acme/a')).toMatchObject({ ok: false, field: 'repo' });
    expect(store.getState().connectRepo('p2', 'https://github.com/acme/b')).toMatchObject({ ok: true, project: { repo: { owner: 'acme', name: 'b' } } });
    expect(store.getState().connectRepo('p2', '')).toMatchObject({ ok: true, project: { repo: null } });
    expect(store.getState().connectRepo('nope', 'acme/c')).toMatchObject({ ok: false, field: 'project' });
  });

  it('renames without tripping over its own name', () => {
    const store = createProjectsStore(options(null));
    store.getState().create({ name: 'A', repo: 'acme/a' });
    expect(store.getState().update('p1', { name: 'A', description: 'Now described', repo: 'acme/a' })).toMatchObject({ ok: true, project: { description: 'Now described' } });
  });

  it('survives unreadable storage', () => {
    const storage = memoryStorage({ [PROJECTS_STORAGE_KEY]: '{not json' });
    expect(createProjectsStore(options(storage)).getState().projects).toEqual([]);
  });
});
