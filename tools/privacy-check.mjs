// This repo is public, so nothing about the family goes into it: not in files, not in commit messages.
//
//   node tools/privacy-check.mjs              checks every tracked or new file (part of npm run check)
//   node tools/privacy-check.mjs --msg FILE   checks a commit message (.githooks/commit-msg runs this)
//
// Blocks email addresses and keys in files, and wording about particular children anywhere. Write about
// "a five-year-old" or "beginning readers", never "the five-year-old" or "her older sister".
// Book texts and word lists are skipped: they are third-party or kid-facing prose ("her sister" in Anne is fine).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const EMAIL = [/[\w.+-]+@(gmail|outlook|hotmail|yahoo|icloud|me|proton(mail)?)\.(com|me)/i, 'an email address'];
const KEY = [/sk-ant-|AIza[0-9A-Za-z_-]{30}|ghp_[A-Za-z0-9]{20}|gh[ous]_[A-Za-z0-9]{20}|-----BEGIN [A-Z ]*PRIVATE KEY/, 'a key'];
const FAMILY = [
  /\bthe (four|five|six|seven|eight|nine|ten)-year-old\b|\b(older|younger|big|little) sister\b|between sisters|\b(the|both) girls\b|\bmy (daughters?|sons?|kids?|girls?|boys?)\b|currently \d+ and \d+/i,
  'wording about the family',
];
const TEXT = /\.(md|ts|tsx|js|mjs|cjs|json|css|html|txt|yml|yaml|xml|java|gradle|properties|svg)$/i;
const SKIP = /^(content\/(books|dictionary|spelling)|public\/library)\/|^tools\/privacy-check\.mjs$/;

const problems = [];
const scan = (where, text, rules) => {
  for (const [re, what] of rules) {
    const m = text.match(re);
    if (m) problems.push(`${where}: ${what} ("${m[0]}")`);
  }
};

const msgAt = process.argv.indexOf('--msg');
if (msgAt > 0) {
  // Commit trailers (Co-Authored-By and the like) may carry addresses; only the message body is checked for keys.
  scan('commit message', readFileSync(process.argv[msgAt + 1], 'utf8'), [KEY, FAMILY]);
} else {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && TEXT.test(f) && !SKIP.test(f));
  for (const f of files) {
    let text;
    try { text = readFileSync(f, 'utf8'); } catch { continue; } // deleted but not yet staged
    scan(f, text, [EMAIL, KEY, FAMILY]);
  }
}

if (problems.length) {
  console.error(`Privacy check failed (this repo is public):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
