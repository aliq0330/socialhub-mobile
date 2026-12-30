/**
 * A row of gifts: every tap on the big button is one more of the same gift to the same person. The phone counts at once, the server is told the number
 * so far a little later and books only what is new, so a lost or repeated request never costs twice (docs/MATCH-TALK.md). Pure: time and network are given.
 */
export interface ComboRow { id: string; to: string; gift: string; price: number; total: number; paid: number }
export type ComboAnswer = { ok: true; value: { total: number; balance: number } } | { ok: false; error: { code: string; message: string } };
export interface ComboTools {
  send(to: string, gift: string, total: number, id: string): Promise<ComboAnswer>;
  /** Something to draw has changed. */
  changed(): void;
  /** Everything is booked and nobody taps any more. */
  done(): void;
  newId(): string;
  later?(run: () => void, ms: number): unknown;
  cancel?(id: unknown): void;
}

/** The ring around the button runs this long after the last tap; then the row is closed. */
export const COMBO_MS = 3000;
/** First word to the server after the first tap, and the pause between two. */
export const FIRST_MS = 350;
export const EVERY_MS = 1200;
const TRIES = 4;
/** The server takes no longer row than this. */
export const COMBO_MOST = 9999;

export class Combo {
  row: ComboRow | null = null;
  error: { code: string; message: string } | null = null;
  /** Taps so far, to start the ring again. */
  taps = 0;
  private rows: ComboRow[] = [];
  private purse = 0;
  private busy = false;
  private tries = 0;
  private closed = false;
  private readonly tools: ComboTools;
  private ends: unknown = null;
  private next: unknown = null;

  constructor(tools: ComboTools) { this.tools = tools; }

  private later(run: () => void, ms: number): unknown { return this.tools.later ? this.tools.later(run, ms) : setTimeout(run, ms); }
  private cancel(id: unknown): void { if (id !== null) { if (this.tools.cancel) this.tools.cancel(id); else clearTimeout(id as ReturnType<typeof setTimeout>); } }

  /** Something is on its way or being tapped: until then the purse here is newer than the one that was fetched. */
  get running(): boolean { return this.row !== null || this.busy || this.rows.some((r) => r.total > r.paid); }

  /** The balance as the server last told it. While a row runs its own answers count. */
  wallet(balance: number): void { if (!this.running) this.purse = balance; }

  /** What is left after everything tapped so far. */
  get coins(): number { return Math.max(0, this.purse - this.rows.reduce((a, r) => a + (r.total - r.paid) * r.price, 0)); }

  /** One more. False when the coins do not reach. */
  tap(to: string, gift: string, price: number): boolean {
    if (this.closed || price > this.coins) return false;
    this.error = null;
    if (!this.row || this.row.to !== to || this.row.gift !== gift) {
      this.row = { id: this.tools.newId(), to, gift, price, total: 0, paid: 0 };
      this.rows.push(this.row);
    }
    if (this.row.total >= COMBO_MOST) return false;
    this.row.total += 1;
    this.taps += 1;
    this.cancel(this.ends);
    this.ends = this.later(() => { this.ends = null; this.row = null; this.tools.changed(); this.flush(); }, COMBO_MS);
    if (this.next === null && !this.busy) this.plan(FIRST_MS);
    this.tools.changed();
    return true;
  }

  private plan(ms: number): void {
    this.cancel(this.next);
    this.next = this.later(() => { this.next = null; this.flush(); }, ms);
  }

  private flush(): void {
    if (this.busy) return;
    const r = this.rows.find((x) => x.total > x.paid);
    if (!r) {
      this.rows = this.rows.filter((x) => x === this.row);
      if (!this.row) this.tools.done();
      return;
    }
    this.busy = true;
    void this.tools.send(r.to, r.gift, r.total, r.id).catch((): ComboAnswer => ({ ok: false, error: { code: 'network', message: '' } })).then((a) => {
      this.busy = false;
      if (a.ok) {
        this.tries = 0;
        r.paid = Math.max(r.paid, a.value.total);
        r.total = Math.max(r.total, r.paid);
        this.purse = a.value.balance;
      } else if (a.error.code === 'network' && this.tries < TRIES) {
        this.tries += 1;
        this.plan(EVERY_MS * this.tries);
        return;
      } else {
        this.tries = 0;
        r.total = r.paid;
        if (this.row === r) { this.row = null; this.cancel(this.ends); this.ends = null; }
        this.error = a.error;
      }
      this.tools.changed();
      if (this.closed) this.flush();
      else this.plan(EVERY_MS);
    });
  }

  /** The room is left: what was tapped is still told to the server. */
  close(): void {
    this.closed = true;
    this.row = null;
    this.cancel(this.ends);
    this.cancel(this.next);
    this.ends = this.next = null;
    this.flush();
  }
}
