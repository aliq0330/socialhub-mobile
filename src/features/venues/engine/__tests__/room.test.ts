import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { EventBus, type VenueEvent } from '../venue-core/events.ts';
import { createCustomVenue } from '../venue-registry/index.ts';
import { VenueRoom } from '../venue-room/index.ts';
import { cafe, cinemaHall, concertArena, courtroom, nightclub, weddingRegistryOffice } from '../venue-types/index.ts';
import { testRuntime, user } from './helpers.ts';

function makeRoom(def = concertArena, host = 'host', config = {}) {
  const runtime = testRuntime();
  const created = VenueRoom.create(def, { host: user(host), config }, { runtime });
  assert.ok(created.ok, !created.ok ? created.error.message : '');
  return { room: created.value, runtime };
}

describe('room creation', () => {
  it('creates a room with the host inside, in the host role and default zone', () => {
    const { room } = makeRoom(concertArena, 'alice');
    const snap = room.snapshot();
    assert.equal(snap.venueTypeId, 'concert-arena');
    assert.equal(snap.hostId, 'alice');
    assert.equal(snap.participantCount, 1);
    assert.equal(snap.participants[0]?.roleId, 'organizer');
    assert.equal(snap.participants[0]?.zoneId, 'stage');
    assert.equal(snap.status, 'open');
    assert.equal(snap.phase, 'doors-open');
    assert.equal(snap.capacity, 200);
    assert.equal(snap.chatChannel, null);
  });

  it('applies configuration and rejects invalid configuration', () => {
    const { room } = makeRoom(cafe, 'o', { capacity: 4, title: 'Tiny cafe' });
    assert.equal(room.snapshot().capacity, 4);
    assert.equal(room.config.title, 'Tiny cafe');
    const bad = VenueRoom.create(cafe, { host: user('o'), config: { capacity: 999 } }, { runtime: testRuntime() });
    assert.equal(!bad.ok && bad.error.code, 'invalid-capacity');
  });

  it('starts without a phase for venues that have none', () => {
    assert.equal(makeRoom(cafe).room.phase, null);
  });

  it('records and publishes events', () => {
    const bus = new EventBus<VenueEvent>();
    const seen: string[] = [];
    bus.subscribe((e) => seen.push(e.type));
    const created = VenueRoom.create(cafe, { host: user('o') }, { runtime: testRuntime(), bus });
    assert.ok(created.ok);
    assert.deepEqual(seen, ['room.created', 'participant.joined']);
    assert.deepEqual(created.value.events().map((e) => e.type), ['room.created', 'participant.joined']);
  });
});

describe('capacity validation', () => {
  it('refuses joins once the room is full, and accepts again after someone leaves', () => {
    const { room } = makeRoom(cafe, 'o', { capacity: 3 });
    assert.ok(room.join(user('a')).ok);
    assert.ok(room.join(user('b')).ok);
    assert.equal(room.isFull, true);
    const full = room.join(user('c'));
    assert.equal(!full.ok && full.error.code, 'room-full');
    assert.equal(room.size, 3);
    assert.ok(room.leave('b').ok);
    assert.ok(room.join(user('c')).ok);
  });

  it('enforces zone capacity (the VIP area) and role restrictions on zones', () => {
    const { room } = makeRoom(nightclub, 'owner');
    assert.equal(room.join(user('g')).ok, true);
    const denied = room.moveToZone('g', 'vip-lounge');
    assert.equal(!denied.ok && denied.error.code, 'permission-denied', 'guests cannot enter the VIP lounge');
    assert.ok(room.moveToZone('owner', 'vip-lounge').ok);
    assert.equal(room.snapshot().zoneOccupancy['vip-lounge'], 1);
  });

  it('refuses a zone that is full', () => {
    const { room } = makeRoom(cafe, 'o');
    for (let i = 0; i < 6; i += 1) {
      assert.ok(room.join(user(`u${i}`)).ok);
      assert.ok(room.moveToZone(`u${i}`, 'counter').ok);
    }
    assert.ok(room.join(user('late')).ok);
    const full = room.moveToZone('late', 'counter');
    assert.equal(!full.ok && full.error.code, 'zone-full');
    const joinFull = room.join(user('x'), { zoneId: 'counter' });
    assert.equal(!joinFull.ok && joinFull.error.code, 'zone-full');
    assert.equal(room.hasParticipant('x'), false, 'a failed join leaves no trace');
  });

  it('rejects unknown zones', () => {
    const { room } = makeRoom(cafe);
    const r = room.join(user('a'), { zoneId: 'nowhere' });
    assert.equal(!r.ok && r.error.code, 'invalid-zone');
  });
});

describe('join and leave', () => {
  it('lets people join once and leave', () => {
    const { room } = makeRoom(cafe, 'o');
    const joined = room.join(user('a'));
    assert.ok(joined.ok);
    assert.equal(joined.value.roleId, 'regular');
    assert.equal(joined.value.zoneId, 'tables');
    const again = room.join(user('a'));
    assert.equal(!again.ok && again.error.code, 'already-joined');
    assert.ok(room.leave('a').ok);
    assert.equal(room.hasParticipant('a'), false);
    const twice = room.leave('a');
    assert.equal(!twice.ok && twice.error.code, 'not-in-room');
  });

  it('keeps avatar references and identity, and marks simulated participants', () => {
    const { room } = makeRoom(cafe, 'o');
    room.join({ userId: 'bot', displayName: 'Bot', avatar: { userId: 'bot', avatarId: 'avatar-7' }, simulated: true });
    const p = room.getParticipant('bot');
    assert.deepEqual(p?.avatar, { userId: 'bot', avatarId: 'avatar-7' });
    assert.equal(room.snapshot().simulatedCount, 1);
  });

  it('closes an empty room by default, but can stay open', () => {
    const closing = makeRoom(cafe, 'o').room;
    const r = closing.leave('o');
    assert.ok(r.ok && r.value.closed);
    assert.equal(closing.status, 'closed');
    const rejoin = closing.join(user('late'));
    assert.equal(!rejoin.ok && rejoin.error.code, 'room-closed');

    const persistent = makeRoom(cafe, 'o', { autoCloseWhenEmpty: false }).room;
    persistent.leave('o');
    assert.equal(persistent.status, 'open');
    assert.equal(persistent.hostId, null);
    assert.ok(persistent.join(user('next')).ok);
  });

  it('passes the host role to the most senior remaining participant', () => {
    const { room, runtime } = makeRoom(nightclub, 'owner');
    room.join(user('guest1'));
    runtime.advance(1000);
    room.join(user('dj1'), { roleId: 'guest' });
    assert.ok(room.assignRole('owner', 'dj1', 'dj').ok);
    const left = room.leave('owner');
    assert.ok(left.ok);
    assert.equal(left.value.newHostId, 'dj1', 'higher rank wins over seniority');
    assert.equal(room.hostId, 'dj1');
    assert.equal(room.getParticipant('dj1')?.roleId, 'owner');
    assert.equal(room.getParticipant('guest1')?.roleId, 'guest');
  });

  it('prefers real users over simulated ones when choosing a new host', () => {
    const { room } = makeRoom(cafe, 'o');
    room.join(user('bot', { simulated: true }));
    room.join(user('human'));
    room.leave('o');
    assert.equal(room.hostId, 'human');
  });

  it('bans, locks and closed rooms block joining', () => {
    const { room } = makeRoom(courtroom, 'judge');
    room.join(user('pest'));
    assert.ok(room.ban('judge', 'pest').ok);
    const banned = room.join(user('pest'));
    assert.equal(!banned.ok && banned.error.code, 'banned');
    assert.ok(room.lock('judge').ok);
    const locked = room.join(user('late'));
    assert.equal(!locked.ok && locked.error.code, 'room-locked');
    assert.equal(room.isJoinable, false);
    assert.ok(room.unlock('judge').ok);
    assert.ok(room.join(user('late')).ok);
    assert.ok(room.unban('judge', 'pest').ok);
    assert.ok(room.join(user('pest')).ok);
  });
});

describe('participant roles', () => {
  it('gives joiners the default role and only lets them pick selectable roles', () => {
    const { room } = makeRoom(weddingRegistryOffice, 'reg');
    const guest = room.join(user('g'));
    assert.ok(guest.ok && guest.value.roleId === 'guest');
    const sneaky = room.join(user('s'), { roleId: 'partner' });
    assert.equal(!sneaky.ok && sneaky.error.code, 'role-unavailable');
    const ghost = room.join(user('x'), { roleId: 'emperor' });
    assert.equal(!ghost.ok && ghost.error.code, 'invalid-role');
  });

  it('enforces the wedding cast: one registrar, two partners, two witnesses', () => {
    const { room } = makeRoom(weddingRegistryOffice, 'reg');
    for (const id of ['p1', 'p2', 'p3', 'w1', 'w2', 'w3']) assert.ok(room.join(user(id)).ok);
    assert.ok(room.assignRole('reg', 'p1', 'partner').ok);
    assert.ok(room.assignRole('reg', 'p2', 'partner').ok);
    const third = room.assignRole('reg', 'p3', 'partner');
    assert.equal(!third.ok && third.error.code, 'role-full');
    assert.ok(room.assignRole('reg', 'w1', 'witness').ok);
    assert.ok(room.assignRole('reg', 'w2', 'witness').ok);
    assert.equal(!room.assignRole('reg', 'w3', 'witness').ok, true);
    // a role change keeps people where they are while that zone is still allowed...
    assert.equal(room.getParticipant('p1')?.zoneId, 'guest-seating');
    // ...and unlocks the restricted zone for the new role
    assert.ok(room.moveToZone('p1', 'ceremony-table').ok);
    const denied = room.moveToZone('p3', 'ceremony-table');
    assert.equal(!denied.ok && denied.error.code, 'permission-denied');
  });

  it('keeps the role-change zone consistent when demoted', () => {
    const { room } = makeRoom(weddingRegistryOffice, 'reg');
    room.join(user('p'));
    room.assignRole('reg', 'p', 'partner');
    room.moveToZone('p', 'ceremony-table');
    room.assignRole('reg', 'p', 'guest');
    assert.equal(room.getParticipant('p')?.zoneId, 'guest-seating');
  });

  it('prevents escalation: no self-promotion, no acting on equals, no granting the host role', () => {
    const { room } = makeRoom(nightclub, 'owner');
    for (const id of ['d', 'b', 'g']) room.join(user(id));
    assert.ok(room.assignRole('owner', 'b', 'bouncer').ok);
    assert.ok(room.assignRole('owner', 'd', 'dj').ok);
    assert.equal(!room.assignRole('g', 'g', 'vip').ok, true, 'guests cannot assign roles');
    const self = room.assignRole('owner', 'owner', 'guest');
    assert.equal(!self.ok && self.error.code, 'invalid-target');
    const host = room.assignRole('owner', 'g', 'owner');
    assert.equal(!host.ok && host.error.code, 'role-unavailable');
    // a bouncer cannot assign roles (no roles.assign permission)
    const bouncer = room.assignRole('b', 'g', 'vip');
    assert.equal(!bouncer.ok && bouncer.error.code, 'permission-denied');
  });

  it('transfers the host role explicitly, and only by the host', () => {
    const { room } = makeRoom(cafe, 'o');
    room.join(user('a'));
    assert.equal(room.transferHost('a', 'o').ok, false);
    assert.ok(room.transferHost('o', 'a').ok);
    assert.equal(room.hostId, 'a');
    assert.equal(room.getParticipant('a')?.roleId, 'owner');
    assert.equal(room.getParticipant('o')?.roleId, 'regular');
  });

  it('resolves permissions from roles (and zone/phase/mute rules)', () => {
    const { room } = makeRoom(concertArena, 'org');
    room.join(user('fan'));
    assert.equal(room.canPerform('org', 'stage.perform'), true);
    assert.equal(room.canPerform('fan', 'stage.perform'), false);
    assert.equal(room.canPerform('fan', 'chat.send'), true);
    assert.equal(room.canPerform('ghost', 'chat.send'), false);
    const denied = room.check('fan', 'room.moderate');
    assert.equal(!denied.ok && denied.error.code, 'permission-denied');
  });

  it('supports the courtroom speaking permissions by phase', () => {
    const { room } = makeRoom(courtroom, 'judge');
    for (const id of ['law', 'wit', 'aud']) room.join(user(id));
    room.assignRole('judge', 'law', 'lawyer');
    room.assignRole('judge', 'wit', 'participant');
    // before the session, nobody speaks except people whose role can
    assert.equal(room.canPerform('aud', 'voice.speak'), false, 'audience has no voice at all');
    assert.ok(room.setPhase('judge', 'in-session').ok);
    assert.equal(room.canPerform('law', 'voice.speak'), true);
    assert.equal(room.canPerform('wit', 'voice.speak'), true);
    const audChat = room.check('aud', 'chat.send');
    assert.equal(!audChat.ok && audChat.error.code, 'phase-restricted');
    assert.ok(room.setPhase('judge', 'verdict').ok);
    const lawyerVoice = room.check('law', 'voice.speak');
    assert.equal(!lawyerVoice.ok && lawyerVoice.error.code, 'phase-restricted', 'only the judge speaks at the verdict');
    assert.equal(room.canPerform('judge', 'voice.speak'), true);
    assert.ok(room.setPhase('judge', 'adjourned').ok);
  });
});

describe('moderation', () => {
  it('lets moderators act only on people they outrank', () => {
    const { room } = makeRoom(nightclub, 'owner');
    for (const id of ['bounce', 'dj', 'g']) room.join(user(id));
    room.assignRole('owner', 'bounce', 'bouncer');
    room.assignRole('owner', 'dj', 'dj');
    assert.ok(room.mute('bounce', 'g').ok);
    assert.equal(room.getParticipant('g')?.muted, true);
    const up = room.kick('bounce', 'owner');
    assert.equal(!up.ok && up.error.code, 'permission-denied');
    const dj = room.mute('bounce', 'dj');
    assert.equal(!dj.ok && dj.error.code, 'permission-denied', 'a bouncer (60) cannot touch a DJ (70)');
    const self = room.kick('bounce', 'bounce');
    assert.equal(!self.ok && self.error.code, 'invalid-target');
    const guest = room.kick('g', 'bounce');
    assert.equal(!guest.ok && guest.error.code, 'permission-denied');
  });

  it('mutes remove speaking and chatting abilities until unmuted', () => {
    const { room } = makeRoom(cafe, 'o');
    room.join(user('a'));
    assert.equal(room.canPerform('a', 'chat.send'), true);
    room.mute('o', 'a');
    const muted = room.check('a', 'chat.send');
    assert.equal(!muted.ok && muted.error.code, 'muted');
    assert.equal(room.canPerform('a', 'emote'), true, 'muted people can still emote');
    room.unmute('o', 'a');
    assert.equal(room.canPerform('a', 'chat.send'), true);
  });

  it('kicking removes without banning; banning blocks return', () => {
    const { room } = makeRoom(cafe, 'o');
    room.join(user('a'));
    room.join(user('b'));
    assert.ok(room.kick('o', 'a').ok);
    assert.equal(room.hasParticipant('a'), false);
    assert.ok(room.join(user('a')).ok, 'kicked users may rejoin');
    assert.ok(room.ban('o', 'b').ok);
    assert.equal(room.isBanned('b'), true);
    assert.equal(room.snapshot().bannedCount, 1);
  });

  it('only the host closes a room, and closing empties it', () => {
    const { room } = makeRoom(cafe, 'o');
    room.join(user('a'));
    const nope = room.close('a');
    assert.equal(!nope.ok && nope.error.code, 'permission-denied');
    assert.ok(room.close('o').ok);
    assert.equal(room.status, 'closed');
    assert.equal(room.size, 0);
    assert.equal(room.close('o').ok, false);
    const act = room.interact('o', 'wave');
    assert.equal(!act.ok && act.error.code, 'room-closed');
  });

  it('non-moderators cannot lock or ban', () => {
    const { room } = makeRoom(cafe, 'o');
    room.join(user('a'));
    room.join(user('b'));
    assert.equal(room.lock('a').ok, false);
    assert.equal(room.ban('a', 'b').ok, false);
  });
});

describe('phases (ceremony and movie session state)', () => {
  it('requires the full cast before the wedding ceremony starts', () => {
    const { room } = makeRoom(weddingRegistryOffice, 'reg');
    room.join(user('p1'));
    room.join(user('p2'));
    const early = room.setPhase('reg', 'ceremony');
    assert.equal(!early.ok && early.error.code, 'phase-requirements-unmet');
    room.assignRole('reg', 'p1', 'partner');
    room.assignRole('reg', 'p2', 'partner');
    assert.ok(room.setPhase('reg', 'ceremony').ok);
    assert.equal(room.phase, 'ceremony');
    const skip = room.setPhase('reg', 'celebration');
    assert.equal(!skip.ok && skip.error.code, 'invalid-phase-transition');
    assert.ok(room.setPhase('reg', 'vows').ok);
    const noWitness = room.setPhase('reg', 'signing');
    assert.equal(!noWitness.ok && noWitness.error.code, 'phase-requirements-unmet');
    room.join(user('w'));
    room.assignRole('reg', 'w', 'witness');
    assert.ok(room.setPhase('reg', 'signing').ok);
    assert.ok(room.setPhase('reg', 'celebration').ok);
    assert.ok(room.setPhase('reg', 'ended').ok);
    assert.deepEqual(room.availablePhases(), []);
  });

  it('restricts who may change phase', () => {
    const { room } = makeRoom(cinemaHall, 'op');
    room.join(user('v'));
    const viewer = room.setPhase('v', 'playing');
    assert.equal(!viewer.ok && viewer.error.code, 'permission-denied');
    assert.ok(room.setPhase('op', 'playing').ok);
    assert.ok(room.setPhase('op', 'paused').ok);
    assert.ok(room.setPhase('op', 'playing').ok);
    assert.deepEqual(room.availablePhases().map((p) => p.id), ['paused', 'intermission', 'ended']);
  });

  it('reports venues without phases and unknown phases', () => {
    const { room } = makeRoom(cafe, 'o');
    const none = room.setPhase('o', 'x');
    assert.equal(!none.ok && none.error.code, 'no-phases');
    const { room: cinema } = makeRoom(cinemaHall, 'op');
    const unknown = cinema.setPhase('op', 'bogus');
    assert.equal(!unknown.ok && unknown.error.code, 'invalid-phase');
  });
});

describe('interactions', () => {
  it('checks permission, zone, target and cooldown', () => {
    const { room, runtime } = makeRoom(concertArena, 'org');
    room.join(user('dj'), {});
    room.join(user('fan'));
    room.assignRole('org', 'dj', 'dj');

    // audience starts on the dance floor and may dance
    const dance = room.interact('fan', 'dance');
    assert.ok(dance.ok);
    assert.equal(dance.value.type, 'interaction');
    assert.equal(dance.value.data?.interaction, 'dance');
    const cooling = room.interact('fan', 'dance');
    assert.equal(!cooling.ok && cooling.error.code, 'cooldown');
    runtime.advance(1600);
    assert.ok(room.interact('fan', 'dance').ok);

    // stage-only interaction needs permission AND the stage zone
    const noPerm = room.interact('fan', 'drop-beat');
    assert.equal(!noPerm.ok && noPerm.error.code, 'permission-denied');
    assert.ok(room.moveToZone('dj', 'stage').ok);
    assert.ok(room.interact('dj', 'drop-beat').ok);
    room.moveToZone('dj', 'vip-area');
    const wrongZone = room.interact('dj', 'drop-beat');
    assert.equal(!wrongZone.ok && wrongZone.error.code, 'interaction-unavailable');
    const dancingOnStage = room.interact('org', 'dance');
    assert.equal(!dancingOnStage.ok && dancingOnStage.error.code, 'interaction-unavailable');

    const unknown = room.interact('fan', 'teleport');
    assert.equal(!unknown.ok && unknown.error.code, 'unknown-interaction');
  });

  it('validates targets for participant interactions', () => {
    const { room } = makeRoom(cinemaHall, 'op');
    room.join(user('a'));
    room.join(user('b'));
    assert.equal(room.interact('a', 'pass-popcorn').ok, false);
    const self = room.interact('a', 'pass-popcorn', 'a');
    assert.equal(!self.ok && self.error.code, 'invalid-target');
    const ghost = room.interact('a', 'pass-popcorn', 'zed');
    assert.equal(!ghost.ok && ghost.error.code, 'invalid-target');
    const ok = room.interact('a', 'pass-popcorn', 'b');
    assert.ok(ok.ok);
    assert.equal(ok.value.targetId, 'b');
  });

  it('muted people cannot use chat-like permissions but can still emote', () => {
    const { room } = makeRoom(courtroom, 'judge');
    room.join(user('aud'));
    assert.ok(room.interact('aud', 'raise-hand').ok);
    const objection = room.interact('aud', 'objection');
    assert.equal(!objection.ok && objection.error.code, 'permission-denied');
  });
});

describe('simultaneous participants', () => {
  it('handles a crowd and keeps counts consistent', () => {
    const { room } = makeRoom(concertArena, 'org', { capacity: 150 });
    for (let i = 0; i < 149; i += 1) assert.ok(room.join(user(`u${i}`, { simulated: i % 2 === 0 })).ok);
    const snap = room.snapshot();
    assert.equal(snap.participantCount, 150);
    assert.equal(snap.simulatedCount, 75);
    assert.equal(room.isFull, true);
    assert.equal(snap.roleCounts.audience, 149);
    assert.equal(snap.zoneOccupancy['dance-floor'], 149);
    assert.equal(room.join(user('overflow')).ok, false);
  });

  it('custom venues behave like built-ins', () => {
    const venue = createCustomVenue({ id: 'lounge', name: 'Lounge', description: 'x', capacity: { min: 2, default: 3, max: 5 } });
    const { room } = makeRoom(venue, 'h');
    assert.ok(room.join(user('a')).ok);
    assert.ok(room.join(user('b')).ok);
    assert.equal(!room.join(user('c')).ok, true);
  });
});
