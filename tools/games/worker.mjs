/** Runs the games Worker (server/games) on this machine for the live tools, with the processor time of the real runtime (workerd) under it. */
import { execFileSync, execSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER = (name) => fileURLToPath(new URL(`../../server/${name}/`, import.meta.url));

/** `keep`: a folder for what the objects store, so that a second start finds it again (a restart of the server); it stays. `server`: another folder of `server/`. */
export async function startWorker(port, vars = {}, keep = null, server = 'games') {
  const DIR = SERVER(server);
  // A built copy: a file saved meanwhile must not restart the server under a running match.
  const built = mkdtempSync(path.join(DIR, '.wrangler-live-'));
  // Outside the watched folder, or every write restarts the server.
  const state = keep ?? mkdtempSync(path.join(tmpdir(), 'worker-state-'));
  execFileSync('npx', ['wrangler', 'deploy', '--dry-run', '--outdir', built], { cwd: DIR, stdio: 'ignore' });
  const child = spawn('npx', ['wrangler', 'dev', path.join(built, 'index.js'), '--no-bundle', '--persist-to', state, '--port', String(port), '--ip', '127.0.0.1', '--inspector-port', String(port + 1000), ...Object.entries(vars).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { cwd: DIR, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let output = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { output += d; });
  for (let i = 0; ; i += 1) {
    if (await fetch(`http://127.0.0.1:${port}/health`).then((r) => r.ok, () => false)) break;
    if (i > 200) throw new Error(`the Worker did not start:\n${output}`);
    await new Promise((r) => setTimeout(r, 200));
  }
  const family = () => {
    const parent = new Map(readdirSync('/proc').filter((p) => /^\d+$/.test(p)).flatMap((p) => { try { return [[p, readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' ')[1]]]; } catch { return []; } }));
    const mine = (p) => { for (let at = p; at && at !== '0'; at = parent.get(at)) if (at === String(child.pid)) return true; return false; };
    return [...parent.keys()].filter(mine).filter((p) => { try { return readFileSync(`/proc/${p}/comm`, 'utf8').startsWith('workerd'); } catch { return false; } });
  };
  const hz = Number(execSync('getconf CLK_TCK'));
  return {
    /** Seconds of processor time the runtime has used. */
    cpu: () => family().reduce((a, p) => { const f = readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' '); return a + (Number(f[11]) + Number(f[12])) / hz; }, 0),
    output: () => output,
    stop: () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* gone */ } for (const d of keep ? [built] : [built, state]) try { rmSync(d, { recursive: true, force: true }); } catch { /* still being written: a temporary folder */ } },
  };
}
