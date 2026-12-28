import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { getEmote } from '@/shared/venue/emotes';

import { addCrewLines, readCrewEmote, type Crew, type CrewEmote, type CrewLine } from '../engine/crews';
import { gameKeys, unwrap } from '../hooks/gameQueries';
import { gamesService } from '../services';

import { useCrewLine } from './crewVoice';

const BUBBLE_MS = 6500;
/** A dance is told again now and then, so that whoever comes later sees it too. */
const AGAIN_MS = 5000;
/** Two emotes are at least this far apart. */
const LEAST_MS = 450;

/** Chat, emotes and dances on the page of a group: what each person says and does right now. */
export function useCrewTalk(crew: Crew | null, me: string | null, chatting: boolean) {
  const client = useQueryClient();
  const live = useCrewLine((s) => s.live);
  const id = crew?.id ?? '';
  const chat = useQuery({
    queryKey: gameKeys.crewChat(id), enabled: !!crew,
    queryFn: async () => {
      const have = client.getQueryData<CrewLine[]>(gameKeys.crewChat(id)) ?? [];
      return addCrewLines(have, unwrap(await gamesService.crewChat(have.at(-1)?.id ?? 0)));
    },
    refetchInterval: live ? 60_000 : 4_000,
  });

  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const after = (ms: number, then: () => void) => { const timer = setTimeout(() => { timers.current.delete(timer); then(); }, ms); timers.current.add(timer); };
  useEffect(() => { const all = timers.current; return () => { all.forEach(clearTimeout); all.clear(); }; }, []);

  /* ---- bubbles */
  const [bubbles, setBubbles] = useState<Record<string, { id: number; text: string }>>({});
  const [unread, setUnread] = useState(0);
  const read = useRef<{ crew: string; last: number } | null>(null);
  useEffect(() => { if (chatting) setUnread(0); }, [chatting]);
  useEffect(() => {
    if (!chat.data) return;
    const last = chat.data.at(-1)?.id ?? 0;
    const before = read.current?.crew === id ? read.current.last : null;
    read.current = { crew: id, last: Math.max(last, before ?? 0) };
    if (before === null) return;
    for (const m of chat.data) {
      if (m.id <= before) continue;
      if (m.userId !== me && !chatting) setUnread((n) => n + 1);
      setBubbles((b) => ({ ...b, [m.userId]: { id: m.id, text: m.body } }));
      after(BUBBLE_MS, () => setBubbles((b) => { if (b[m.userId]?.id !== m.id) return b; const { [m.userId]: _, ...rest } = b; return rest; }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only new lines count
  }, [chat.data]);

  /* ---- emotes and dances */
  const [reactions, setReactions] = useState<Record<string, { id: string; n: number }>>({});
  const [dances, setDances] = useState<Record<string, { id: string; n: number }>>({});
  const show = useRef((_: CrewEmote) => {});
  show.current = ({ u, a, n }) => {
    const def = getEmote(a);
    if (def?.kind === 'reaction') {
      if (reactions[u]?.n === n) return;
      setReactions((r) => ({ ...r, [u]: { id: a, n } }));
      after(def.duration, () => setReactions((r) => { if (r[u]?.n !== n) return r; const { [u]: _, ...rest } = r; return rest; }));
      return;
    }
    if (dances[u]?.n === n) return;
    const stop = () => setDances((d) => { if (def && d[u]?.n !== n) return d; const { [u]: _, ...rest } = d; return rest; });
    if (!def) return stop();
    setDances((d) => ({ ...d, [u]: { id: a, n } }));
    if (!def.loop) after(def.duration, stop);
  };
  const line = useRef<{ send(p: CrewEmote): void; close(): void } | null>(null);
  const known = useRef(crew);
  known.current = crew;
  useEffect(() => {
    if (!id || !me) return;
    line.current = gamesService.crewStage(id, (raw) => { const e = known.current && readCrewEmote(raw, known.current, me); if (e) show.current(e); });
    return () => { line.current?.close(); line.current = null; setDances({}); setReactions({}); };
  }, [id, me]);
  const mine = me ? dances[me] : undefined;
  useEffect(() => {
    if (!mine || !me || !getEmote(mine.id)?.loop) return;
    const timer = setInterval(() => line.current?.send({ u: me, a: mine.id, n: mine.n }), AGAIN_MS);
    return () => clearInterval(timer);
  }, [mine, me]);
  const sent = useRef({ n: Math.floor(Math.random() * 1e6), at: 0 });
  /** The same dance again ends it. */
  const emote = (what: string) => {
    if (!me || Date.now() - sent.current.at < LEAST_MS) return;
    sent.current = { n: sent.current.n + 1, at: Date.now() };
    const e = { u: me, a: mine?.id === what ? '' : what, n: sent.current.n };
    show.current(e);
    line.current?.send(e);
  };

  const say = async (body: string): Promise<string | null> => {
    const r = await gamesService.crewSay(body);
    if (!r.ok) return r.error.message;
    client.setQueryData<CrewLine[]>(gameKeys.crewChat(id), (have) => addCrewLines(have ?? [], [r.value]));
    return null;
  };
  return { lines: chat.data ?? [], unread, bubbles, reactions, dances, emote, say };
}

export type CrewTalk = ReturnType<typeof useCrewTalk>;
