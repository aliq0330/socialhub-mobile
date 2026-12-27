// Draws the small things that fly round Catpa in the stickers, Catpa's profile frame and the app icon, from the drawings below.
//   node tools/mascot/sprites.cjs <out folder>        (needs playwright)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const out = process.argv[2];
const { icon, mark, mono, frame } = require('./drawings.cjs');

const grad = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const svg = (body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs>${defs}</defs>${body}</svg>`;
const HEART = 'M50 88 C18 66 8 48 8 33 C8 18 19 9 31 9 C40 9 47 14 50 22 C53 14 60 9 69 9 C81 9 92 18 92 33 C92 48 82 66 50 88Z';
const STAR = 'M50 6 L62 36 L94 39 L69 60 L77 92 L50 74 L23 92 L31 60 L6 39 L38 36Z';
const letter = (t, a, b, size = 92) => svg(`<text x="50" y="82" text-anchor="middle" font-family="Liberation Sans, Arial, sans-serif" font-weight="900" font-size="${size}" fill="url(#g)" stroke="#fff" stroke-width="9" paint-order="stroke" stroke-linejoin="round">${t}</text>`, grad('g', a, b));
const SPRITES = {
  heart: svg(`<path d="${HEART}" fill="url(#g)"/><ellipse cx="30" cy="27" rx="10" ry="7" fill="#fff" opacity=".7" transform="rotate(-35 30 27)"/>`, grad('g', '#FF7FB4', '#F0287A')),
  star: svg(`<path d="${STAR}" fill="url(#g)" stroke="url(#g)" stroke-width="9" stroke-linejoin="round"/><ellipse cx="42" cy="38" rx="8" ry="5" fill="#fff" opacity=".7" transform="rotate(-35 42 38)"/>`, grad('g', '#FFE46B', '#FFA514')),
  spark: svg('<path d="M50 4 C54 38 62 46 96 50 C62 54 54 62 50 96 C46 62 38 54 4 50 C38 46 46 38 50 4Z" fill="#FFD84A" stroke="#FFB020" stroke-width="6"/>'),
  note: svg('<path d="M38 74 V20 L82 10 V62" fill="none" stroke="url(#g)" stroke-width="10" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="27" cy="76" rx="16" ry="12" fill="#8A2BE2"/><ellipse cx="71" cy="65" rx="16" ry="12" fill="#8A2BE2"/>', grad('g', '#C6F02B', '#8A2BE2')),
  z: letter('Z', '#B78CFF', '#6A12D6'),
  question: letter('?', '#D9FF4A', '#8FD400'),
  drop: svg('<path d="M50 6 C66 34 82 48 82 66 C82 84 68 96 50 96 C32 96 18 84 18 66 C18 48 34 34 50 6Z" fill="url(#g)"/><ellipse cx="38" cy="66" rx="7" ry="13" fill="#fff" opacity=".75"/>', grad('g', '#BDF0FF', '#2BA8F0')),
  flame: svg('<path d="M50 4 C58 26 84 40 84 66 C84 86 68 97 50 97 C32 97 16 86 16 66 C16 50 26 44 30 28 C38 34 40 40 41 46 C48 36 52 22 50 4Z" fill="url(#g)"/><path d="M50 50 C56 62 66 66 66 78 C66 88 59 93 50 93 C41 93 34 88 34 78 C34 68 46 64 50 50Z" fill="#FFE46B"/>', grad('g', '#FFB02E', '#FF4B1F')),
  ray: svg('<rect x="34" y="10" width="32" height="80" rx="16" fill="url(#g)"/>', grad('g', '#FFD84A', '#FFA514')),
  bang: svg('<path d="M40 8 C42 32 32 42 8 40 M60 8 C58 32 68 42 92 40 M40 92 C42 68 32 58 8 60 M60 92 C58 68 68 58 92 60" fill="none" stroke="#FF3B4E" stroke-width="13" stroke-linecap="round"/>'),
  puff: svg('<path d="M24 78 C6 78 4 54 22 50 C20 30 46 22 54 38 C66 26 86 36 80 52 C98 56 94 78 76 78Z" fill="#fff" stroke="#D9D2EA" stroke-width="4"/>'),
  steam: svg('<path d="M50 94 C26 72 72 56 50 34 C42 24 46 14 54 6" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" filter="url(#b)"/>', '<filter id="b"><feGaussianBlur stdDeviation="4"/></filter>'),
  sun: svg(`${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="45" y="3" width="10" height="17" rx="5" fill="#FFA514" transform="rotate(${a} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="25" fill="url(#g)"/>`, grad('g', '#FFE46B', '#FFB52E')),
  flower: svg(`${[0, 72, 144, 216, 288].map((a) => `<circle cx="50" cy="26" r="19" fill="#FF8FC0" transform="rotate(${a} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="15" fill="#FFD84A"/>`),
  dot: svg('<circle cx="50" cy="50" r="40" fill="url(#g)" stroke="#fff" stroke-width="8"/>', grad('g', '#B78CFF', '#6A12D6')),
  paper1: svg('<rect x="22" y="34" width="56" height="32" rx="8" fill="#C6F02B"/>'), paper2: svg('<rect x="22" y="34" width="56" height="32" rx="8" fill="#FF5CA8"/>'),
  paper3: svg('<rect x="22" y="34" width="56" height="32" rx="8" fill="#FFC933"/>'), paper4: svg('<rect x="22" y="34" width="56" height="32" rx="8" fill="#38C6FF"/>'),
};
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (name, body, size) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${body}`);
    await page.screenshot({ path: path.join(out, `${name}.png`), omitBackground: true });
  };
  for (const [name, body] of Object.entries(SPRITES)) await shot(name, body, 160);
  await shot('app-icon', icon(), 1024);
  await shot('app-mark', mark(1.08), 1024);
  await shot('app-foreground', mark(0.62), 1024);
  await shot('app-mono', mono(0.62), 1024);
  await shot('app-frame', frame(), 800);
  await browser.close();
})();
