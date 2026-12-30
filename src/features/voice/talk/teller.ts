import type { Talk, TalkWord } from './ears.ts';

/**
 * On the games server: tells the voice server (and the database, for what is written) who may talk, when that changes, and now and then (`again`) anyway. A word that did not arrive is sent again; the
 * voice server lets nobody talk in such a game before it has heard one, so a lost word never gives a secret away.
 */
const AGAIN_MS = 60_000;
const RETRY_MS = 1000;
const TRIES = 6;
const NOT_SET_UP_MS = 10 * 60_000;

interface Row { text: string; at: number; busy: boolean; next: TalkWord | null; tries: number }

export class TalkTeller {
  private readonly rows = new Map<string, Row>();
  /** Answers false while the voice server is not set up: then it is left alone for a while. */
  private restUntil = 0;
  private readonly tell: (word: TalkWord) => Promise<boolean>;
  private readonly now: () => number;
  private readonly wait: (ms: number) => Promise<void>;
  private readonly again: number;

  constructor(tell: (word: TalkWord) => Promise<boolean>, now: () => number = Date.now, wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => { setTimeout(r, ms); }), again: number = AGAIN_MS) {
    this.tell = tell;
    this.now = now;
    this.wait = wait;
    this.again = again;
  }

  /** `null` = the match is over; `undefined` = this game does not mind who talks. */
  say(room: string, session: string, talk: Talk | null | undefined): void {
    if (talk === undefined || this.now() < this.restUntil) return;
    const word: TalkWord = { room, session, talk };
    const text = JSON.stringify(talk);
    let row = this.rows.get(session);
    if (row && row.text === text && this.now() - row.at < this.again) return;
    if (!row) { row = { text, at: 0, busy: false, next: null, tries: 0 }; this.rows.set(session, row); }
    Object.assign(row, { text, at: this.now(), next: word, tries: 0 });
    if (!row.busy) void this.work(session, row);
  }

  private async work(session: string, row: Row): Promise<void> {
    row.busy = true;
    while (row.next) {
      const word = row.next;
      row.next = null;
      try {
        if (!(await this.tell(word))) this.restUntil = this.now() + NOT_SET_UP_MS;
        if (word.talk === null && row.next === null) this.rows.delete(session);
      } catch {
        row.tries += 1;
        if (row.tries >= TRIES) break;
        await this.wait(RETRY_MS);
        row.next ??= word;
      }
    }
    row.busy = false;
  }
}
