import type { SupabaseClient } from '@supabase/supabase-js';

import type { Mark } from '../engine/marks.ts';
import { readBug, readPage } from '../engine/read.ts';
import type { BugInfo, BugPage, BugReason, BugRow, BugStatus } from '../engine/types.ts';

export const BUCKET = 'bug-reports';
export interface BugReport { id: string; reason: BugReason; note: string; picture: { uri: string; mime: string } | null; marks: readonly Mark[]; info: BugInfo }

export interface BugDeps {
  client: Pick<SupabaseClient, 'rpc' | 'auth' | 'storage'>;
  supabaseUrl: string;
  anonKey: string;
  transport(request: { url: string; headers: Record<string, string>; file: { uri: string; mimeType: string } }): Promise<{ status: number; body: string }>;
}

/** An error that carries the server's own word (`rate_limited`, `forbidden` ...) as its message. */
const refuse = (code: string): Error => Object.assign(new Error(code), { code });

/** Sends a report; lists and changes them for the staff. The picture goes to a private place only the staff can read; everything else is checked by the database. */
export class BugService {
  private readonly deps: BugDeps;
  constructor(deps: BugDeps) {
    this.deps = deps;
  }

  private async call(name: string, args?: Record<string, unknown>): Promise<unknown> {
    const { data, error } = await this.deps.client.rpc(name, args);
    if (error) throw error;
    const said = (data as { error?: unknown } | null)?.error;
    if (typeof said === 'string') throw refuse(said);
    return data;
  }

  /** Trying again after a lost answer sends nothing twice: the id names the picture and the report. */
  async send(report: BugReport): Promise<void> {
    const session = (await this.deps.client.auth.getSession()).data.session;
    if (!session) throw refuse('not_signed_in');
    let image: string | null = null;
    if (report.picture) {
      image = `${session.user.id}/${report.id}.${report.picture.mime === 'image/png' ? 'png' : 'jpg'}`;
      const { status, body } = await this.deps.transport({
        url: `${this.deps.supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/${BUCKET}/${image}`,
        headers: { apikey: this.deps.anonKey, Authorization: `Bearer ${session.access_token}`, 'x-upsert': 'false' },
        file: { uri: report.picture.uri, mimeType: report.picture.mime },
      });
      const there = status === 409 || /duplicate|already exists/i.test(body);
      if (status === 0) throw new TypeError('Network request failed'); // i18n-ignore: the words by which netError.ts knows it
      if (!there && (status < 200 || status >= 300)) throw refuse('upload_failed');
    }
    await this.call('submit_bug', {
      p_id: report.id, p_reason: report.reason, p_note: report.note.trim() || null, p_image: image, p_marks: image ? report.marks : [], p_info: report.info,
    });
  }

  async list(status: BugStatus | null, before: string | null, lim: number): Promise<BugPage> {
    return readPage(await this.call('admin_bugs', { p_status: status, p_before: before, p_lim: lim }));
  }
  async one(id: string): Promise<BugRow> {
    return readBug(await this.call('admin_bug', { p_id: id }));
  }
  async set(id: string, status: BugStatus): Promise<void> {
    await this.call('admin_set_bug', { p_id: id, p_status: status });
  }
  async addresses(paths: readonly string[]): Promise<Record<string, string>> {
    if (paths.length === 0) return {};
    const { data, error } = await this.deps.client.storage.from(BUCKET).createSignedUrls([...paths], 3600);
    if (error) throw error;
    return Object.fromEntries((data ?? []).flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
  }
}
