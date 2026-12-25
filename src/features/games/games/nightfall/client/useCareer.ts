import { useEffect, useRef } from 'react';

import type { NightfallClient } from './net.ts';
import { useNightfallNet } from './net.ts';
import { useNightfallSettings } from './settingsStore.ts';

/** My numbers on this phone: once per finished match between people. Training and matches against computers alone are practice and stay out. */
export function useCareer(client: NightfallClient): void {
  const over = useNightfallNet((s) => s.over);
  const myId = useNightfallNet((s) => s.myId);
  const addMatch = useNightfallSettings((s) => s.addMatch);
  const recorded = useRef<object | null>(null);
  useEffect(() => {
    if (!over || recorded.current === over) return;
    recorded.current = over;
    if (useNightfallNet.getState().match?.mode !== 'room') return;
    const s = client.matchStats;
    const result = over.win === null ? 'draw' : over.win === over.myTeam ? 'win' : 'loss';
    addMatch({ matches: 1, wins: result === 'win' ? 1 : 0, losses: result === 'loss' ? 1 : 0, draws: result === 'draw' ? 1 : 0, kills: s.kills, deaths: s.deaths, assists: s.assists, headshots: s.headshots, damage: s.damage, plants: s.plants, defuses: s.defuses, mvps: over.mvp > 0 && over.mvp === myId ? 1 : 0 });
  }, [over, client, addMatch, myId]);
}
