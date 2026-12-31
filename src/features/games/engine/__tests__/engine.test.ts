import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { GAME_MANIFESTS, GAME_SETTINGS, defaultSettings, sanitizeSettings } from '../catalog.ts';
import { EMPTY_FILTER, FEATURED, featuredGames, filterGames, fold, homeSections } from '../discovery.ts';
import { ROOM_TRANSITIONS, canTransition, isDealt, isOpen, isQuickHall, lobbyState, roomScreen } from '../lifecycle.ts';
import { matchesServer, validateManifest } from '../manifest.ts';
import { compatible, skillFrom, tolerance } from '../matchmaking.ts';
import { mapActResult, mapCatalogEntry, mapChatInvite, mapQueue, mapRoom, mapSnapshot, memoryView, triviaView, wordView } from '../mappers.ts';
import { createGameRegistry } from '../registry.ts';
import { boardSize, cardSide, soloBonus } from '../../games/memory/rules.ts';
import { triviaPoints } from '../../games/trivia/rules.ts';
import { isWellFormed, nextLetter, normalizeWord, precheckWord, wordPoints } from '../../games/word_chain/rules.ts';
import { clockOffset, formatClock, isNewer, msLeft, pollInterval } from '../sync.ts';
import type { CatalogEntry, GameManifest, RoomSnapshot } from '../types.ts';

const base: GameManifest = GAME_MANIFESTS[0]!;

function snapshot(over: Partial<{ status: RoomSnapshot['room']['status']; version: number; sessionId: string; startedAt: string; serverNow: string; noSession: boolean }> = {}): RoomSnapshot {
  return mapSnapshot({
    server_now: over.serverNow ?? '2026-12-10T10:00:00Z',
    room: { id: 'r1', game_id: 'trivia', name: 'Room', visibility: 'public', status: over.status ?? 'waiting', host_id: 'h', min_players: 2, max_players: 4 },
    me: { role: 'player', status: 'joined', is_ready: false },
    participants: [
      { user_id: 'h', role: 'player', is_ready: false, online: true },
      { user_id: 'a', role: 'player', is_ready: true, online: true },
      { user_id: 'b', role: 'player', is_ready: false, online: false },
      { user_id: 's', role: 'spectator', is_ready: false, online: true },
    ],
    session: over.noSession ? null : { id: over.sessionId ?? 's1', status: 'in_progress', version: over.version ?? 1, started_at: over.startedAt ?? '2026-12-10T09:00:00Z', players: [], active: [], scores: {} },
    results: [],
  });
}

describe('game manifests and registry', () => {
  it('accepts the built-in manifests and rejects broken ones with codes', () => {
    for (const m of GAME_MANIFESTS) assert.deepEqual(validateManifest(m), [], m.id);
    assert.deepEqual(validateManifest(null), ['manifest_missing']);
    const bad = validateManifest({ ...base, id: 'Bad Id', version: '1.0', category: 'nope' as never, minPlayers: 5, maxPlayers: 2, platforms: ['tv' as never] });
    for (const code of ['id_invalid', 'version_invalid', 'category_invalid', 'players_range_invalid', 'platforms_invalid']) assert.ok(bad.includes(code), code);
    assert.ok(validateManifest({ ...base, multiplayer: true, minPlayers: 1, maxPlayers: 1 }).includes('multiplayer_needs_two'));
    assert.ok(validateManifest({ ...base, estimatedMinutes: 0 }).includes('duration_invalid'));
  });

  it('matches a manifest with the server row only when id, version and seat range agree', () => {
    assert.ok(matchesServer(base, { id: 'trivia', version: '1.0.0', minPlayers: 2, maxPlayers: 12 }));
    assert.ok(!matchesServer(base, { id: 'trivia', version: '1.1.0', minPlayers: 2, maxPlayers: 12 }));
    assert.ok(!matchesServer(base, { id: 'trivia', version: '1.0.0', minPlayers: 2, maxPlayers: 10 }));
  });

  it('registers, rejects duplicates and invalid manifests, enables and disables', () => {
    const reg = createGameRegistry<string>();
    for (const m of GAME_MANIFESTS) reg.register(m, m.id);
    assert.equal(reg.list().length, 39);
    assert.throws(() => reg.register(base, 'again'), /duplicate_game:trivia/);
    assert.throws(() => reg.register({ ...base, id: 'x y' }, 'bad'), /invalid_manifest/);
    reg.setEnabled('memory', false);
    assert.deepEqual(reg.list().map((g) => g.manifest.id), ['trivia', 'okey', 'word_chain', 'subway', 'racing', 'battleship', 'ludo', 'categories', 'chess', 'backgammon', 'pisti', 'batak', 'vampire', 'sketch', 'pool', 'golf', 'hoops', 'hockey', 'headball', 'korebe', 'bowling', 'colorstorm', 'forbidden', 'starship', 'balloons', 'giantball', 'hideseek', 'estate', 'checkers', 'fourup', 'mangala', 'domino', 'king', 'rummy51', 'bluff', 'dragon', 'dodgeball', 'copsrobbers']);
    assert.equal(reg.get('memory'), undefined, 'a disabled game is not offered');
    assert.equal(reg.has('memory'), false);
    reg.setEnabled('memory', true);
    assert.ok(reg.has('memory'));
    assert.throws(() => reg.setEnabled('nope', true), /unknown_game/);
    assert.deepEqual(reg.byCategory('word').map((g) => g.module), ['word_chain', 'categories']);
    assert.ok(reg.unregister('trivia'));
    assert.ok(!reg.has('trivia'));
  });
});

describe('room lifecycle', () => {
  it('allows only the documented transitions', () => {
    assert.ok(canTransition('waiting', 'in_progress'));
    assert.ok(canTransition('in_progress', 'completed'));
    assert.ok(canTransition('completed', 'waiting'));
    assert.ok(!canTransition('completed', 'in_progress'));
    assert.ok(!canTransition('cancelled', 'waiting'));
    assert.deepEqual(ROOM_TRANSITIONS.expired, []);
    assert.ok(isOpen('waiting') && isOpen('in_progress') && !isOpen('completed'));
  });

  it('computes the lobby: missing seats, who is not ready, whether the host may start', () => {
    const s = snapshot();
    const host = lobbyState(s, 'h');
    assert.equal(host.players, 3);
    assert.deepEqual(host.notReady, ['b']);
    assert.equal(host.missingPlayers, 0);
    assert.equal(host.canStart, false);
    s.participants[2]!.isReady = true;
    assert.equal(lobbyState(s, 'h').canStart, true);
    assert.equal(lobbyState(s, 'a').canStart, false, 'only the host starts');
  });

  it('maps a room status to its screen', () => {
    assert.equal(roomScreen(snapshot({ status: 'waiting' })), 'lobby');
    assert.equal(roomScreen(snapshot({ status: 'in_progress' })), 'playing');
    assert.equal(roomScreen(snapshot({ status: 'completed' })), 'results');
    assert.equal(roomScreen(snapshot({ status: 'expired' })), 'closed');
    assert.deepEqual([{}, null, undefined, { phase: 'play' }].map(isDealt), [false, false, false, true], 'nothing is drawn before the referee has dealt');
  });
});

describe('state sync', () => {
  it('never lets an older snapshot replace a newer one', () => {
    assert.ok(isNewer(snapshot({ version: 3 }), snapshot({ version: 2 })));
    assert.ok(!isNewer(snapshot({ version: 2 }), snapshot({ version: 3 })));
    assert.ok(isNewer(snapshot({ sessionId: 's2', version: 1, startedAt: '2026-12-10T09:30:00Z' }), snapshot({ version: 9 })), 'rematch wins');
    assert.ok(!isNewer(snapshot({ noSession: true }), snapshot({ version: 1 })));
    assert.ok(isNewer(snapshot({ noSession: true, serverNow: '2026-12-10T10:00:05Z' }), snapshot({ noSession: true })));
    assert.ok(isNewer(snapshot(), null));
  });

  it('measures the clock offset and the time left on the server deadline', () => {
    assert.equal(clockOffset('2026-12-10T10:00:00.000Z', Date.parse('2026-12-10T10:00:01.000Z'), Date.parse('2026-12-10T10:00:01.200Z')), 1100);
    assert.equal(clockOffset('garbage', 0, 10), 0);
    const now = Date.parse('2026-12-10T10:00:00Z');
    assert.equal(msLeft('2026-12-10T10:00:10Z', 0, now), 10000);
    assert.equal(msLeft('2026-12-10T10:00:10Z', 2000, now), 12000);
    assert.equal(msLeft('2026-12-10T09:00:00Z', 0, now), 0);
    assert.equal(msLeft(null, 0, now), null);
  });

  it('polls faster during a game and stops when the room is closed', () => {
    assert.equal(pollInterval(null, false), 3000);
    assert.ok(pollInterval(snapshot({ status: 'in_progress' }), false)! < pollInterval(snapshot({ status: 'in_progress' }), true)!);
    assert.equal(pollInterval(snapshot({ status: 'cancelled' }), true), null);
    assert.equal(formatClock(0), '0:00');
    assert.equal(formatClock(65.7), '1:05');
    assert.equal(formatClock(-3), '0:00');
  });
});

describe('game rules (mirrors of the server)', () => {
  it('trivia: 100 + up to 50 for speed, 0 when wrong', () => {
    assert.equal(triviaPoints(true, 0, 15), 150);
    assert.equal(triviaPoints(true, 7500, 15), 125);
    assert.equal(triviaPoints(true, 15000, 15), 100);
    assert.equal(triviaPoints(true, 99999, 15), 100);
    assert.equal(triviaPoints(false, 0, 15), 0);
  });

  it('word chain: Turkish casing, next letter, early checks, points', () => {
    assert.equal(normalizeWord('tr', 'IRMAK'), 'ırmak');
    assert.equal(normalizeWord('tr', 'İstanbul'), 'istanbul');
    assert.equal(normalizeWord('en', 'Hello'), 'hello');
    assert.equal(nextLetter('tr', 'dağ'), 'a');
    assert.equal(nextLetter('tr', 'kalem'), 'm');
    assert.ok(isWellFormed('tr', 'çiçek') && !isWellFormed('en', 'çiçek') && !isWellFormed('tr', 'a') && !isWellFormed('tr', 'ab1'));
    assert.deepEqual(precheckWord('tr', 'Masa', 'm', false, []), { ok: true, word: 'masa' });
    assert.deepEqual(precheckWord('tr', 'kedi', 'm', false, []), { ok: false, code: 'wrong_letter' });
    assert.deepEqual(precheckWord('tr', 'kedi', 'm', true, []), { ok: true, word: 'kedi' });
    assert.deepEqual(precheckWord('tr', 'masa', 'm', false, ['masa']), { ok: false, code: 'word_used' });
    assert.deepEqual(precheckWord('tr', 'm', 'm', false, []), { ok: false, code: 'invalid_word' });
    assert.equal(wordPoints('çiçek'), 5);
  });

  it('memory: board sizes, solo bonus, card size', () => {
    assert.deepEqual(boardSize('easy'), { cols: 4, rows: 3, pairs: 6 });
    assert.deepEqual(boardSize('expert'), { cols: 5, rows: 6, pairs: 15 });
    assert.equal(soloBonus(8, 8), 400);
    assert.equal(soloBonus(8, 20), 280);
    assert.equal(soloBonus(6, 100), 0);
    assert.equal(cardSide(320, 4, 8), 74);
    assert.equal(cardSide(100, 5, 8), 44);
  });

  it('the hall of a quick match: nobody owns it, looked at every five seconds, read without trust', () => {
    const s = snapshot({ noSession: true });
    assert.equal(s.lobby.hall ?? null, null);
    assert.equal(isQuickHall(s), false);
    assert.equal(lobbyState(s, 'h').isHost, true);
    const lobby = mapSnapshot({ lobby: { hall: { kind: 'quick', phase: 'vote', until: '2026-12-31T10:00:15Z', round: 2, options: ['bots', 'more', 'cheat'], figures: 7, votes: { bots: 2, x: 9 }, voted: ['a', 3], mine: 'cheat' } } }).lobby;
    assert.deepEqual(lobby.hall, { kind: 'quick', phase: 'vote', until: '2026-12-31T10:00:15Z', round: 2, options: ['bots', 'more'], figures: 7, votes: { bots: 2, plain: 0, more: 0 }, voted: ['a', ''], mine: null });
    const q = { ...s, lobby };
    assert.equal(isQuickHall(q), true);
    assert.deepEqual([lobbyState(q, 'h').isHost, lobbyState(q, 'h').canStart], [false, false]);
    assert.ok(pollInterval(q, true)! <= 5000, 'the server takes people out after twenty seconds');
  });

  it('matchmaking: tolerance grows with waiting, skill from recent results', () => {
    assert.equal(tolerance(0), 150);
    assert.equal(tolerance(30), 450);
    assert.equal(tolerance(10_000), 2000);
    assert.equal(skillFrom([]), 1000);
    assert.equal(skillFrom(['win', 'win', 'loss', 'draw']), 1025);
    assert.equal(skillFrom(Array(200).fill('loss')), 0 + Math.max(0, 1000 - 25 * 50));
    assert.ok(compatible(1000, 1100, 0) && !compatible(1000, 1300, 0) && compatible(1000, 1300, 20));
  });
});

describe('catalogue, settings and discovery', () => {
  it('fills defaults and clamps settings like the server', () => {
    assert.deepEqual(defaultSettings('trivia'), { category: 'mixed', rounds: 10, seconds: 15 });
    assert.deepEqual(defaultSettings('word_chain'), { lang: 'tr', seconds: 25, lives: 2, max_words: 30 });
    assert.deepEqual(defaultSettings('memory'), { difficulty: 'medium', seconds: 20 });
    assert.deepEqual(sanitizeSettings('trivia', { category: 'nope', rounds: 7, seconds: 99, extra: 1 }), { category: 'mixed', rounds: 10, seconds: 30 });
    assert.deepEqual(sanitizeSettings('memory', { difficulty: 'hard', seconds: 3.4 }), { difficulty: 'hard', seconds: 10 });
    assert.deepEqual(defaultSettings('unknown'), {});
  });

  const entry = (id: string, over: Partial<CatalogEntry> = {}): CatalogEntry => mapCatalogEntry({ id, category: id === 'word_chain' ? 'word' : id, version: '1.0.0', min_players: 2, max_players: 8, estimated_minutes: 6, sort_order: 10, created_at: '2026-09-01T00:00:00Z', ...over });

  it('filters by text (Turkish-insensitive), shelf, players, minutes, friends', () => {
    assert.equal(fold('İSTANBUL Işık'), 'istanbul isik');
    const games = [entry('trivia'), entry('word_chain'), entry('memory', { min_players: 1, max_players: 4, estimated_minutes: 5 })];
    const text = (id: string) => ({ trivia: 'Bilgi Yarışması', word_chain: 'Kelime Zinciri', memory: 'Hafıza' })[id] ?? '';
    assert.deepEqual(filterGames(games, { ...EMPTY_FILTER, search: 'HAFIZA' }, text).map((g) => g.id), ['memory']);
    assert.deepEqual(filterGames(games, { ...EMPTY_FILTER, search: 'yarisma' }, text).map((g) => g.id), ['trivia']);
    assert.deepEqual(filterGames(games, { ...EMPTY_FILTER, players: 1 }, text).map((g) => g.id), ['memory']);
    assert.deepEqual(filterGames(games, { ...EMPTY_FILTER, maxMinutes: 5 }, text).map((g) => g.id), ['memory']);
    assert.deepEqual(filterGames(games, { ...EMPTY_FILTER, shelf: 'party' }, text).map((g) => g.id), ['trivia', 'word_chain', 'memory']);
    assert.deepEqual(filterGames(games, { ...EMPTY_FILTER, friendsOnly: true }, text, new Set(['trivia'])).map((g) => g.id), ['trivia']);
    assert.deepEqual(filterGames(games, { ...EMPTY_FILTER, teamsOnly: true }, text), []);
  });

  it('builds home sections only from server numbers', () => {
    const games = [entry('trivia', { plays_7d: 3, sort_order: 10 }), entry('word_chain', { playing_now: 5, sort_order: 20 }), entry('memory', { min_players: 1, sort_order: 30, my_last_played_at: '2026-12-01T00:00:00Z' })];
    const s = homeSections(games);
    assert.deepEqual(s.popular.map((g) => g.id), ['word_chain', 'trivia']);
    assert.deepEqual(s.recent.map((g) => g.id), ['memory']);
    assert.deepEqual(s.solo.map((g) => g.id), ['memory']);
    assert.deepEqual(s.featured.map((g) => g.id), ['trivia', 'word_chain', 'memory']);
    assert.equal(s.teams.length, 0);
  });

  it('every setting field has sane bounds and a default inside them', () => {
    for (const [id, fields] of Object.entries(GAME_SETTINGS)) {
      for (const f of fields) {
        if (f.kind === 'choice') assert.ok(f.options.includes(f.default as never), `${id}.${f.key}`);
        else assert.ok(f.min <= f.default && f.default <= f.max, `${id}.${f.key}`);
      }
    }
  });
});

describe('mappers (defensive parsing of server JSON)', () => {
  it('turns garbage into safe defaults instead of crashing', () => {
    const s = mapSnapshot(null);
    assert.equal(s.room.status, 'cancelled');
    assert.deepEqual(s.participants, []);
    assert.equal(s.session, null);
    assert.equal(mapQueue(null), null);
    const r = mapActResult({ ok: false, error: 'not_your_turn', state: {} });
    assert.equal(r.ok, false);
    assert.equal(r.error, 'not_your_turn');
  });

  it('parses the game views, hiding nothing that the server did not send', () => {
    const tv = triviaView({ index: 2, total: 10, seconds: 15, question: { tr: 'Soru', en: 'Question' }, choices: [{ tr: 'a', en: 'a' }], answered: ['u1', 5], my_choice: null, correct: null });
    assert.equal(tv.correct, null);
    assert.equal(tv.myChoice, null);
    assert.deepEqual(tv.answered, ['u1']);
    const wv = wordView({ lang: 'xx', words: [{ w: 'masa', by: null }], lives: { u1: '2' } });
    assert.equal(wv.lang, 'tr');
    assert.equal(wv.words[0]!.by, null);
    assert.equal(wv.lives.u1, 2);
    const mv = memoryView({ cols: 4, rows: 3, cards: [{ state: 'down' }, { state: 'up', symbol: 3 }, { state: 'weird' }] });
    assert.deepEqual(mv.cards.map((c) => c.state), ['down', 'up', 'down']);
    assert.equal(mv.cards[0]!.symbol, null);
  });
});

describe('venue tables and chat invites (mappers)', () => {
  it('a room carries its venue link only when the server sent it', () => {
    assert.equal(mapRoom({ id: 'r', venue_room_id: 'v1' }).venueRoomId, 'v1');
    assert.equal(mapRoom({ id: 'r' }).venueRoomId, null);
    assert.equal(mapRoom({ id: 'r', venue_room_id: 42 }).venueRoomId, null);
  });

  it('a chat invite with an unknown or missing state is treated as unavailable (never joinable)', () => {
    assert.equal(mapChatInvite({ message_id: 'm', state: 'hacked' }).state, 'unavailable');
    assert.equal(mapChatInvite(null).state, 'unavailable');
    const c = mapChatInvite({ message_id: 'm', state: 'open', room_id: 'r', game_id: 'memory', room_name: 'Pairs', players: '2', max_players: 4, code: 'ABCDEF' });
    assert.deepEqual([c.state, c.roomId, c.gameId, c.roomName, c.players, c.maxPlayers], ['open', 'r', 'memory', 'Pairs', 2, 4]);
    assert.ok(!('code' in c), 'a join code is never kept even if sent');
  });
});

describe('the Games page', () => {
  it('shows eight games that exist, the most played one first', () => {
    assert.equal(featuredGames(GAME_MANIFESTS).length, FEATURED.length);
    assert.deepEqual(featuredGames(GAME_MANIFESTS).map((g) => g.id), FEATURED);
    assert.equal(featuredGames(GAME_MANIFESTS, 'chess')[0]!.id, 'chess');
    assert.equal(featuredGames(GAME_MANIFESTS, 'chess').length, FEATURED.length);
    assert.equal(featuredGames(GAME_MANIFESTS, 'ludo').filter((g) => g.id === 'ludo').length, 1);
  });
});
