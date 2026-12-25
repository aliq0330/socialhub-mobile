/**
 * "Only if it changed" (docs/DATA-USE.md): some functions of the database take the hash of the answer the phone has and say `{same: true}`
 * instead of sending it again. This keeps the last answers and looks like the plain client to whoever asks. The hash is made from the
 * answer itself, so the same hash can only mean the same answer, whoever is signed in.
 */
interface Answer {
  data: unknown;
  error: unknown;
}
interface Client {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<Answer>;
}

/** A phone keeps this many answers; the oldest go first. */
const KEPT = 40;

export class SeenAnswers {
  private readonly known = new Map<string, { hash: string; value: unknown }>();
  /** Functions this database does not have yet: the old one is used at once from then on. */
  private readonly absent = new Set<string>();

  async ask(client: Client, name: string, args: Record<string, unknown>, old: { name: string; args?: Record<string, unknown> }): Promise<Answer> {
    if (this.absent.has(name)) return client.rpc(old.name, old.args);
    const key = `${name}:${JSON.stringify(args)}`;
    const before = this.known.get(key);
    const { data, error } = await client.rpc(name, { ...args, seen: before?.hash ?? null });
    if (error) {
      const code = (error as { code?: unknown }).code;
      if (code !== 'PGRST202' && code !== '42883') return { data, error };
      this.absent.add(name);
      return client.rpc(old.name, old.args);
    }
    const answer = (data ?? {}) as { same?: unknown; hash?: unknown; value?: unknown };
    if (answer.same === true && before) {
      this.keep(key, before);
      return { data: before.value, error: null };
    }
    if (typeof answer.hash === 'string') this.keep(key, { hash: answer.hash, value: answer.value });
    return { data: answer.value ?? null, error: null };
  }

  private keep(key: string, entry: { hash: string; value: unknown }): void {
    this.known.delete(key);
    this.known.set(key, entry);
    if (this.known.size > KEPT) this.known.delete(this.known.keys().next().value!);
  }
}

export const seenAnswers = new SeenAnswers();
