import { describe, expect, it } from 'vitest';
import { SCENARIO_IDS } from '../../domain/index.ts';
import { buildScenario } from '../../services/mock/scenarios.ts';
import { cliFlavor, cliRows } from './cli.ts';
import { screenModel, transcriptLines } from './screenModel.ts';

const line = (text: string, kind: 'command' | 'output' | 'system' = 'output') => ({ time: '09:00', text, kind }) as const;

describe('coding CLI screens', () => {
  it('picks a CLI by runtime label, with a plain shell for the rest', () => {
    expect(cliFlavor('Claude Code')).toBe('claude');
    expect(cliFlavor(' codex ')).toBe('codex');
    expect(cliFlavor('OpenCode')).toBe('shell');
    expect(cliFlavor('')).toBe('shell');
    expect(cliRows('shell', null, [line('x')])).toEqual([]);
  });

  it('draws Claude Code tool calls and results from transcript lines', () => {
    const rows = cliRows('claude', { key: 'LN-2', title: 'Add button' }, [
      line('$ npm test -- ArticleCard (simulated)', 'command'),
      line('✓ renders the button (simulated)'),
      line('Editing src/components/ArticleCard.tsx'),
      line('Reading the sync API draft'),
      line('$ npm run typecheck (simulated) — 0 errors', 'command'),
    ]);
    expect(rows.map((r) => `${r.nested ? '  ' : ''}${r.glyph} ${r.text}`)).toEqual([
      '> LN-2: Add button',
      '● Bash(npm test -- ArticleCard)',
      '  ⎿ ✓ renders the button',
      '● Update(src/components/ArticleCard.tsx)',
      '● Reading the sync API draft',
      '● Bash(npm run typecheck)',
      '  ⎿ 0 errors',
    ]);
  });

  it('draws Codex runs and edits in its own words', () => {
    const rows = cliRows('codex', null, [line('$ npm run lint — clean', 'command'), line('Editing api/saved.ts'), line('Started', 'system')]);
    expect(rows.map((r) => `${r.glyph} ${r.text}`)).toEqual(['• Ran npm run lint', '└ clean', '• Edited api/saved.ts', ' Started']);
  });

  it('never adds a step the transcript does not have', () => {
    for (const id of SCENARIO_IDS) {
      const snapshot = buildScenario(id);
      for (const agent of snapshot.agents) {
        const model = screenModel(snapshot, agent.id);
        if (model.flavor === 'shell') {
          expect(model.rows).toEqual([]);
          continue;
        }
        const session = snapshot.sessions.filter((s) => s.agentId === agent.id).at(-1) ?? null;
        const top = model.rows.filter((r) => !r.nested && r.tone !== 'user');
        expect(top.length).toBeLessThanOrEqual(transcriptLines(session).length);
        expect(model.rows.filter((r) => r.tone === 'user').length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('gives Ada a Claude Code screen and Bruno a Codex one, with model and branch in the header', () => {
    const snapshot = buildScenario('feature-in-progress');
    const ada = screenModel(snapshot, 'agent-ada');
    expect(ada.flavor).toBe('claude');
    expect(ada.header[0]).toContain('Claude Code');
    expect(ada.header[0]).toContain('Opus');
    expect(ada.spinner).toBe('Working on LN-2… (esc to interrupt)');
    expect(ada.rows[0]?.text).toMatch(/^LN-2: /);
    const bruno = screenModel(snapshot, 'agent-bruno');
    expect(bruno.flavor).toBe('codex');
    expect(bruno.header[0]).toContain('gpt-5');
    expect(bruno.rows.some((r) => r.text === 'Ran npm run typecheck')).toBe(true);
  });

  it('stops the spinner when the agent is blocked', () => {
    const snapshot = buildScenario('agent-blocked');
    for (const agent of snapshot.agents) {
      const model = screenModel(snapshot, agent.id);
      if (!model.live) expect(model.spinner).toBe('');
    }
  });
});
