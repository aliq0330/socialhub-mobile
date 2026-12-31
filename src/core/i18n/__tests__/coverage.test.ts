import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BUILT_IN_VENUES } from '../../../features/venues/engine/venue-types/index.ts';
import { localizeVenue } from '../../../features/venues/engine/venue-core/localize.ts';
import { BUILT_IN_LAYOUTS } from '../../../features/world/engine/layouts/index.ts';
import { EMOTES } from '../../../shared/venue/emotes.ts';
import { eventTimeLabel } from '../../../features/world/engine/worldEvents.ts';
import { rawMessage, setActiveLanguage, translate } from '../translate.ts';
import { SUPPORTED_LANGUAGES } from '../languages.ts';
import { labelKey, labelOr } from '../keys.ts';
import { read, ROOT } from './support.ts';

const inAll = (key: string) => {
  for (const lang of SUPPORTED_LANGUAGES) assert.ok(rawMessage(lang, key), `${lang}: ${key}`);
};

describe('data-driven text is translated in every language', () => {
  it('translates every field of the 15 built-in venues (name, tagline, roles, zones, interactions, settings, phases)', () => {
    assert.equal(BUILT_IN_VENUES.length, 15);
    for (const def of BUILT_IN_VENUES) {
      const base = `venues.types.${def.id}`;
      for (const leaf of ['name', 'description', 'tagline']) inAll(`${base}.${leaf}`);
      for (const r of def.roles) {
        // Roles without their own text fall back to the shared default roles (host, guest).
        const own = rawMessage('tr', `${base}.roles.${r.id}.label`) ?? rawMessage('tr', `venues.defaults.roles.${r.id}.label`);
        assert.ok(own, `${def.id} role ${r.id}`);
      }
      for (const z of def.zones) inAll(`${base}.zones.${z.id}`);
      for (const i of def.interactions) inAll(`${base}.interactions.${i.id}`);
      for (const s of def.settings) inAll(`${base}.settings.${s.key}`);
      for (const p of def.phases?.phases ?? []) inAll(`${base}.phases.${p.id}`);
    }
  });

  it('shows a venue in Turkish and in English from the same definition', () => {
    const wedding = BUILT_IN_VENUES.find((v) => v.id === 'wedding-registry-office')!;
    assert.equal(localizeVenue(wedding, 'en').name, 'Wedding Registry Office');
    assert.equal(localizeVenue(wedding, 'tr').name, 'Nikâh Salonu');
    assert.notEqual(localizeVenue(wedding, 'tr').roles[0]!.label, localizeVenue(wedding, 'en').roles[0]!.label);
  });

  it('a data label without a translation falls back to its own text', () => {
    setActiveLanguage('tr');
    assert.equal(labelOr('multiplayer.landmarks', 'No such landmark 42'), 'No such landmark 42');
    setActiveLanguage('en');
  });

  it('translates every landmark name on the world maps', () => {
    let n = 0;
    for (const layout of BUILT_IN_LAYOUTS) {
      for (const p of layout.interactionPoints) {
        n++;
        setActiveLanguage('tr');
        const tr = p.label;
        setActiveLanguage('en');
        const en = p.label;
        assert.ok(rawMessage('tr', `multiplayer.landmarks.${labelKeyOf(en)}`), `${layout.venueId}: ${en} has no Turkish landmark text`);
        assert.ok(tr.length > 0);
      }
    }
    assert.ok(n > 15);
  });

  it('translates the module names and descriptions shown in Settings', () => {
    const ids = [...read(`${ROOT}/src/features/index.ts`).matchAll(/import \{ (\w+)Module \} from '\.\/(\w+)'/g)].map((m) => m[2]!);
    assert.ok(ids.length >= 15);
    for (const dir of ids) {
      const manifest = read(`${ROOT}/src/features/${dir}/manifest.ts`);
      const id = /id: '([a-z-]+)'/.exec(manifest)![1]!;
      inAll(`modules.${id}.name`);
      inAll(`modules.${id}.description`);
    }
  });

  it('translates emotes, event times and shared interaction labels', () => {
    setActiveLanguage('tr');
    assert.equal(EMOTES.find((e) => e.id === 'wave')!.label, 'El salla');
    assert.equal(EMOTES.find((e) => e.id === 'clap')!.label, 'Alkış');
    setActiveLanguage('en');
    assert.equal(EMOTES.find((e) => e.id === 'wave')!.label, 'Wave');
    const soon = { id: 'e', status: 'scheduled', startsAt: new Date(Date.now() + 30 * 60_000 + 5_000).toISOString() } as Parameters<typeof eventTimeLabel>[0];
    setActiveLanguage('tr');
    assert.match(eventTimeLabel(soon, Date.now()), /dk\. içinde başlıyor/);
    setActiveLanguage('en');
    assert.match(eventTimeLabel(soon, Date.now()), /Starts in \d+ min/);
  });

  it('keeps text of services in the language that is active when they answer', () => {
    setActiveLanguage('tr');
    assert.equal(translate('multiplayer.errors.roomFull'), 'Bu oda dolu.');
    setActiveLanguage('en');
    assert.equal(translate('multiplayer.errors.roomFull'), 'This room is full.');
  });
});

function labelKeyOf(label: string): string {
  return labelKey(label);
}
