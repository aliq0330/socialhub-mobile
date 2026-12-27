// Catpa's head, drawn by hand from the owner's logo board: the app icon, the splash picture, Android's layers and the profile frame.
const SIL = 'M232 392 C214 300 222 190 262 178 C306 166 372 214 418 262 C478 242 546 242 606 262 C652 214 718 166 762 178 C802 190 810 300 792 392 C858 402 894 456 894 536 C894 620 858 676 794 682 C740 782 632 836 512 836 C392 836 284 782 230 682 C166 676 130 620 130 536 C130 456 166 402 232 392Z';
const FACE = `<path d="M232 392 C214 300 222 190 262 178 C306 166 372 214 418 262 C478 242 546 242 606 262 C652 214 718 166 762 178 C802 190 810 300 792 392 C858 402 894 456 894 536 C894 620 858 676 794 682 C740 782 632 836 512 836 C392 836 284 782 230 682 C166 676 130 620 130 536 C130 456 166 402 232 392Z" fill="#fff" stroke="#fff" stroke-width="64" stroke-linejoin="round"/>
  <path d="M250 420 C222 300 226 196 264 184 C312 172 390 232 436 290Z" fill="#5A0F9E"/><path d="M774 420 C802 300 798 196 760 184 C712 172 634 232 588 290Z" fill="#5A0F9E"/>
  <path d="M276 346 C262 292 264 246 280 236 C304 232 346 262 370 288Z" fill="#FF8FC0"/><path d="M748 346 C762 292 760 246 744 236 C720 232 678 262 654 288Z" fill="#FF8FC0"/>
  <path d="M222 470 C240 170 784 170 802 470" fill="none" stroke="#C6F02B" stroke-width="44"/>
  <ellipse cx="512" cy="546" rx="306" ry="284" fill="#5A0F9E"/>
  <path d="M512 540 C560 540 574 592 632 602 C700 616 708 700 652 754 C612 790 562 806 512 806 C462 806 412 790 372 754 C316 700 324 616 392 602 C450 592 464 540 512 540Z" fill="#fff"/>
  <path d="M404 300 C470 300 520 268 540 204 C592 246 596 294 578 326 C602 324 622 312 634 296 C640 366 580 420 500 442 C510 384 470 330 404 300Z" fill="#C6F02B" stroke="#5A0F9E" stroke-width="22" stroke-linejoin="round" paint-order="stroke"/>
  <rect x="136" y="400" width="112" height="276" rx="56" fill="#5A0F9E"/><rect x="776" y="400" width="112" height="276" rx="56" fill="#5A0F9E"/>
  <rect x="166" y="438" width="56" height="200" rx="28" fill="#C6F02B"/><rect x="802" y="438" width="56" height="200" rx="28" fill="#C6F02B"/>
  <ellipse cx="386" cy="510" rx="56" ry="68" fill="#fff"/><ellipse cx="392" cy="518" rx="40" ry="52" fill="#26043F"/><circle cx="408" cy="496" r="17" fill="#fff"/><circle cx="378" cy="546" r="9" fill="#C6F02B"/>
  <path d="M584 530 C606 478 676 478 698 530" fill="none" stroke="#fff" stroke-width="32" stroke-linecap="round"/>
  <path d="M482 604 H542 C556 604 556 622 544 630 L524 642 Q512 648 500 642 L480 630 C468 622 468 604 482 604Z" fill="#FF8FC0"/>
  <path d="M432 664 Q472 684 512 660 Q552 684 592 664 C592 736 556 774 512 774 C468 774 432 736 432 664Z" fill="#3B0066"/><path d="M462 748 C486 720 538 720 562 748 C548 766 532 774 512 774 C492 774 476 766 462 748Z" fill="#FF8FC0"/>`;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${body}</svg>`;
const at = (scale, body) => `<g transform="translate(512 512) scale(${scale}) translate(-512 -507)">${body}</g>`;
const GROUND = '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9A3BFF"/><stop offset="1" stop-color="#6A12D6"/></linearGradient></defs><rect width="1024" height="1024" fill="url(#g)"/>';
const icon = () => svg(GROUND + at(0.98, FACE));
const mark = (scale) => svg(at(scale, FACE));
// One colour (Android's themed icons): the head as a shape, its features cut out.
const mono = (scale) => svg(`<mask id="m">${at(scale, `<path d="${SIL}" fill="#fff"/><g fill="#000">
  <path d="M276 336 C262 292 264 246 280 236 C304 232 346 262 370 286Z"/><path d="M748 336 C762 292 760 246 744 236 C720 232 678 262 654 286Z"/>
  <ellipse cx="392" cy="520" rx="46" ry="60"/><path d="M584 536 C606 484 676 484 698 536" fill="none" stroke="#000" stroke-width="34" stroke-linecap="round"/>
  <path d="M432 640 Q512 672 592 640 C592 720 556 756 512 756 C468 756 432 720 432 640Z"/>
  <path d="M238 424 C208 500 208 580 238 652 M786 424 C816 500 816 580 786 652" fill="none" stroke="#000" stroke-width="26" stroke-linecap="round"/></g>`)}</mask><rect width="1024" height="1024" fill="#fff" mask="url(#m)"/>`);
// The profile frame: a ring with ears, headphones and a paw. Its hole is `FRAME_HOLE` (0.645) of the width.
const frame = () => {
  const pad = (x, y, rx, ry, a) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#FF8FC0" transform="rotate(${a} ${x} ${y})"/>`;
  return svg(`<defs><linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#A54BFF"/><stop offset="1" stop-color="#5A0F9E"/></linearGradient><linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E4FF6E"/><stop offset="1" stop-color="#A9D80E"/></linearGradient></defs>
  <g id="e"><path d="M188 330 C150 190 168 66 214 54 C268 42 372 104 424 168Z" fill="url(#r)"/><path d="M226 256 C206 178 212 116 234 108 C262 104 320 140 350 172Z" fill="#FF8FC0"/></g>
  <g transform="translate(1024 0) scale(-1 1)"><path d="M188 330 C150 190 168 66 214 54 C268 42 372 104 424 168Z" fill="url(#r)"/><path d="M226 256 C206 178 212 116 234 108 C262 104 320 140 350 172Z" fill="#FF8FC0"/></g>
  <circle cx="512" cy="512" r="368" fill="none" stroke="url(#r)" stroke-width="66"/><circle cx="512" cy="512" r="342" fill="none" stroke="url(#l)" stroke-width="16"/>
  <path d="M236 292 A354 354 0 0 1 470 160" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" opacity=".55"/>
  ${[104, 920].map((x) => `<rect x="${x - 50}" y="396" width="100" height="232" rx="50" fill="url(#r)"/><rect x="${x - 22}" y="436" width="44" height="152" rx="22" fill="url(#l)"/>`).join('')}
  <path d="M440 112 C500 116 548 96 570 40 C620 82 620 124 600 152 C624 152 640 142 652 128 C656 190 600 238 526 252 C536 204 500 144 440 112Z" fill="url(#l)" stroke="#5A0F9E" stroke-width="16" stroke-linejoin="round" paint-order="stroke"/>
  <circle cx="512" cy="892" r="84" fill="#fff" stroke="url(#r)" stroke-width="16"/><path d="M512 884 C548 884 566 912 554 932 C544 948 528 938 512 938 C496 938 480 948 470 932 C458 912 476 884 512 884Z" fill="#FF8FC0"/>
  ${pad(462, 884, 13, 18, -28)}${pad(492, 856, 14, 20, -8)}${pad(532, 856, 14, 20, 8)}${pad(562, 884, 13, 18, 28)}`);
};
module.exports = { icon, mark, mono, frame };
