/**
 * A whole wedding in the real app (docs/PLACES.md §7): one of the couple and a witness on two phones, the others only in the database.
 *   node tools/live/wedding.mjs <database> <dist> <folder for pictures> [mf|ff|mm|fm]      (backend.mjs says how both are made)
 */
import { sleep, startApp, until } from './backend.mjs';

const [database, dist, out, who = 'mf'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check } = app;
// two 3D rooms without a graphics card: a picture may take its time
const shot = (page, name) => page.screenshot({ path: `${out}/${name}.png`, timeout: 40_000 });
const LOOK = {
  m: ['male', { top: 'male_top_black_tuxedo', bottom: 'male_bottom_black_dress_trousers', shoes: 'male_shoes_chelsea_boots', hair: 'male_hair_layered' }],
  f: ['female', { top: 'female_top_bridal_gown', shoes: 'female_shoes_bridal_flats', hair: 'female_hair_messy_updo' }],
};
const GUEST = ['male', { top: 'male_top_utility_jacket', bottom: 'male_bottom_washed_jeans', shoes: 'male_shoes_white_sneakers', hair: 'male_hair_brown_short' }];
const seen = (l, ms) => until(() => l.isVisible(), ms);
try {
  await db.admin('alter table public.avatars disable trigger avatars_wardrobe;');
  const [ali, ece, can, mert] = [await app.person('Ali', LOOK[who[0]]), await app.person('Ece', LOOK[who[1]]), await app.person('Can', GUEST), await app.person('Mert')];
  for (const [x, y] of [[ali, ece], [ali, can], [ece, mert]]) await app.friends(x, y);
  const rpc = async (user, fn, args) => { const r = await db.call('authenticated', user, fn, args); if (r.error) throw new Error(`${fn}: ${r.error}`); return r.value; };
  await db.admin(`insert into public.wardrobe (user_id, item) select u, i.item from unnest(array['${ali}', '${ece}']::uuid[]) u, public.wardrobe_items i where i.wedding on conflict do nothing;`);
  await db.admin(`with c as (insert into public.couples (a, b, ring) values ('${ali}', '${ece}', 'ring_gold') returning id) insert into public.couple_members (user_id, couple_id) select u, c.id from c, unnest(array['${ali}', '${ece}']::uuid[]) u;`);
  await db.admin(`insert into public.wallets (user_id, balance) values ('${ali}', 5000) on conflict (user_id) do update set balance = 5000;`);
  await rpc(ali, 'wedding_plan', { starts: new Date().toISOString(), witness_a: can, witness_b: mert, access_mode: 'invite', invited: [], request: crypto.randomUUID(), expected: 200 });
  const wid = (await rpc(ali, 'wedding_home', {})).wedding.id;
  const room = (await rpc(ali, 'wedding_enter', { wedding: wid })).room_id;
  for (const u of [ece, can, mert]) await rpc(u, 'wedding_enter', { wedding: wid });
  const [a, c] = await Promise.all([ali, can].map((u) => app.phone(u, `/world/join/${room}?v=wedding-registry-office`)));
  const start = a.getByRole('button', { name: /^Töreni başlat|^Başla/ }).first();
  check('the couple may begin', await seen(start, 60_000));
  await sleep(5000);
  await start.tap();
  await sleep(7000);
  await Promise.all([shot(a, 'wedding-entrance-a'), shot(c, 'wedding-entrance-c')]);
  // the questions have been seen often enough: straight to the witnesses
  await db.admin(`update public.weddings set step = 'witness', step_at = now() where id = '${wid}';`);
  const pen = c.getByRole('button', { name: /mza|ahit/ }).first();
  check('the witness may sign', await seen(pen, 25_000));
  await pen.tap();
  const step = () => db.admin(`select step from public.weddings where id = '${wid}';`);
  const t = async () => Number(await db.admin(`select extract(epoch from now() - step_at) from public.weddings where id = '${wid}';`));
  await rpc(mert, 'wedding_do', { venue_room: room, act: 'witness' });
  check('then the couple signs', (await step()) === 'sign');
  for (const s of [5, 11, 18.5, 23]) {
    await until(async () => (await t()) > s, 20_000);
    await Promise.all([shot(a, `wedding-sign-${s}-a`), shot(c, `wedding-sign-${s}-c`)]);
  }
  check('the couple is married after the signatures', await until(async () => (await step()) === 'pronounce', 30_000));
  // now the other one of the two in the place of the witness
  await c.context().close();
  const e = await app.phone(ece, `/world/join/${room}?v=wedding-registry-office`);
  await until(() => e.getByRole('button', { name: /Odadan|Ayrıl|Çık/ }).first().isVisible(), 60_000);
  await sleep(12_000);
  for (const [step, moments] of [['pronounce', [6, 13]], ['dance', [14, 30]]]) for (const s of moments) {
    // a picture takes seconds here: the clock of the step is set anew for each
    await db.admin(`update public.weddings set step = '${step}', step_at = now() - interval '${s - 3} seconds' where id = '${wid}';`);
    await sleep(2500);
    await Promise.all([shot(a, `wedding-${step}-${s}-a`), shot(e, `wedding-${step}-${s}-e`)]);
  }
  check('a dance ends with the bouquet', await until(async () => { await rpc(ali, 'wedding_now', { venue_room: room }); return (await step()) !== 'dance'; }, 60_000));
} catch (err) {
  check('no surprise', false, String(err));
}
await app.stop();
