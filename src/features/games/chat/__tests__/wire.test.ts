import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { CHAT_ONLY, notChatOnly } from '../engine/kinds.ts';
import { mapBoard, mapCard, mapPicture, mapTape, moodOf, newerPicture, outcomeOf, pictureSnapshot, ranked, timeLeft, type ChatCard } from '../engine/wire.ts';

const A = 'a1111111-1111-4111-8111-111111111111';
const B = 'b1111111-1111-4111-8111-111111111111';
const C = 'c1111111-1111-4111-8111-111111111111';
const user = (id: string, name: string) => ({ id, username: name.toLowerCase(), display_name: name, avatar_url: null });
const raw = (over: Record<string, unknown> = {}) => ({
  message_id: 'm1', conversation_id: 'c1', game_id: 'hoops', kind: 'solo', status: 'playing', version: 3, in_group: false, max_seats: 2, deadline: '2027-03-08T12:00:00Z', winners: [],
  players: [{ user_id: A, user: user(A, 'Ali'), status: 'done', score: 7 }, { user_id: B, user: user(B, 'Elif'), status: 'waiting', score: null }],
  seated: true, room_id: null, can_play: false, can_join: false, can_watch: false, can_nudge: true, record: { me: 7, other: 5, draws: 1 }, now: '2027-03-08T10:00:00Z', ...over,
});
const play = (version: number, done = false) => ({ players: [A], phase: 'play', round: 1, version, deadline: null, started_at: '2027-03-08T10:00:00Z', scores: { [A]: 4 }, view: { v: version }, done });

describe('games in a chat: what the server says', () => {
  it('a card is read whole, and nothing it does not know breaks it', () => {
    const c = mapCard(raw());
    assert.deepEqual([c.messageId, c.kind, c.status, c.version, c.seats.length], ['m1', 'solo', 'playing', 3, 2]);
    assert.deepEqual(c.record, { me: 7, other: 5, draws: 1 });
    const strange = mapCard({ kind: 'relay', status: 'paused', players: [{ user_id: A, status: 'asleep', score: '9' }, null], winners: [1, A] });
    assert.deepEqual([strange.kind, strange.status, strange.seats[0]!.status, strange.seats[0]!.score, strange.winners], ['solo', 'void', 'waiting', null, [A]]);
    assert.equal(mapCard(null).status, 'void');
  });

  it('a hidden score stays a secret on the phone too', () => {
    const c = mapCard(raw({ players: [{ user_id: A, user: user(A, 'Ali'), status: 'done', score: null, hidden: true }] }));
    assert.equal(c.seats[0]!.score, null);
    assert.equal(c.seats[0]!.hidden, true);
  });

  it('the panel: the games, the champion of the week, and what waits', () => {
    const b = mapBoard({ games: ['hoops', 4], week: [{ user: user(A, 'Ali'), wins: 3 }, { user: null, wins: 2 }], waiting: [{ message_id: 'm1', game_id: 'golf' }, {}] });
    assert.deepEqual([b.games, b.record, b.week.length, b.week[0]!.wins, b.waiting], [['hoops'], null, 1, 3, [{ messageId: 'm1', gameId: 'golf' }]]);
  });

  it('a tape keeps only moves', () => {
    const t = mapTape({ game_id: 'hoops', seed: 's', settings: { racks: 1, moving: 'off', bad: {} }, tape: [{ t: 5, action: { type: 'shoot' } }, { t: 6 }, 7], user_id: A, score: 4 });
    assert.deepEqual([t.tape.moves.length, t.tape.settings, t.userId], [1, { racks: 1, moving: 'off' }, A]);
  });
});

describe('games in a chat: what the card says', () => {
  const card = (over: Record<string, unknown> = {}): ChatCard => mapCard(raw(over));
  it('one word for whose card it is', () => {
    assert.equal(moodOf(card({ can_play: true })), 'myTurn');
    assert.equal(moodOf(card({ status: 'open', can_join: true })), 'join');
    assert.equal(moodOf(card({ status: 'open' })), 'invite');
    assert.equal(moodOf(card()), 'waiting');
    assert.equal(moodOf(card({ status: 'over', can_play: true })), 'over');
    assert.equal(moodOf(card({ status: 'void' })), 'void');
  });
  it('won, lost, a draw, and nothing for who did not play', () => {
    const over = { status: 'over', winners: [A] };
    assert.deepEqual([outcomeOf(card(over), A), outcomeOf(card(over), B), outcomeOf(card(over), C), outcomeOf(card(over), null)], ['win', 'loss', null, null]);
    assert.equal(outcomeOf(card({ status: 'over', winners: [] }), A), 'draw');
    assert.equal(outcomeOf(card(), A), null);
  });
  it('the ranking: the best, then who has played in secret, then the others', () => {
    const seats = [{ user_id: 'x', status: 'waiting' }, { user_id: 'y', status: 'done', hidden: true }, { user_id: 'z', status: 'done', score: 0 }, { user_id: 'w', status: 'done', score: 4 }];
    assert.deepEqual(ranked(card({ players: seats })).map((s) => s.id), ['w', 'z', 'y', 'x']);
  });
  it('the time that is left: hours, minutes, then nothing', () => {
    const now = Date.parse('2027-03-08T10:00:00Z');
    assert.deepEqual(timeLeft('2027-03-09T09:59:00Z', now), { unit: 'hours', count: 23 });
    assert.deepEqual(timeLeft('2027-03-08T10:14:30Z', now), { unit: 'minutes', count: 14 });
    assert.deepEqual(timeLeft('2027-03-08T10:00:20Z', now), { unit: 'minutes', count: 1 });
    assert.equal(timeLeft('2027-03-08T09:00:00Z', now), null);
    assert.equal(timeLeft(null, now), null);
  });
});

describe('games in a chat: the match', () => {
  const picture = (card: number, p: number | null) => mapPicture({ card: raw({ version: card }), play: p === null ? null : play(p) });
  it('an answer that comes late never takes a move back', () => {
    assert.equal(newerPicture(picture(4, 2), picture(3, 5)).play?.version, 5);
    assert.equal(newerPicture(picture(4, 2), picture(3, 5)).card.version, 4);
    assert.equal(newerPicture(picture(5, null), picture(3, 5)).play?.version, 5, 'the board does not disappear');
    assert.equal(newerPicture(picture(3, 6), picture(5, 5)).card.version, 5);
    assert.equal(newerPicture(picture(1, 1), undefined).play?.version, 1);
  });
  it('the game sees an ordinary match', () => {
    const p = mapPicture({ card: raw(), play: play(3, true) });
    const s = pictureSnapshot('m1', 'hoops', { racks: 1 }, p.card.seats[0]!.person!, p.card.seats.map((x) => x.person!), p.play!);
    assert.deepEqual([s.session?.status, s.session?.players.map((x) => x.displayName), s.session?.scores, s.room.settings], ['completed', ['Ali'], { [A]: 4 }, { racks: 1 }]);
  });
});

describe('games that moved into the chats', () => {
  it('stand on no list of the Games page, and their old page says where they are', () => {
    assert.deepEqual([...CHAT_ONLY].sort(), ['golf', 'hockey', 'hoops']);
    assert.deepEqual([{ id: 'golf' }, { id: 'pool' }].filter(notChatOnly).map((g) => g.id), ['pool']);
    const read = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
    for (const f of ['screens/GamesHomeScreen.tsx', 'components/PopularGamesSection.tsx', 'screens/GameGroupScreen.tsx']) assert.match(read(f), /notChatOnly/, f);
    assert.match(read('screens/GameDetailScreen.tsx'), /CHAT_ONLY\.has\(gameId\)/);
    // The machines of the arcade still have them.
    assert.doesNotMatch(read('components/VenueGameTables.tsx'), /notChatOnly/);
  });
});
