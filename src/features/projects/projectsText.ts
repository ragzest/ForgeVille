import type { ProjectSync } from '../../office/officeState.ts';

export const PROJECTS_TARGET = { id: 'projects', label: 'Projects' } as const;

/** "just now", "5 min ago", "2 h ago". */
export function ago(iso: string, now: number = Date.now()): string {
  const mins = Math.floor((now - Date.parse(iso)) / 60_000);
  if (!Number.isFinite(mins) || mins < 1) return 'just now';
  if (mins < 60) return `${String(mins)} min ago`;
  return `${String(Math.floor(mins / 60))} h ago`;
}

export function syncText(sync: ProjectSync): string {
  switch (sync.status) {
    case 'simulated':
      return 'Simulated demo data';
    case 'no-repo':
      return 'No repository connected';
    case 'loading':
      return 'Reading from GitHub…';
    case 'ok':
      return `Synced ${ago(sync.fetchedAt)}`;
    case 'error':
      return sync.message;
  }
}

