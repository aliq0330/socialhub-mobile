/**
 * One phone's socket inside a match. A match keeps its state in memory and beats many times a second, so these sockets do not hibernate.
 * Cloudflare neither sends protocol pings nor tells how much waits to be sent, so a phone counts as slow or gone by its silence: every game
 * makes its phones say something at least every few seconds.
 */
const SLOW_MS = 5000;

export interface Line {
  send(text: string): void;
  close(code: number, reason: string): void;
  /** A number the hubs read as bytes waiting: more than they allow for a picture, less than they drop a phone for. */
  buffered(): number;
  /** Milliseconds since the phone was last heard. */
  silent(): number;
}

export function accept(on: (line: Line) => { message(text: string): void; gone(): void }, protocol?: string): { response: Response; line: Line } {
  const pair = new WebSocketPair();
  const [client, server] = [pair[0], pair[1]];
  let heard = Date.now();
  let over = false;
  server.accept();
  const end = () => {
    if (over) return;
    over = true;
    handler.gone();
  };
  const line: Line = {
    send: (text) => {
      if (over) return;
      try {
        server.send(text);
      } catch {
        end();
      }
    },
    close: (code, reason) => {
      try {
        server.close(code, reason);
      } catch {
        // already closed
      }
      end();
    },
    buffered: () => (Date.now() - heard > SLOW_MS ? 65_000 : 0),
    silent: () => Date.now() - heard,
  };
  const handler = on(line);
  server.addEventListener('message', (e) => {
    heard = Date.now();
    if (!over && typeof e.data === 'string') handler.message(e.data);
  });
  server.addEventListener('close', () => {
    try {
      server.close();
    } catch {
      // already closed
    }
    end();
  });
  server.addEventListener('error', end);
  return { response: new Response(null, { status: 101, webSocket: client, ...(protocol ? { headers: { 'Sec-WebSocket-Protocol': protocol } } : {}) }), line };
}

/** A clock that beats `hz` times a second; after a stall it makes up for at most `most` beats. */
export class Clock {
  private timer: ReturnType<typeof setInterval> | null = null;
  private next = 0;
  private readonly step: number;
  private readonly most: number;
  private readonly beat: () => void;

  constructor(hz: number, most: number, beat: () => void) {
    this.step = 1000 / hz;
    this.most = most;
    this.beat = beat;
  }

  start(): void {
    if (this.timer) return;
    this.next = Date.now();
    this.timer = setInterval(() => this.wake(), 5);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private wake(): void {
    const now = Date.now();
    for (let n = 0; this.timer && now >= this.next && n < this.most; n += 1) {
      this.beat();
      this.next += this.step;
    }
    if (now - this.next > this.step * this.most * 2) this.next = now;
  }
}
