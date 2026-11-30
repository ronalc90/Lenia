// Runs the Gremlin's black-box tests (adversarial QA of v0.028) against a local production build: each test is
// a plain Node script that prints PASS (exit 0), FAIL (exit 1) or INCONCLUSIVE (exit 2, the simulation's chance
// gave it nothing to check). Exits 1 when any test fails.
//
// Usage: node tests/e2e/gremlin/run.mjs [--dist <dir>] [--jobs 2] [--slow] [--shots <dir>] [NN …]
//   --dist   the build to serve (default dist/, from `npm run build`); --url plays a deployed site instead
//   --slow   also runs the tests that play 7–8 sessions (14, 15: 15–20 min each on software GL)
//   NN       only these tests, by number (e.g. 02 07)
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, freePort, startPreview } from '../vite-server.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const valued = new Set(['--dist', '--jobs', '--shots', '--url']);
const picked = args.filter((a, i) => !a.startsWith('--') && !valued.has(args[i - 1]));
/** Tests that play many sessions: only with --slow (or when picked by number). */
const SLOW = new Set(['14', '15']);
const jobs = Math.max(1, Number(opt('--jobs', '2')));
/** Wall-time cap of one test: a software-GL session takes 45–100 s, the slow ones play 8 of them. */
const capMs = (num) => (SLOW.has(num) ? 40 : 15) * 60_000;

const all = readdirSync(HERE).filter((f) => /^\d\d-.*\.mjs$/.test(f)).sort();
const tests = all.filter((f) => {
  const num = f.slice(0, 2);
  return picked.length ? picked.includes(num) : !SLOW.has(num) || args.includes('--slow');
});

let url = opt('--url', '');
let server = null;
if (!url) {
  const port = await freePort();
  server = await startPreview(opt('--dist', path.join(ROOT, 'dist')), port, { timeoutMs: 60000 });
  url = `http://localhost:${port}/`;
}
const env = { ...process.env, BIOLUMA_URL: url, ...(opt('--shots', '') ? { GREMLIN_SHOTS: opt('--shots', '') } : {}) };

function runOne(file) {
  return new Promise((done) => {
    const t0 = Date.now();
    const child = spawn(process.execPath, [path.join(HERE, file)], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill('SIGKILL'), capMs(file.slice(0, 2)));
    child.on('close', (code) => {
      clearTimeout(timer);
      const said = out.trim().split('\n').filter((l) => /^(PASS|FAIL|INCONCLUSIVE)/.test(l)).pop();
      // Exit 1 without its «FAIL: …» line is the script crashing (a wait that timed out), not the bug: say so.
      const verdict = code === 0 ? 'PASS' : code === 2 ? 'INCONCLUSIVE' : code === 1 && said?.startsWith('FAIL') ? 'FAIL' : `ERROR (${code ?? 'killed'})`;
      const line = said ?? (out.match(/^\w*Error[^\n]*/m)?.[0] ?? out.trim().split('\n').slice(-3).join(' | '));
      console.log(`${verdict.padEnd(12)} ${file} (${Math.round((Date.now() - t0) / 1000)} s) ${line}`);
      done(verdict);
    });
  });
}

const queue = [...tests];
const verdicts = [];
await Promise.all(
  Array.from({ length: Math.min(jobs, queue.length) }, async () => {
    while (queue.length) verdicts.push(await runOne(queue.shift()));
  }),
);
server?.stop();
const bad = verdicts.filter((v) => v !== 'PASS' && v !== 'INCONCLUSIVE').length;
console.log(`GREMLIN: ${verdicts.length - bad}/${verdicts.length} without a failure${bad ? ` — ${bad} failing` : ''}`);
process.exit(bad ? 1 : 0);
