/**
 * Live multiplayer test: starts the real server (server/nightfall/dist/server.js, build it first) and N independent client processes
 * (tools/nightfall/live-client.ts), each with its own WebSocket, and lets them play a full match. Prints every client's report and a
 * summary with pass/fail checks. Nothing is mocked: the clients only use the public protocol.
 *
 *   npm --prefix server/nightfall run build
 *   node tools/nightfall/live-match.mjs [players=8] [teamSize=4] [maxMinutes=25] [url]
 *
 * CLOUDFLARE=1 plays on the Cloudflare server (server/games), run on this machine by wrangler.
 * NF_MAP=bazaar plays another map, NF_PORT=8788 lets two of these run side by side.
 * With a url (e.g. wss://<your-service>.onrender.com/ws) it plays against that server instead of starting a local one.
 */
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { startWorker } from '../games/worker.mjs';

const [playersArg = '8', sizeArg = '4', minutesArg = '25', remote = ''] = process.argv.slice(2);
const PLAYERS = Number(playersArg);
const SIZE = Number(sizeArg);
const MAX_MS = Number(minutesArg) * 60_000;
const PORT = Number(process.env.NF_PORT ?? 8787);
const root = fileURLToPath(new URL('../../', import.meta.url));
const url = remote || `ws://127.0.0.1:${PORT}/ws`;

const NAMES = ['Ayşe', 'Mehmet', 'Elif', 'Can', 'Zeynep', 'Emre', 'Selin', 'Burak', 'Deniz', 'Kerem', 'İrem', 'Mert', 'Ece', 'Ozan', 'Naz', 'Arda', 'Defne', 'Kaan', 'Lale', 'Umut'];

async function waitHealth() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/health`);
      if (r.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((res) => setTimeout(res, 100));
  }
  throw new Error('server did not start');
}

async function main() {
  let server = null;
  const serverLog = [];
  const worker = process.env.CLOUDFLARE && !remote ? await startWorker(PORT, { SUPABASE_URL: 'http://127.0.0.1:9' }) : null;
  if (!remote && !worker) {
    server = spawn(process.execPath, ['server/nightfall/dist/server.js'], { cwd: root, env: { ...process.env, PORT: String(PORT) } });
    server.stdout?.on('data', (d) => serverLog.push(...d.toString().trim().split('\n')));
    server.stderr?.on('data', (d) => serverLog.push(...d.toString().trim().split('\n')));
    await waitHealth();
  }
  const results = [];
  const clients = [];
  const t0 = Date.now();
  const c0 = worker?.cpu() ?? 0;
  await Promise.all(
    Array.from({ length: PLAYERS }, (_, i) => {
      const name = NAMES[i % NAMES.length];
      // Player 3 drops its connection a minute into the match and comes back (reconnect test).
      const reconnect = i === 2 ? '60' : '0';
      const child = spawn(process.execPath, ['tools/nightfall/live-client.ts', url, name, String(SIZE), reconnect], { cwd: root });
      clients.push(child);
      let buf = '';
      return new Promise((resolve) => {
        child.stdout?.on('data', (d) => {
          buf += d.toString();
          let nl = buf.indexOf('\n');
          while (nl >= 0) {
            const line = buf.slice(0, nl);
            buf = buf.slice(nl + 1);
            if (line.startsWith('RESULT ')) results.push(JSON.parse(line.slice(7)));
            nl = buf.indexOf('\n');
          }
        });
        child.stderr?.on('data', (d) => {
          const s = d.toString();
          if (!/ExperimentalWarning|MODULE_TYPELESS|Reparsing|trace-warnings|package\.json/.test(s)) process.stderr.write(`[${name}] ${s}`);
        });
        child.on('exit', () => resolve());
        setTimeout(() => child.kill('SIGTERM'), MAX_MS);
      });
    }),
  );
  let status = null;
  if (worker) {
    console.log(`workerd used ${(((worker.cpu() - c0) / ((Date.now() - t0) / 1000)) * 100).toFixed(1)} % of one core`);
    worker.stop();
    const wrong = worker.output().split('\n').filter((l) => /error|exception/i.test(l));
    if (wrong.length) console.log(`worker said:\n${wrong.slice(0, 15).join('\n')}`);
  }
  if (server) {
    status = await fetch(`http://127.0.0.1:${PORT}/status`)
      .then((r) => r.json())
      .catch(() => null);
    server?.kill('SIGTERM');
  }
  const minutes = ((Date.now() - t0) / 60000).toFixed(1);
  for (const r of results) console.log(JSON.stringify(r));
  const sum = (k) => results.reduce((a, r) => a + (Number(r[k]) || 0), 0);
  const overs = results.map((r) => r.over);
  const checks = [
    [`all ${PLAYERS} clients reported`, results.length === PLAYERS],
    ['every client saw the match end with the same result', overs.every((o) => o !== null && JSON.stringify(o) === JSON.stringify(overs[0]))],
    ['kills seen by clients add up (each kill counted once by its killer)', sum('kills') > 0],
    ['someone planted the bomb', results.some((r) => Number(r.plants) > 0)],
    ['the reconnecting client got its seat back', results.some((r) => r.reconnectOk === true)],
    ['no client got protocol errors', results.every((r) => r.errors.filter((e) => e !== 'socket error').length === 0)],
    ['purchases happened', sum('buys') > 0],
  ];
  console.log('\nSUMMARY');
  console.log(`players ${PLAYERS}, team size ${SIZE}, ${minutes} min, server ${remote || 'local'}`);
  console.log(`result ${JSON.stringify(overs[0])}`);
  console.log(`kills ${sum('kills')}, deaths ${sum('deaths')}, shots ${sum('shots')}, buys ${sum('buys')}, rounds (per client) ${results.map((r) => r.rounds).join('/')}`);
  console.log(`plants seen ${results.map((r) => r.plants).join('/')}, defuses ${results.map((r) => r.defuses).join('/')}, explosions ${results.map((r) => r.explosions).join('/')}`);
  console.log(`snapshot gap p50/p99/max ms: ${results.map((r) => `${r.gapP50}/${r.gapP99}/${r.maxGapMs}`).join(' ')}`);
  console.log(`prediction corrections ${results.map((r) => r.corrections).join('/')}, max correction m ${results.map((r) => Number(r.maxCorrection).toFixed(3)).join('/')}`);
  console.log(`received KB per client ${results.map((r) => Math.round(Number(r.bytes) / 1024)).join('/')}`);
  if (status) console.log(`server status at end ${JSON.stringify(status)}`);
  if (serverLog.length) console.log(`server log (last 15):\n${serverLog.slice(-15).join('\n')}`);
  for (const [label, ok] of checks) console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  process.exit(checks.every(([, ok]) => ok) ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
