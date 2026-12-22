/**
 * Every pose of the NIGHTFALL soldiers and of the first-person hands on contact sheets, drawn by the game's own code in plain light (headless Chromium).
 * Look at these after any change to characters.ts, limbs.ts, grips.ts, viewmodel.ts or the clips.
 *   node tools/nightfall/preview/poses.cjs <out dir> [sheet ...]     sheets: time weapons grip move aim act hands pistols holds reload
 */
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { bundle, serve } = require('./serve.cjs');

const GUNS = ['volk', 'talon', 'hornet', 'longbow', 'breacher', 'viper', 'judge', 'knife'];
const D = { team: 'defenders', id: 0 };
const A = { team: 'attackers', id: 0 };
const who = [D, { ...D, id: 1 }, A, { ...A, id: 1 }];
/** sheet: [columns, kind, width, height, cases] */
const SHEETS = {
  // The same soldier standing still for longer and longer: every picture of a row has to look alike.
  time: [6, 'soldier', 260, 340, who.flatMap((w, i) => [0.5, 2, 5, 11, 20, 33].map((after) => ({ ...w, held: ['volk', 'viper', 'talon', 'hornet'][i], after, crouch: i === 3 ? 1 : 0 })))],
  weapons: [8, 'soldier', 300, 300, [35, -60, 180].flatMap((from, i) => GUNS.map((held) => ({ ...who[i + 1], held, after: 1, from, close: true })))],
  // Both hands from close by: from the left front, from the right, from below.
  grip: [7, 'soldier', 340, 260, [[1.15, 1.6, 1.35], [-1.35, 1.55, 0.5], [0.45, 0.75, 1.2]].flatMap((eye, i) => GUNS.slice(0, 7).map((held) => ({ ...(i === 1 ? A : D), held, after: 1, eye, at: [-0.08, 1.4, GUNS.indexOf(held) > 4 ? 0.42 : 0.5] })))],
  move: [6, 'soldier', 260, 340, who.slice(0, 3).flatMap((w, i) => [[1.4, 0], [3.4, 0], [6.2, 0], [-2.4, 0], [0, 3], [2.4, -2.4]].map((go) => ({ ...w, go, held: ['volk', 'viper', 'breacher'][i], after: 1.3 })))],
  aim: [6, 'soldier', 260, 340, [0, 1].flatMap((crouch) => [-1, -0.45, 0, 0.45, 1, 0].map((pitch, k) => ({ ...who[k % 4], held: k % 2 ? 'viper' : 'talon', pitch, crouch, from: -90, after: 1.5 + k })))],
  act: [6, 'soldier', 260, 340, [
    ...[0.4, 1, 1.7].map((after) => ({ ...D, held: 'talon', flags: ['RELOAD'], after })), { ...A, held: 'viper', flags: ['RELOAD'], after: 0.9 }, { ...A, held: 'bomb', flags: ['PLANT'], after: 2 }, { ...D, held: 'volk', flags: ['DEFUSE'], after: 2 },
    { ...D, held: 'he', after: 1 }, { ...A, held: 'bomb', after: 1 }, { ...A, held: 'volk', flags: ['FIRE'], after: 1.1 }, { ...A, held: 'knife', flags: ['FIRE'], after: 1.1 }, { ...D, held: 'hornet', crouch: 1, go: [1.4, 0], after: 1.4 }, { ...D, held: 'judge', crouch: 1, after: 3 },
  ]],
  hands: [4, 'hands', 480, 222, [...GUNS.map((held) => ({ team: 'defenders', held })), ...GUNS.map((held) => ({ team: 'attackers', held })), ...['he', 'smoke', 'bomb'].map((held) => ({ team: 'attackers', held }))]],
  pistols: [4, 'hands', 480, 222, ['attackers', 'defenders'].flatMap((team) => ['viper', 'judge'].flatMap((held) => [{}, { fired: 4 }, { aim: 1 }, { reload: 0.35 }].map((c) => ({ team, held, ...c }))))],
  // The same hands as the player sees them, from the left, from the right and from above.
  holds: [4, 'hands', 600, 380, ['viper', 'judge', 'talon', 'breacher', 'knife'].flatMap((held, i) => [{}, { eye: [-0.55, -0.1, -0.5] }, { eye: [0.75, -0.05, -0.45] }, { eye: [0.1, 0.5, -0.3] }].map((c) => ({ team: i % 2 ? 'defenders' : 'attackers', held, fov: c.eye ? 42 : 40, at: c.eye ? [0.1, -0.18, -0.52] : [0.08, -0.14, -0.6], ...c })))],
  reload: [4, 'hands', 480, 222, [...['talon', 'viper', 'breacher'].flatMap((held) => [0.12, 0.35, 0.6, 0.8].map((reload) => ({ team: 'defenders', held, reload }))), ...['talon', 'viper', 'hornet', 'judge'].map((held) => ({ team: 'attackers', held, aim: 1 })), ...['volk', 'viper', 'breacher', 'longbow'].map((held) => ({ team: 'attackers', held, speed: 6.2 }))]],
};

(async () => {
  const [out, ...ask] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const js = await bundle(path.join(__dirname, 'poses.page.ts'));
  const srv = serve(http, js);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  await Promise.all(
    (ask.length ? ask : Object.keys(SHEETS)).map(async (name) => {
      const [cols, kind, w, h, cases] = SHEETS[name];
      const pg = await b.newPage({ viewport: { width: w * cols, height: h * Math.ceil(cases.length / cols) } });
      pg.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log(name, m.text().slice(0, 600)));
      pg.on('pageerror', (e) => console.log(name, String(e.stack).slice(0, 900)));
      await pg.goto(`http://localhost:${srv.address().port}/`);
      await pg.waitForFunction('window.ready');
      await pg.evaluate((a) => window.start(...a), [w, h]);
      const urls = [];
      for (const c of cases) urls.push(await pg.evaluate(([k, x]) => window[k](x), [kind, c]));
      await pg.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},${w}px)">${urls.map((u) => `<img src="${u}" style="display:block">`).join('')}`);
      await pg.waitForTimeout(100);
      await pg.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 88 });
      await pg.close();
      console.log(name, cases.length);
    }),
  );
  await b.close();
  srv.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
