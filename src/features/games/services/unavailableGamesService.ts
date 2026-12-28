import { fail } from '../../../shared/utils/result.ts';
import { notConfigured } from './errors.ts';
import type { GamesService } from './gamesService.ts';

const no = <T,>() => {
  const e = notConfigured();
  return Promise.resolve(fail<T>(e.code, e.message));
};

/** Used when the app has no backend configured: every call says so. Never returns made-up games or scores. */
export const unavailableGamesService: GamesService = {
  source: 'unavailable',
  catalog: () => no(),
  listRooms: () => no(),
  myRooms: () => no(),
  friendsPlaying: () => no(),
  createRoom: () => no(),
  joinRoom: () => no(),
  joinByCode: () => no(),
  leaveRoom: () => no(),
  setReady: () => no(),
  kick: () => no(),
  updateRoom: () => no(),
  start: () => no(),
  rematch: () => no(),
  transferHost: () => no(),
  state: () => no(),
  act: () => no(),
  referee: () => no(),
  table: () => null,
  invite: () => no(),
  myInvites: () => no(),
  respondInvite: () => no(),
  queueJoin: () => no(),
  queueStatus: () => no(),
  crew: () => no(),
  crewDo: () => no(),
  crewInvite: () => no(),
  crewGlance: () => no(),
  crewAvatars: () => no(),
  crewChat: () => no(),
  crewSay: () => no(),
  crewLive: () => () => undefined,
  crewStage: () => null,
  queueLeave: () => no(),
  chipsMe: () => no(),
  chipsFree: () => no(),
  chipsRoom: () => no(),
  chipsMatch: () => no(),
  lobby: () => null,
  roomChat: () => no(),
  say: () => no(),
  matchWait: () => no(),
  leaderboard: () => no(),
  history: () => no(),
  together: () => no(),
  togetherMatches: () => no(),
  bondsAfter: () => no(),
  myReward: () => no(),
  venueRooms: () => no(),
  createVenueRoom: () => no(),
  joinVenueRoom: () => no(),
  shareToChat: () => no(),
  chatInvite: () => no(),
  joinFromChat: () => no(),
  submitSubway: () => no(),
  subwayLeaderboard: () => no(),
  subwayGhosts: () => ({ send: () => undefined, close: () => undefined }),
  submitRacing: () => no(),
  racingLeaderboard: () => no(),
  racingHistory: () => no(),
  racingSetCar: () => no(),
  racingGhosts: () => ({ send: () => undefined, close: () => undefined }),
  drawing: () => ({ send: () => undefined, close: () => undefined }),
  subscribeRoom: (_roomId, handlers) => {
    handlers.onStatus('closed');
    return () => undefined;
  },
};
