// Publishes the built app to the public repo that serves it on GitHub Pages.
//
//   npm run deploy
//
// The source repo stays private. The public repo holds only dist/ (code and bundled content; family data never
// leaves the tablet), as a single commit by a generic author, replaced on every deploy. Uses your gh/git login.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = process.env.DEPLOY_REPO ?? 'https://github.com/jdeast/axolotl-academy-app.git';
const AUTHOR = ['-c', 'user.name=axolotl-academy deploy', '-c', 'user.email=deploy@axolotl-academy.invalid'];
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' && cmd.startsWith('np') });

run('npm', ['run', 'check']);
run('npx', ['vite', 'build']);

// Nothing personal goes out: refuse if the build mentions an email address or contains source maps.
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : [join(dir, d.name)]));
for (const f of files('dist')) {
  if (f.endsWith('.map')) throw new Error(`Source map in the build: ${f}`);
  if (/\.(html|js|css|json|webmanifest)$/.test(f) && /[\w.+-]+@(gmail|outlook|yahoo|icloud)\.com/i.test(readFileSync(f, 'utf8'))) {
    throw new Error(`An email address is in ${f}`);
  }
}

const work = mkdtempSync(join(tmpdir(), 'aa-deploy-'));
try {
  cpSync('dist', work, { recursive: true });
  writeFileSync(join(work, '.nojekyll'), '');
  if (!existsSync(join(work, 'index.html'))) throw new Error('dist/index.html missing');
  run('git', ['init', '-q', '-b', 'main'], work);
  run('git', ['add', '-A'], work);
  run('git', [...AUTHOR, 'commit', '-q', '-m', `Deploy ${new Date().toISOString().slice(0, 10)}`], work);
  run('git', ['push', '-q', '--force', REPO, 'main'], work);
  console.log('Deployed. Pages updates in a minute or two.');
} finally {
  rmSync(work, { recursive: true, force: true });
}
