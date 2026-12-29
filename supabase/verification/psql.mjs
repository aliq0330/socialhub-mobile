// Connections to a LOCAL throwaway Postgres for the verification scripts and tools/games/table-live.mjs.
import { spawn } from 'node:child_process';

/** One database connection (a psql process that stays open), used like a connection of the API server's pool. */
export class Session {
  constructor(args) {
    this.p = spawn('psql', [...args, '-qAt', '-v', 'VERBOSITY=terse'], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.buf = '';
    this.err = '';
    this.wait = null;
    this.queue = Promise.resolve();
    this.p.stdout.on('data', (d) => { this.buf += d; this.poll(); });
    this.p.stderr.on('data', (d) => { this.err += d; this.poll(); });
  }
  poll() {
    const end = this.buf.indexOf('\n~~end~~\n');
    // Errors arrive on a pipe of their own, sometimes later than the answer: both must have ended.
    const errEnd = this.err.indexOf('~~end~~\n');
    if (end < 0 || errEnd < 0 || !this.wait) return;
    const out = this.buf.slice(0, end).trim();
    this.buf = this.buf.slice(end + 9);
    const err = this.err.slice(0, errEnd);
    this.err = this.err.slice(errEnd + 8);
    const done = this.wait;
    this.wait = null;
    done({ out, err });
  }
  sql(text) {
    const run = () => new Promise((resolve) => { this.wait = resolve; this.p.stdin.write(`${text}\n\\echo\n\\echo ~~end~~\n\\warn ~~end~~\n`); });
    const r = this.queue.then(run);
    this.queue = r.catch(() => {});
    return r;
  }
  close() { this.p.stdin.end('\\q\n'); }
}
export const lit = (v) => (v === null || v === undefined ? 'null' : `$q$${typeof v === 'object' ? JSON.stringify(v) : String(v)}$q$`);
export const errCode = (err) => /ERROR:\s+(.*)/.exec(err)?.[1]?.trim() ?? null;
