/**
 * The button for a bug report in the real app (docs/BUG-REPORTS.md): moved, tapped on an ordinary page, on an open sheet and over a 3D match, a mark drawn,
 * sent, and read by a moderator.
 *   node tools/live/bugs.mjs <database> <dist> <folder for pictures>      (backend.mjs says how both are made)
 */
import { LOOKS, sleep, startApp, until } from './backend.mjs';

const [database, dist, out] = process.argv.slice(2);
const app = await startApp({ database, dist, out });
const { db, check, shot } = app;
const seen = (l, ms) => until(() => l.isVisible(), ms);
const bug = (p, name = 'Hata bildir') => p.getByRole('button', { name, exact: true }).last();
const button = (p, name) => p.getByRole('button', { name }).last();
const drag = async (p, from, to) => { await p.mouse.move(...from); await p.mouse.down(); for (let i = 1; i <= 8; i += 1) { await p.mouse.move(from[0] + ((to[0] - from[0]) * i) / 8, from[1] + ((to[1] - from[1]) * i) / 8); await sleep(16); } await p.mouse.up(); await sleep(300); };
const middle = (b) => [b.x + b.width / 2, b.y + b.height / 2];
try {
  const [ali, mod, sara] = await Promise.all([app.person('Ali', LOOKS[0]), app.person('Ece', LOOKS[1]), app.person('Sara', LOOKS[1])]);
  await db.admin(`delete from public.bug_reports; delete from storage.objects where bucket_id = 'bug-reports'; insert into public.platform_staff (user_id, role) values ('${mod}', 'moderator') on conflict (user_id) do nothing;`);
  const a = await app.phone(ali, '/games');
  check('the button stands on the page', await seen(bug(a), 30_000));
  await sleep(2500);
  await shot(a, 'bug-01-button');
  const first = await bug(a).boundingBox();
  await drag(a, middle(first), [60, 250]);
  const moved = await bug(a).boundingBox();
  check('dragged: it leans on the other edge, and no report opened', moved.x < 20 && Math.abs(moved.y + 23 - 250) < 12 && !(await a.getByText('Ne oldu?').isVisible()), moved);
  await a.reload();
  check('it stays there', await seen(bug(a), 30_000) && Math.abs((await bug(a).boundingBox()).x - moved.x) < 2);
  await sleep(2500);
  await bug(a).tap();
  check('a tap opens the report with the picture', (await seen(a.getByText('Bu ekranın görüntüsü eklendi.'), 20_000)), await a.locator('body').innerText());
  check('the button is out of the way', await bug(a).count() === 0 || !(await bug(a).isVisible()));
  await sleep(700);
  await shot(a, 'bug-02-sheet');
  check('without a reason nothing is sent', await button(a, 'Gönder').isDisabled());
  await button(a, 'İşaretle').tap();
  const picture = a.getByLabel('Ekranın görüntüsü').last();
  check('the marking page', await seen(a.getByText('Yeri işaretle')) && await seen(picture));
  await sleep(600);
  const box = await picture.boundingBox();
  await drag(a, [box.x + box.width * 0.2, box.y + box.height * 0.3], [box.x + box.width * 0.7, box.y + box.height * 0.45]);
  await a.getByText('Ok', { exact: true }).last().tap();
  await drag(a, [box.x + box.width * 0.3, box.y + box.height * 0.8], [box.x + box.width * 0.5, box.y + box.height * 0.55]);
  await shot(a, 'bug-03-marks');
  await button(a, 'Bitti').tap();
  check('the marks are on the picture', await seen(a.getByText('Görüntü ve işaretiniz eklendi.')));
  await a.getByText('Düğme çalışmıyor', { exact: true }).tap();
  await a.getByPlaceholder('Ne yaparken oldu?').fill('Ludo kartına basıyorum, açılmıyor.');
  await shot(a, 'bug-04-filled');
  await button(a, 'Gör').tap();
  check('what is sent is shown', await seen(a.getByText('Gönderilen bilgiler')) && await seen(a.getByText('Önceki sayfa')));
  await sleep(4500);
  await shot(a, 'bug-05-facts');
  await button(a, 'Geri').tap();
  await button(a, 'Gönder').tap();
  check('sent', await seen(a.getByText('Teşekkürler, bildiriminiz ulaştı'), 20_000), await a.locator('body').innerText());
  await sleep(500);
  await shot(a, 'bug-06-thanks');
  await button(a, 'Tamam').tap();
  check('and the button is back', await seen(bug(a)));
  const row = JSON.parse(await db.admin("select to_jsonb(b) from public.bug_reports b;"));
  check('the server has it', row.reason === 'button' && row.marks.length === 2 && row.image.endsWith('.jpg') && row.info.page.route === '/games' && row.info.app.language === 'tr', row);

  // over an open sheet
  await a.goto(a.url().replace('/games', '/settings'));
  await seen(a.getByText('Hata bildir düğmesi'), 30_000);
  await a.getByText('Hata bildir düğmesi').scrollIntoViewIfNeeded();
  await shot(a, 'bug-07-settings');
  const toggle = a.getByRole('switch', { name: 'Hata bildir düğmesi' });
  await toggle.tap();
  check('switched off it is gone', await until(async () => await bug(a).count() === 0));
  await toggle.tap();
  check('and back again', await seen(bug(a)));

  // a 3D match alone
  const s = await app.phone(sara, '/games/solo/chess', { theme: 'light' });
  check('over a match', await seen(bug(s), 40_000));
  await sleep(6000);
  const go = button(s, /^(Başla|Oyna|Maçı başlat)/);
  if (await go.isVisible()) await go.tap();
  await sleep(14_000);
  await shot(s, 'bug-08-match');
  await bug(s).tap();
  check('a picture of the 3D scene', await seen(s.getByText('Bu ekranın görüntüsü eklendi.'), 30_000));
  await s.getByText('Çok yavaş', { exact: true }).tap();
  await sleep(1000);
  await shot(s, 'bug-09-match-sheet');
  await button(s, 'Gönder').tap();
  check('sent from the match', await seen(s.getByText('Teşekkürler, bildiriminiz ulaştı'), 30_000));
  const slow = JSON.parse(await db.admin("select info from public.bug_reports where reason = 'slow';"));
  check('with the game and its pace', slow.page.id === 'chess' && slow.picture.fps !== null && slow.picture.average !== null, slow);

  // the other kinds of 3D: the map (draws on demand), a race (draws all the time), and a page with a window of its own over it
  for (const [where, name] of [['/world', 'map'], ['/games/solo/racing', 'racing']]) {
    await s.goto(new URL(where, s.url()).href);
    await seen(bug(s), 40_000);
    await sleep(15_000);
    await bug(s).tap();
    await seen(s.getByText('Bu ekranın görüntüsü eklendi.'), 30_000);
    await button(s, 'İşaretle').tap();
    await sleep(1500);
    await shot(s, `bug-15-${name}`);
  }

  const m = await app.phone(mod, '/admin');
  const way = m.getByText('Hata bildirimi', { exact: true }).last();
  check('the way from the panel', await seen(way, 30_000));
  await way.scrollIntoViewIfNeeded();
  await sleep(1200);
  await shot(m, 'bug-10-panel');
  await way.tap();
  check('both are in the list', await seen(m.getByText('Yeni (2)'), 20_000) && await seen(m.getByText('Ludo kartına basıyorum, açılmıyor.')));
  await sleep(2000);
  await shot(m, 'bug-11-list');
  await m.getByText('Ludo kartına basıyorum, açılmıyor.').tap();
  check('the report', await seen(m.getByText('Son adımlar'), 20_000));
  await sleep(1500);
  await shot(m, 'bug-12-report');
  await m.getByText('Son adımlar').scrollIntoViewIfNeeded();
  await shot(m, 'bug-13-facts');
  await m.getByRole('button', { name: 'Görüntüyü büyüt' }).tap();
  await sleep(700);
  await shot(m, 'bug-14-large');
  await button(m, 'Kapat').tap();
  await m.getByText('Düzeltildi', { exact: true }).last().tap();
  check('its state changes', await until(async () => (await db.admin("select status from public.bug_reports where reason = 'button';")) === 'fixed'));

  // another language that runs right to left, English on a small phone
  for (const [who, language, device, theme, name, word] of [[ali, 'ar', 'iPhone 14', 'light', 'الإبلاغ عن مشكلة', 'ضع علامة'], [sara, 'en-US', 'iPhone SE', 'dark', 'Report a problem', 'Mark']]) {
    const p = await app.phone(who, '/games', { language, device, theme });
    check(`${language}: the button`, await seen(bug(p, name), 30_000));
    await sleep(2000);
    await bug(p, name).tap();
    check(`${language}: the report`, await seen(button(p, word), 20_000));
    await sleep(900);
    await shot(p, `bug-20-${language}-sheet`);
    await button(p, word).tap();
    await sleep(900);
    await shot(p, `bug-21-${language}-marks`);
  }
} catch (e) {
  check('to the end', false, String(e));
} finally {
  await app.stop();
}
