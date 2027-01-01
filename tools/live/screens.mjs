/**
 * Looks at every page of the app in both themes: a picture of each, and what a program can see that is wrong with it (words cut off with "…", buttons under 40 pt or without a
 * name, a page wider than the phone, an error on the page).
 *   node tools/live/screens.mjs <database> <dist> <folder for pictures> [names, comma separated] [tr-TR|en-GB] ["iPhone SE"]      (backend.mjs says how database and build are made)
 * TEXT=1.3 makes every word that much bigger, as the phone's own setting for large text does.
 * Build with EXPO_PUBLIC_FILES_URL=http://127.0.0.1:8790 and run `node tools/files/serve.mjs` beside it, or everybody wears the plain outfit.
 */
import { LOOKS, sleep, startApp } from './backend.mjs';

const [database, dist, out, only = '', language = 'tr-TR', device = 'iPhone 13'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db } = app;
const GAMES = 'okey pisti batak king rummy51 bluff colorstorm backgammon chess checkers ludo estate mangala domino fourup battleship pool golf bowling hoops hockey headball trivia categories forbidden sketch vampire word_chain memory balloons copsrobbers giantball dodgeball hideseek starship dragon korebe'.split(' ');
const PAGES = [
  ['home', '/', 7000], ['games', '/games'], ['world', '/world', 11000], ['messages', '/messages'], ['profile', '/profile', 7000], ['explore', '/explore'], ['create', '/create'], ['settings', '/settings'],
  ['rewards', '/rewards'], ['wallet', '/rewards/wallet'], ['gifts', '/rewards/gifts'], ['ranking', '/games/leaderboard'], ['showcase', '/rewards/showcase'], ['store', '/games/shop'], ['storeludo', '/games/shop/ludo'], ['bag', '/games/bag'], ['bagprofile', '/games/bag/profile'], ['storebag', '/games/shop/chess?tab=bag'],
  ['events', '/events'], ['eventnew', '/events/new'], ['communities', '/communities'], ['communitynew', '/community/new'], ['friends', '/friends'], ['findfriends', '/find-friends'], ['search', '/search'],
  ['notifications', '/chat/notifications'], ['chatnew', '/chat/new'], ['groupnew', '/chat/new-group'], ['editprofile', '/edit-profile'], ['privacy', '/privacy'], ['safety', '/safety'], ['compose', '/compose'],
  ['homes', '/homes'], ['cafe', '/world/venue/cafe'], ['rooms', '/world/rooms/cafe'], ['roomnew', '/world/create/cafe'], ['history', '/games/history'], ['stats', '/games/stats'], ['statsgame', '/games/stats/dodgeball'], ['solo', '/games/solo'], ['group', '/games/group'], ['room', '/world/create/cafe', 24000], ['creator', '/avatar/creator', 9000],
  // p_<game>: a match against the computer, on the table
  ...GAMES.map((g) => [`p_${g}`, `/games/solo/${g}`, 15000]),
  ...GAMES.flatMap((g) => [[`g_${g}`, `/games/${g}`, 2600], [`new_${g}`, `/games/${g}/new`, 2600]]),
].filter(([n]) => !only || only.split(',').some((o) => (o.endsWith('*') ? n.startsWith(o.slice(0, -1)) : n === o)));

/** What is wrong with the page as far as a program can see. */
const look = () => {
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const cut = [...document.querySelectorAll('div[dir],span,h1,h2,h3')].filter((e) => seen(e) && e.children.length === 0 && getComputedStyle(e).textOverflow === 'ellipsis' && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3)).map((e) => e.textContent.slice(0, 40));
  const press = [...document.querySelectorAll('[role=button],button,[role=link],[role=tab],[role=switch],[role=radio]')].filter(seen);
  const small = press.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 34 || r.width < 34; }).map((e) => `${(e.getAttribute('aria-label') || e.textContent).slice(0, 24)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
  const nameless = press.filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim())).length;
  return { cut: [...new Set(cut)], small, nameless, wide: document.documentElement.scrollWidth > innerWidth + 1 };
};
try {
  await db.admin('select public._demo_load();').catch((e) => console.log('no demo content:', e.message));
  const [a, b, c, d] = [await app.person('Ayşe', LOOKS[1]), await app.person('Mert', LOOKS[0]), await app.person('Kaan', LOOKS[2]), await app.person('Zeynep', LOOKS[1])];
  for (const u of [a, b]) { await app.friends(u, c); await app.friends(u, d); await db.admin(`insert into public.wallets (user_id, balance) values ('${u}', 500) on conflict (user_id) do update set balance = 500;`); }
  // finished matches for the statistics: quick ones and some among friends
  for (const u of [a, b]) await db.admin(`insert into public.player_matches (match_id, user_id, game_id, played_at, outcome, rank, score, players, seconds, quick, real, counted, ranked, stats)
    select gen_random_uuid(), '${u}', (array['dodgeball','dodgeball','balloons','chess','okey'])[1 + n % 5], now() - n * interval '7 hours', case when n % 3 = 1 then 'loss' when n % 11 = 0 then 'draw' else 'win' end, 1, 120 + n, 2 + n % 7, 240 + n * 9,
      n % 4 > 0, true, n % 9 <> 5, n % 4 > 0, case when n % 5 < 2 then jsonb_build_object('hits', 3 + n % 6, 'outs', 2 + n % 3, 'catches', n % 4, 'dodges', 5) else '{}'::jsonb end from generate_series(1, 48) n;`).catch((e) => console.log('no matches:', e.message));
  const run = async (user, theme, list) => {
    const p = await app.phone(user, list[0][1], { theme, language, device });
    for (const [name, at, wait = 3200] of list) {
      await p.goto(`http://localhost:18754${at}`).catch(() => undefined);
      if (name.startsWith('p_')) await p.getByRole('button', { name: /^(Başla|Start|Empezar|Comenzar|Iniciar|Começar|Mulai|Commencer|Начать|ابدأ|शुरू करें|Bắt đầu|เริ่ม)/ }).last().click({ timeout: 20000 }).catch((e) => console.log(name, e.message.slice(0, 60)));
      if (name === 'room') await p.getByRole('button', { name: /^(Odayı aç|Open the room|Create room|Abrir la sala|Abrir a sala|Buka ruangan|Crear sala|Criar sala|Buat ruangan|Ouvrir|Открыть|افتح|रूम खोलें|Mở phòng|เปิดห้อง)/ }).last().click({ timeout: 20000 }).catch((e) => console.log(name, e.message.slice(0, 60)));
      await sleep(wait);
      if (process.env.TEXT) await p.evaluate((k) => { for (const e of document.querySelectorAll('div[dir],span[dir],input,textarea')) { const c = getComputedStyle(e); e.dataset.fs ??= `${parseFloat(c.fontSize)} ${parseFloat(c.lineHeight)}`; const [f, l] = e.dataset.fs.split(' ').map(Number); e.style.setProperty('font-size', `${f * k}px`, 'important'); if (l) e.style.setProperty('line-height', `${l * k}px`, 'important'); } }, Number(process.env.TEXT)).catch(() => undefined);
      await app.shot(p, `${name}-${theme}`).catch((e) => console.log(name, e.message.slice(0, 80)));
      const f = await p.evaluate(look).catch(() => null);
      if (!f || f.cut.length || f.small.length || f.nameless || f.wide) console.log(`${name} ${theme}`, JSON.stringify(f));
    }
    await p.context().close();
  };
  // somebody who has just made their avatar and knows nobody
  const fresh = await app.person('Deniz', LOOKS[1]);
  const first = [['first', '/', 9000], ['firstgames', '/games'], ['firstfriends', '/friends']].filter(([n]) => !only || only.split(',').includes(n));
  const half = (l, i) => l.filter((_, n) => n % 2 === i);
  // a match has its own colours in both themes, and drawing 3D without a graphics card is slow: two phones, one theme, people of their own (the theme is kept with the account)
  const matches = PAGES.filter(([n]) => n.startsWith('p_'));
  const pages = PAGES.filter(([n]) => !n.startsWith('p_'));
  const parts = [[a, 'dark', half(pages, 0)], [a, 'dark', half(pages, 1)], [b, 'light', half(pages, 0)], [b, 'light', half(pages, 1)], [fresh, 'light', first], [c, 'dark', half(matches, 0)], [d, 'dark', half(matches, 1)]];
  await Promise.all(parts.filter(([, , l]) => l.length).map(([u, th, l]) => run(u, th, l)));
} finally {
  await app.stop();
}
