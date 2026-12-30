import { describe, expect, it } from 'vitest';
import { MASK, clean, clip, maskSecrets, shortenPaths } from './redact.ts';

// Every "secret" below is made up for the test.
describe('maskSecrets', () => {
  it.each([
    ['Anthropic key', 'key is sk-ant-api03-AbCdEfGhIjKlMnOpQrStUv here'],
    ['OpenAI key', 'export X=sk-proj-abcdefghijklmnopqrstuvwxyz123456'],
    ['GitHub token', 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'],
    ['GitHub fine-grained token', 'github_pat_11ABCDEFG0123456789_abcdefghijklmnop'],
    ['Slack token', 'xoxb-123456789012-abcdefghijkl'],
    ['AWS key id', 'AKIAABCDEFGHIJKLMNOP'],
    ['Google key', 'AIzaSyA1b2C3d4E5f6G7h8I9j0KlMnOpQrStUvW'],
    ['Stripe key', 'sk_live_abcdefghijklmnop1234'],
    ['npm token', 'npm_abcdefghijklmnopqrstuvwxyz0123456789'],
    ['JWT', 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U'],
    ['email', 'mail me at someone.person+x@example.co.uk'],
    ['random string', 'value 9f8A7b6C5d4E3f2G1h0IjKlMnOpQrStUv end'],
  ])('masks a %s', (_name, input) => {
    const out = maskSecrets(input);
    expect(out).toContain(MASK);
    expect(out).not.toMatch(/sk-ant-api03|abcdefghijklmnop|AKIAABCD|AIzaSy|eyJhbGci|someone\.person|9f8A7b6C/);
  });

  it('keeps the name and masks the value of named secrets', () => {
    expect(maskSecrets('API_KEY=hunter2hunter2')).toBe(`API_KEY=${MASK}`);
    expect(maskSecrets('"password": "correct horse"')).toBe(`"password": "${MASK} horse"`);
    expect(maskSecrets('DB_PASSWORD: s3cr3tvalue')).toBe(`DB_PASSWORD: ${MASK}`);
    expect(maskSecrets('curl -H "Authorization: Bearer abc.def.ghi123"')).not.toContain('abc.def.ghi123');
    expect(maskSecrets('postgres://admin:pa55word@db.local/app')).toBe(`postgres://admin:${MASK}@db.local/app`);
  });

  it('masks a whole private key block', () => {
    const key = '-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----';
    expect(maskSecrets(`here: ${key} done`)).toBe(`here: ${MASK} done`);
  });

  it('leaves ordinary code talk alone', () => {
    for (const text of [
      'Fixed the flaky lift test in src/world/lift/LiftDoor.test.ts',
      'npm test -- --run src/live/redact.test.ts',
      'The author: Strackon',
      'git checkout -b claude/project-thread-5gfii1',
      'const tokenCount = 3;',
    ]) {
      expect(maskSecrets(text)).toBe(text);
    }
  });
});

describe('shortenPaths', () => {
  it('shows home as ~ and paths in the session folder as relative', () => {
    expect(shortenPaths('/Users/sam/code/app/src/a.ts', '/Users/sam', '/Users/sam/code/app')).toBe('src/a.ts');
    expect(shortenPaths('/Users/sam/notes.md', '/Users/sam', '/Users/sam/code/app')).toBe('~/notes.md');
    expect(shortenPaths('cd /Users/sam', '/Users/sam', null)).toBe('cd ~');
  });

  it('hides any home folder name', () => {
    expect(shortenPaths('/home/other/x.txt and /Users/someone/y', '/Users/sam', null)).toBe('~/x.txt and ~/y');
  });
});

describe('clean', () => {
  const opts = { home: '/Users/sam', cwd: '/Users/sam/app', max: 40 };

  it('keeps the first line, drops terminal codes and clips', () => {
    expect(clean('\n\u001b[31mnpm test\u001b[0m\nsecond line', opts)).toBe('npm test');
    expect(clean('x'.repeat(100), opts)).toHaveLength(40);
    expect(clip('abcdef', 4)).toBe('abc…');
  });

  it('replies keep their lines but lose code blocks', () => {
    const reply = 'Here is the fix:\n\n```ts\nconst secret = readFile();\n```\n\nTests pass now.';
    expect(clean(reply, { ...opts, max: 200, multiline: true })).toBe('Here is the fix:\n\n[code]\n\nTests pass now.');
  });

  it('masks after shortening', () => {
    expect(clean('cat /Users/sam/app/.env && TOKEN=abcd1234efgh', opts)).toBe(`cat .env && TOKEN=${MASK}`);
  });
});
