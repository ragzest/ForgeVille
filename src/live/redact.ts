/**
 * Cleans text from a session before it leaves the helper: masks secrets,
 * shortens paths, removes terminal codes, and clips. Pure; runs in the helper
 * and again in the app as a second line of defence.
 */

export const MASK = '•••';

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007]*(\u0007|\u001b\\)/g;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/g;

/** Whole matches are masked. Order matters: specific shapes before the generic ones. */
const SECRET_PATTERNS: readonly RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bsk-ant-[\w-]{10,}/g,
  /\bsk-(proj-|svcacct-)?[A-Za-z0-9_-]{20,}/g,
  /\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/g,
  /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g,
  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{10,}/g,
  /\bnpm_[A-Za-z0-9]{30,}/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
  /[\w.+-]+@[\w-]+\.[\w.-]+/g,
];

/** `Bearer xyz`, `token: xyz`, `API_KEY=xyz`, `"password": "xyz"`: keep the name, mask the value. */
const NAMED_SECRET =
  /(\b[\w.-]*(?:secret|token|passw(?:or)?d|pwd|api[_-]?key|apikey|private[_-]?key|credential|authorization|auth(?![a-z]))[\w.-]*["']?\s*[:=]\s*["']?)([^\s"',;]{4,})/gi;
const BEARER = /(\b(?:bearer|basic)\s+)([A-Za-z0-9._~+/=-]{8,})/gi;

/** `scheme://user:pass@host` */
const URL_PASSWORD = /(\b[a-z][\w+.-]*:\/\/[^\s/:@]+:)([^\s/@]+)(@)/gi;

/** Long runs that look random: 32+ characters with letters and digits mixed. */
const LONG_RANDOM = /[A-Za-z0-9+/_=-]{32,}/g;

function looksRandom(s: string): boolean {
  const digits = (s.match(/\d/g) ?? []).length;
  const upper = (s.match(/[A-Z]/g) ?? []).length;
  const lower = (s.match(/[a-z]/g) ?? []).length;
  // Paths and slugs (lots of / or -) are not secrets.
  if ((s.match(/[/-]/g) ?? []).length > s.length / 8) return false;
  return digits >= 4 && upper >= 2 && lower >= 2;
}

/** Masks anything that looks like a secret. */
export function maskSecrets(text: string): string {
  let out = text.replace(URL_PASSWORD, `$1${MASK}$3`);
  for (const pattern of SECRET_PATTERNS) out = out.replace(pattern, MASK);
  out = out.replace(BEARER, `$1${MASK}`);
  out = out.replace(NAMED_SECRET, (_m, name: string, value: string) => (value === MASK ? `${name}${value}` : `${name}${MASK}`));
  out = out.replace(LONG_RANDOM, (m) => (looksRandom(m) ? MASK : m));
  return out;
}

/** Shows the home folder as `~`, and paths inside `cwd` relative to it. */
export function shortenPaths(text: string, home: string, cwd: string | null): string {
  let out = text;
  if (cwd && cwd.length > 1) out = out.split(`${cwd.replace(/\/+$/, '')}/`).join('');
  if (home && home.length > 1) {
    const h = home.replace(/\/+$/, '');
    out = out.split(`${h}/`).join('~/');
    out = out.replace(new RegExp(`${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'g'), '~');
  }
  // Any other user's home folder still names a person.
  return out.replace(/\/(Users|home)\/[^/\s]+/g, '~');
}

export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export interface CleanOptions {
  readonly home: string;
  readonly cwd: string | null;
  readonly max: number;
  /** Keep line breaks (replies); otherwise the first non-empty line only. */
  readonly multiline?: boolean;
}

/** Fenced code blocks become `[code]`: replies may quote code, which stays on the machine. */
export function dropCodeBlocks(text: string): string {
  return text.replace(/```[\s\S]*?(```|$)/g, '[code]');
}

/** The one cleaning every text goes through. */
export function clean(text: string, { home, cwd, max, multiline = false }: CleanOptions): string {
  let out = text.replace(ANSI, '').replace(/\r\n?/g, '\n');
  if (multiline) {
    out = dropCodeBlocks(out)
      .split('\n')
      .map((l) => l.replace(CONTROL, '').trimEnd())
      .filter((l, i, all) => l !== '' || (i > 0 && all[i - 1] !== ''))
      .join('\n')
      .trim();
  } else {
    out = (out.split('\n').find((l) => l.trim() !== '') ?? '').replace(CONTROL, '').trim();
  }
  out = maskSecrets(shortenPaths(out, home, cwd));
  return clip(out, max);
}
