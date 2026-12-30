import { supabase } from '@/services/supabase/client';

import { mapGameError } from './errors';

export interface QuestionReport { question: string; people: number }

async function call(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
  if (!supabase) throw new Error(mapGameError({ message: 'not_configured' }).message);
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(mapGameError(error).message);
  const refused = (data as { error?: unknown } | null)?.error;
  if (typeof refused === 'string') throw new Error(mapGameError({ message: refused }).message);
  return data;
}

/** "This question is wrong": the Turkish words of the question name it, whatever language it was read in (docs/CHAT-GAMES.md). */
export const reportQuestion = async (question: string): Promise<void> => { await call('game_question_report', { question }); };

/** For the staff: the reported questions, the most often reported first. */
export async function questionReports(): Promise<QuestionReport[]> {
  const rows = await call('admin_question_reports');
  return (Array.isArray(rows) ? rows : []).map((r: { question?: unknown; people?: unknown }) => ({ question: String(r.question ?? ''), people: Number(r.people ?? 0) }));
}
export const questionDone = async (question: string): Promise<void> => { await call('admin_question_done', { question }); };
