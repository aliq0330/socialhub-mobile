import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, usePathname } from 'expo-router';
import { useEffect, useMemo } from 'react';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useIsModuleAvailable } from '@/core/modules';
import { DEMO_USER_ID, useCurrentUserId } from '@/features/account/public';
import { useVoice, VoiceDockView } from '@/features/voice';

import { addCrewLines, type Crew, type CrewLine } from '../engine/crews';
import { gameKeys, unwrap } from '../hooks/gameQueries';
import { personName } from '../labels';
import { gamesService } from '../services';

import { useCrewLine } from './crewVoice';

/** Asked this often only while one is in a group; its news come by themselves, this is what is left when they do not. */
const GLANCE_MS = 20_000;

/**
 * My group everywhere in the app (docs/GAME-GROUPS.md): its voice goes on while one looks at other pages, gives way to the voice of a game or a venue
 * and comes back afterwards. Drawn once, at the root.
 */
export function CrewRuntime() {
  const me = useCurrentUserId();
  const games = useIsModuleAvailable('games');
  const enabled = games && !!me && me !== DEMO_USER_ID && gamesService.source !== 'unavailable';
  const glance = useQuery({
    queryKey: gameKeys.crewGlance(), queryFn: async () => unwrap(await gamesService.crewGlance()), enabled, retry: false, staleTime: 10_000,
    refetchInterval: (q) => (q.state.data?.crew ? GLANCE_MS : false),
  });
  const crew = enabled ? glance.data?.crew : null;
  return crew && me ? <Joined key={crew.id} crew={crew} me={me} /> : null;
}

function Joined({ crew, me }: { crew: Crew; me: string }) {
  const t = useT();
  const client = useQueryClient();
  const available = useIsModuleAvailable('voice');
  const onItsPage = usePathname() === ROUTES.gameGroup();
  const faces = useMemo(() => crew.members.map((m) => ({ id: m.userId, name: personName(m.user), avatarUrl: m.user?.avatarUrl })), [crew.members]);
  const who = crew.members.map((m) => m.userId).join();
  const voice = useVoice({ kind: 'crew', id: crew.id, here: available, others: crew.members.length > 1, stamp: who });

  useEffect(() => {
    const close = gamesService.crewLive(crew.id, {
      line: (l) => client.setQueryData<CrewLine[]>(gameKeys.crewChat(crew.id), (have) => (have ? addCrewLines(have, [l]) : have)),
      changed: () => { void client.invalidateQueries({ queryKey: gameKeys.crewGlance() }); void client.invalidateQueries({ queryKey: gameKeys.crew() }); },
      status: (live) => {
        useCrewLine.setState({ live });
        // what was said while the line was away
        if (live) void client.invalidateQueries({ queryKey: gameKeys.crewChat(crew.id) });
      },
    });
    return () => { close(); useCrewLine.setState({ live: false }); };
  }, [crew.id, client]);

  const { state, setMic, setDeaf, mute } = voice;
  useEffect(() => { useCrewLine.setState({ voice: { state, setMic, setDeaf, mute } }); }, [state, setMic, setDeaf, mute]);
  useEffect(() => () => useCrewLine.setState({ voice: null }), []);

  // the group's own page has the microphone among its buttons
  if (onItsPage) return null;
  return <VoiceDockView voice={voice} me={me} faces={faces} title={t('games.group.voice')} action={{ label: t('games.group.open'), onPress: () => router.push(ROUTES.gameGroup()) }} />;
}
