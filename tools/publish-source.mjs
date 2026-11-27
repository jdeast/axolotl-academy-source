// Publishes a clean copy of the source to the public repo.
//
//   npm run publish-source            (npm run publish-source -- --dry checks without pushing)
//
// This repo stays private (its history has the author's email and older wording). The public repo gets the files of
// the last commit only, as one commit by your git name and email (from this repo's config), replaced on every publish. Uncommitted changes never go
// out. Refuses if any text file holds an email address, a key, or wording about the family (keep docs about
// "a five-year-old", not "the five-year-old"). Uses your gh/git login.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.SOURCE_REPO ?? 'https://github.com/jdeast/axolotl-academy-source.git';
// The temp clone does not see this repo's own git config, so pass the identity along.
const who = (k) => execFileSync('git', ['config', k], { encoding: 'utf8' }).trim();
const AUTHOR = ['-c', `user.name=${who('user.name')}`, '-c', `user.email=${who('user.email')}`];
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });

const BLOCK = [
  [/[\w.+-]+@(gmail|outlook|hotmail|yahoo|icloud|me|proton(mail)?)\.(com|me)/i, 'an email address'],
  [/sk-ant-|AIza[0-9A-Za-z_-]{30}|ghp_[A-Za-z0-9]{20}|gh[ous]_[A-Za-z0-9]{20}|-----BEGIN [A-Z ]*PRIVATE KEY/, 'a key'],
  [/\bthe (four|five|six|seven|eight|nine|ten)-year-old\b|\b(older|younger|big|little) sister\b|between sisters|\bmy (daughter|son|kids?|girls?)\b|currently \d+ and \d+/i, 'family wording'],
];
const TEXT = /\.(md|ts|tsx|js|mjs|cjs|json|css|html|txt|yml|yaml|xml|java|gradle|properties|svg)$/i;

const work = mkdtempSync(join(tmpdir(), 'aa-source-'));
try {
  run('git', ['clone', '-q', '--depth', '1', pathToFileURL(process.cwd()).href, work]);
  rmSync(join(work, '.git'), { recursive: true, force: true });

  const files = (dir) => readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
  const problems = [];
  for (const f of files(work)) {
    const rel = relative(work, f).replaceAll('\\', '/');
    // Book texts and word lists are third-party or kid-facing prose ("her sister" in Anne of Green Gables is fine).
    if (rel === 'tools/publish-source.mjs' || /^(content\/(books|dictionary|spelling)|public\/library)\//.test(rel) || !TEXT.test(rel)) continue;
    const text = readFileSync(f, 'utf8');
    for (const [re, what] of BLOCK) {
      const m = text.match(re);
      if (m) problems.push(`${rel}: ${what} ("${m[0]}")`);
    }
  }
  if (problems.length) throw new Error(`Not publishing:\n  ${problems.join('\n  ')}`);
  if (process.argv.includes('--dry')) {
    console.log(`Checks passed on ${files(work).length} files; --dry, so nothing pushed.`);
  } else {
    publish();
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

function publish() {
  run('git', ['init', '-q', '-b', 'main'], work);
  run('git', ['add', '-A'], work);
  run('git', [...AUTHOR, 'commit', '-q', '-m', `Source snapshot ${new Date().toISOString().slice(0, 10)}`], work);
  run('git', ['push', '-q', '--force', REPO, 'main'], work);
  console.log(`Published to ${REPO.replace(/\.git$/, '')}`);
}
