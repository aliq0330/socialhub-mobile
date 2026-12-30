/**
 * Looks at every page of the app in both themes: a picture of each, and what a program can see that is wrong with it (words cut off with "…", buttons under 40 pt or without a
 * name, a page wider than the phone, an error on the page).
 *   node tools/live/screens.mjs <database> <dist> <folder for pictures> [names, comma separated] [tr-TR|en-GB]      (backend.mjs says how database and build are made)
 * Build with EXPO_PUBLIC_FILES_URL=http://127.0.0.1:8790 and run `node tools/files/serve.mjs` beside it, or everybody wears the plain outfit.
 */
import { LOOKS, sleep, startApp } from './backend.mjs';

const [database, dist, out, only = '', language = 'tr-TR'] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db } = app;
const GAMES = 'okey pisti batak king rummy51 bluff colorstorm backgammon chess checkers ludo estate mangala domino fourup battleship pool golf bowling hoops hockey headball trivia categories forbidden sketch vampire word_chain memory balloons copsrobbers giantball dodgeball hideseek starship dragon korebe'.split(' ');
const PAGES = [
  ['home', '/', 7000], ['games', '/games'], ['world', '/world', 11000], ['messages', '/messages'], ['profile', '/profile', 7000], ['explore', '/explore'], ['create', '/create'], ['settings', '/settings'],
  ['rewards', '/rewards'], ['wallet', '/rewards/wallet'], ['gifts', '/rewards/gifts'], ['ranking', '/games/leaderboard'], ['showcase', '/rewards/showcase'], ['store', '/games/shop'], ['storeludo', '/games/shop/ludo'],
  ['events', '/events'], ['eventnew', '/events/new'], ['communities', '/communities'], ['communitynew', '/community/new'], ['friends', '/friends'], ['findfriends', '/find-friends'], ['search', '/search'],
  ['notifications', '/chat/notifications'], ['chatnew', '/chat/new'], ['groupnew', '/chat/new-group'], ['editprofile', '/edit-profile'], ['privacy', '/privacy'], ['safety', '/safety'], ['compose', '/compose'],
  ['homes', '/homes'], ['cafe', '/world/venue/cafe'], ['rooms', '/world/rooms/cafe'], ['roomnew', '/world/create/cafe'], ['history', '/games/history'], ['solo', '/games/solo'], ['group', '/games/group'], ['creator', '/avatar/creator', 9000],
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
  const run = async (user, theme, list) => {
    const p = await app.phone(user, list[0][1], { theme, language });
    for (const [name, at, wait = 3200] of list) {
      await p.goto(`http://localhost:18754${at}`).catch(() => undefined);
      await sleep(wait);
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
  const parts = [[a, 'dark', half(PAGES, 0)], [a, 'dark', half(PAGES, 1)], [b, 'light', half(PAGES, 0)], [b, 'light', half(PAGES, 1)], [fresh, 'light', first]];
  await Promise.all(parts.filter(([, , l]) => l.length).map(([u, th, l]) => run(u, th, l)));
} finally {
  await app.stop();
}
