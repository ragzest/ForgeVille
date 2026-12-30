import type { HiredAgent } from './types.ts';

/** Names offered for a new hire, first one not already taken. */
const NAMES = ['Ada', 'Bo', 'Cleo', 'Dev', 'Esme', 'Finn', 'Gia', 'Hugo', 'Iris', 'Jules', 'Kai', 'Lena', 'Milo', 'Nora', 'Otto', 'Pia', 'Quinn', 'Rex', 'Sana', 'Theo'];

export function suggestName(agents: readonly HiredAgent[]): string {
  const taken = new Set(agents.map((a) => a.name.toLowerCase()));
  return NAMES.find((n) => !taken.has(n.toLowerCase())) ?? `Agent ${String(agents.length + 1)}`;
}
