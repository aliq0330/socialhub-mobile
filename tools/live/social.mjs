/**
 * The social side of the app on two phones: a post with its like, comment, edit and removal; a friend request; a chat; a community; an event; the daily reward;
 * the profile; and on one phone the own look and the own home, changed and stored.
 *   node tools/live/social.mjs <database> <dist> <folder for pictures> [post,friends,chat,community,event,reward,profile,look,home]      (backend.mjs says how both are made)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out, parts = 'post,friends,chat,community,event,reward,profile,look,home'] = process.argv.slice(2);
const does = (part) => parts.split(',').includes(part);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const BASE = 'http://localhost:18754';
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).last();
const text = (p, t) => p.getByText(t, { exact: typeof t === 'string' }).filter({ visible: true }).last();
const seen = (l, ms = 15_000) => until(() => l.isVisible(), ms);
const gone = (l, ms = 15_000) => until(async () => !(await l.isVisible()), ms);
/** The fields of a page that are seen, from above. */
const field = (p, n = 0) => p.locator('input:visible,textarea:visible').nth(n);
/** One part: what goes wrong in it is a failure of its own and does not stop the others. */
const part = async (name, run) => {
  if (!does(name)) return;
  try { await run(); } catch (e) {
    check(`${name}: runs to its end`, false, String(e.message).split('\n')[0]);
    for (const c of app.browser.contexts()) for (const p of c.pages()) await shot(p, `social-${name}-stuck-${app.browser.contexts().indexOf(c)}`).catch(() => undefined);
  }
  for (const c of app.browser.contexts()) await c.close();
};
const one = async (q) => (await db.admin(q)).trim();
try {
  const [ali, ece] = await Promise.all([app.person('Ali', LOOKS[0]), app.person('Ece', LOOKS[1])]);
  const nameOf = async (u) => one(`select username from public.profiles where id = '${u}';`);

  await part('friends', async () => {
    const [a, e] = await Promise.all([app.phone(ali, `/user/${await nameOf(ece)}`), app.phone(ece, '/friends')]);
    check('a page for friends only still names its owner and can be asked', await seen(text(a, 'Bu profili yalnızca arkadaşları görebilir.')) && (await seen(text(a, 'Ece'))));
    await shot(a, 'social-stranger');
    await button(a, 'Arkadaş ekle').tap();
    check('a friend request is sent', await until(async () => (await one(`select count(*) from public.friendships where requester_id = '${ali}' and status = 'pending';`)) === '1'));
    check('the sender sees that it waits', await seen(button(a, 'İsteği iptal et')));
    await e.getByText(/^İstekler · /).last().tap();
    check('the other one sees it', await seen(text(e, 'Ali'), 30_000));
    await button(e, /Kabul/).tap();
    check('accepted', await until(async () => (await one(`select count(*) from public.friendships where status = 'accepted' and requester_id = '${ali}';`)) === '1'));
    await e.getByText(/^Arkadaşlar · /).last().tap();
    check('both are in the list', await seen(text(e, 'Ali')));
    await shot(e, 'social-friends');
    await a.reload();
    check('the page of the new friend is open', await gone(text(a, 'Bu profili yalnızca arkadaşları görebilir.')) && (await seen(button(a, 'Arkadaşsınız'))));
  });
  await db.admin(`insert into public.friendships (requester_id, addressee_id, status, responded_at) select '${ali}', '${ece}', 'accepted', now() where not exists (select 1 from public.friendships where requester_id = '${ali}' and addressee_id = '${ece}');`);

  await part('post', async () => {
    const a = await app.phone(ali, '/compose');
    await field(a).fill('Bugün hava çok güzel #deneme');
    await button(a, 'Paylaş').tap();
    const id = async () => one(`select id from public.posts where author_id = '${ali}' and deleted_at is null limit 1;`);
    check('the post is stored', await until(async () => (await id()).length === 36));
    const post = await id();
    const e = await app.phone(ece, `/post/${post}`);
    check('a friend reads it', await seen(e.getByText(/Bugün hava çok güzel/).last(), 30_000));
    await button(e, 'Beğen').tap();
    check('the like counts', await until(async () => (await one(`select like_count from public.posts where id = '${post}';`)) === '1'));
    await e.getByPlaceholder('Yorum yaz').last().fill('Burada da öyle');
    await button(e, 'Gönder').tap();
    check('the comment stands under it', await seen(e.getByText('Burada da öyle').last()) && (await until(async () => (await one(`select comment_count from public.posts where id = '${post}';`)) === '1')));
    await sleep(800);
    await shot(e, 'social-post');
    await a.goto(`${BASE}/post/${post}`);
    await button(a, 'Daha fazla').tap();
    await text(a, 'Gönderiyi düzenle').tap();
    await sleep(900);
    await a.getByLabel('Gönderi metni').last().fill('Bugün hava harika #deneme');
    await button(a, 'Kaydet').tap();
    check('the post is changed', await until(async () => (await one(`select body from public.posts where id = '${post}';`)).includes('harika')));
    await a.goto(`${BASE}/search`);
    await field(a).fill('#deneme');
    check('its tag is found', await seen(a.getByText('#deneme').last()));
    await a.goto(`${BASE}/post/${post}`);
    await button(a, 'Daha fazla').tap();
    // on the web the question is the browser's own window
    a.once('dialog', (d) => void d.accept());
    await text(a, 'Gönderiyi sil').tap();
    check('the post is gone', await until(async () => (await one(`select count(*) from public.posts where id = '${post}' and deleted_at is null;`)) === '0'));
  });

  await part('chat', async () => {
    const [a, e] = await Promise.all([app.phone(ali, '/chat/new'), app.phone(ece, '/messages')]);
    await text(a, 'Ece').tap();
    const box = (p) => p.getByPlaceholder('Mesaj yaz').last();
    await box(a).fill('Selam Ece');
    await button(a, 'Gönder').tap();
    check('a message is sent', await seen(a.getByText('Selam Ece').last()));
    check('it reaches the list of the other one', await seen(e.getByText(/Selam Ece/).last(), 30_000));
    await e.getByText(/Selam Ece/).last().tap();
    // three dots, the words only for a screen reader
    const dots = seen(a.getByLabel('Ece yazıyor…').last(), 9000);
    await box(e).pressSequentially('Merhaba ', { delay: 700 });
    check('one sees that the other writes', await dots);
    await box(e).fill('Merhaba Ali');
    await button(e, 'Gönder').tap();
    check('the answer arrives', await seen(a.getByText('Merhaba Ali').last()));
    check('the sender sees that it was read', await seen(a.getByLabel('Görüldü').last()) || (await seen(a.getByText('Görüldü').last(), 3000)));
    await sleep(600);
    await shot(a, 'social-chat');
    const chat = new URL(a.url()).pathname;
    const long = async (words) => { const b = await a.getByText(words).last().boundingBox(); await a.mouse.move(b.x + 10, b.y + 8); await a.mouse.down(); await sleep(900); await a.mouse.up(); await sleep(900); };
    await long('Selam Ece');
    await shot(a, 'social-chat-menu');
    await text(a, 'Düzenle').tap();
    await sleep(900);
    await shot(a, 'social-chat-edit');
    await box(a).fill('Selam Ece, nasılsın');
    await button(a, /Gönder|Kaydet/).tap();
    check('an edited message changes on both', await seen(e.getByText('Selam Ece, nasılsın').last()));
    await a.goto(`${BASE}${chat}`);
    check('it is all there after opening again', await seen(a.getByText('Merhaba Ali').last(), 30_000));
  });

  await part('community', async () => {
    const a = await app.phone(ali, '/community/new');
    const name = `Kahve ${Date.now() % 100000}`;
    await field(a, 0).fill(name);
    await field(a, 1).fill('Kahve sevenler');
    await button(a, 'Topluluğu oluştur').tap();
    const id = () => one(`select id from public.communities where name = '${name}';`);
    check('the community is made', await until(async () => (await id()).length === 36));
    await sleep(2500);
    await shot(a, 'social-community');
    const e = await app.phone(ece, `/community/${await id()}`);
    await button(e, 'Katıl').tap();
    const members = async () => one(`select count(*) from public.community_members where community_id = '${await id()}';`);
    check('another one joins', await until(async () => (await members()) === '2'));
    await sleep(1500);
    await shot(e, 'social-community-member');
  });

  await part('event', async () => {
    const a = await app.phone(ali, '/events/new');
    const name = `Buluşma ${Date.now() % 100000}`;
    await field(a, 0).fill(name);
    await button(a, 'Etkinliği oluştur').tap();
    const id = () => one(`select id from public.world_events where title = '${name}';`);
    check('the event is made', await until(async () => (await id()).length === 36));
    const e = await app.phone(ece, `/events/${await id()}`);
    await button(e, 'Katılıyorum').tap();
    check('somebody is coming', await until(async () => (await one(`select count(*) from public.world_event_participants where event_id = '${await id()}' and user_id = '${ece}' and status = 'going';`)) === '1'));
    check('the page says so', await seen(e.getByText('Katılıyorsun').last()));
    await shot(e, 'social-event');
  });

  await part('reward', async () => {
    const a = await app.phone(ali, '/rewards');
    const coins = async () => Number(await one(`select coalesce((select balance from public.wallets where user_id = '${ali}'), 0);`));
    const before = await coins();
    await a.getByText('Günlük ödülün hazır').last().tap();
    await sleep(1500);
    const take = button(a, /^(Al|Ödülü al)$/);
    if (await take.isVisible()) await take.tap();
    check('the daily reward is paid once', await until(async () => (await coins()) > before), await coins());
    const after = await coins();
    await sleep(1200);
    await shot(a, 'social-reward');
    await a.goto(`${BASE}/rewards`);
    await sleep(3000);
    check('it is not offered again', !(await a.getByText('Günlük ödülün hazır').last().isVisible()) && (await coins()) === after);
  });

  await part('profile', async () => {
    const a = await app.phone(ali, '/edit-profile');
    await sleep(2500);
    await field(a, 0).fill('Aliş');
    await button(a, 'Kaydet').tap();
    check('a new name is stored', await until(async () => (await one(`select display_name from public.profiles where id = '${ali}';`)).includes('Aliş')));
    const e = await app.phone(ece, `/user/${await nameOf(ali)}`);
    check('the friend sees it', await seen(e.getByText(/Aliş/).last(), 30_000));
    await sleep(2500);
    await shot(e, 'social-profile');
    check('nobody is left behind on the page', await gone(e.getByText('Yükleniyor…').last()));
  });

  await part('look', async () => {
    const a = await app.phone(ali, '/avatar/creator');
    const look = () => one(`select creator_config::text from public.avatars where user_id = '${ali}';`);
    const before = await look();
    await a.getByRole('tab', { name: 'Saç' }).last().tap({ timeout: 60_000 });
    await sleep(6000);
    await shot(a, 'social-look-before');
    await button(a, /^Kısa kâküllü/).tap();
    await sleep(6000);
    await shot(a, 'social-look');
    await button(a, 'Kaydet').tap();
    check('a new hair is stored', await until(async () => (await look()) !== before && /male_hair_black_crop/.test(await look()), 20_000));
    await sleep(2500);
    await shot(a, 'social-look-saved');
    await a.goto(`${BASE}/avatar/creator`);
    await a.getByRole('tab', { name: 'Saç' }).last().tap({ timeout: 60_000 });
    await sleep(3000);
    await shot(a, 'social-look-again');
    // the frame round the card is in the picture; the page shows what the account has
    check('it is still the stored one after opening again', /male_hair_black_crop/.test(await look()) && (await a.getByLabel(/^Kısa kâküllü/).last().isVisible()));
  });

  await part('home', async () => {
    const a = await app.phone(ali, '/homes');
    const doc = () => one(`select coalesce((select version || ' ' || md5(doc::text) from public.homes where owner_id = '${ali}'), '');`);
    await button(a, 'Hazır evle başla').tap({ timeout: 40_000 });
    check('the ready home is stored', await until(async () => (await doc()) !== '', 30_000));
    await sleep(20_000);
    await shot(a, 'social-home-inside');
    await a.goto(`${BASE}/homes/edit`);
    await button(a, 'Işık').tap({ timeout: 60_000 });
    await sleep(8000);
    const before = await doc();
    await button(a, 'Gece').tap();
    await sleep(6000);
    await shot(a, 'social-home-edit');
    check('a change in the editor is stored by itself', await until(async () => (await doc()) !== before, 30_000));
  });
} finally {
  await app.stop();
}
process.exit(app.failed?.() ? 1 : 0);
