import type { GameLook, LookColors } from '../../../../core/theme/gameLook.ts';

/**
 * The themes of the okey table (docs/OKEY-TABLE.md, docs/GAME-STORE.md): one theme colours everything, the cloth to the very edge of the screen, its lines, the rack,
 * the buttons, the icons, the score card, the chat, the settings and the effects. `catpa` is everybody's; the others are goods of the store (slot `cloth`).
 * Pure data: the table, the store's pictures and the tests read it.
 */
export interface RackLook {
  /** Body from top to bottom, the line around it, the two wells the tiles stand in, and the lip under each. */
  body: readonly [string, string, string]; ring: string; shine: string; well: readonly [string, string]; lip: readonly [string, string, string];
}
export interface IconInk { /** Body, accent, and the eyes and edges drawn on them. */ a: string; b: string; d: string }
export interface OkeyTheme {
  /** Light in the middle, the colour, the dark at the edges. */
  cloth: readonly [string, string, string]; felt: number;
  line: string; lineSoft: string; field: string; grid: string;
  /** Words on plates and buttons, the quieter ones, and words straight on the cloth. */
  text: string; dim: string; label: string;
  plate: string; plateEdge: string;
  /** The chip that is on. */
  on: string; onEdge: string; onText: string;
  button: readonly [string, string]; panel: readonly [string, string]; tab: string; input: string;
  /** The thing to do. */
  go: readonly [string, string]; goEdge: string; goText: string; accent: string; danger: string;
  icon: IconInk; iconOn: IconInk;
  rack: RackLook;
  /** Backs of the tiles in the pile, for whoever wears no tiles of their own. */
  back: readonly [string, string];
  score: { frame: readonly [string, string]; edge: string; paper: string; now: string; line: string; ink: string; dim: string };
  /** The trail of the finger (young, old), its paws, the flame over a finished group (outside, inside), sparks. */
  fx: { trail: readonly [string, string]; paws: readonly [string, string]; flame: readonly [string, string]; spark: string; glow: string };
  look: Omit<GameLook, 'id' | 'font' | 'fontScale' | 'corners' | 'art'>;
}

const SIGNS = { success: '#8BE0A8', warning: '#F8C85A', danger: '#FFB3C1', info: '#A9D4FF' };
const look = (c: Omit<LookColors, keyof typeof SIGNS>): OkeyTheme['look'] => ({ isDark: true, colors: { ...SIGNS, ...c } });
const onGo = (d: string): IconInk => ({ a: d, b: d, d: '#FFFFFF' });

const catpa: OkeyTheme = {
  cloth: ['#8A45D6', '#57239A', '#351066'], felt: 0.06,
  line: '#C6F135', lineSoft: 'rgba(198,241,53,0.38)', field: 'rgba(24,6,50,0.5)', grid: 'rgba(240,225,255,0.13)',
  text: '#FBF7FF', dim: '#DCC8F5', label: '#F1E4FF', plate: 'rgba(29,10,55,0.9)', plateEdge: 'rgba(198,241,53,0.42)',
  on: '#C6F135', onEdge: '#ECFF9E', onText: '#1F0B38',
  button: ['#5A2A94', '#351359'], panel: ['#3B1767', '#1F0B38'], tab: 'rgba(255,255,255,0.08)', input: 'rgba(0,0,0,0.3)',
  go: ['#DDFB6B', '#A9D81C'], goEdge: '#ECFF9E', goText: '#1F0B38', accent: '#DDFB6B', danger: '#FFB3C1',
  icon: { a: '#F1E4FF', b: '#C6F135', d: '#1F0B38' }, iconOn: { a: '#2A1050', b: '#7B35C9', d: '#DDFB6B' },
  rack: { body: ['#A765F0', '#6F31B8', '#471A80'], ring: '#C6F135', shine: 'rgba(255,255,255,0.4)', well: ['#1C0838', '#34125F'], lip: ['#ECFFA0', '#B8E62B', '#7CA30F'] },
  back: ['#8A45D6', '#431A7D'],
  score: { frame: ['#8A45D6', '#4D1F8C'], edge: '#C6F135', paper: '#F8F3FF', now: '#E9F8B4', line: '#DDD0EE', ink: '#2A1050', dim: '#6B5A86' },
  fx: { trail: ['#DDA8FF', '#A9F03A'], paws: ['#C6F135', '#F1E4FF'], flame: ['#D66EFF', '#CDFA3C'], spark: '#FFE27A', glow: '#C6F135' },
  look: look({ ground: '#240D45', surface: '#331560', well: '#2A104F', raised: '#4A2183', line: '#4B2880', lineStrong: '#7149AE', ink: '#FBF7FF', inkSoft: '#DCC8F5', inkDim: '#BFA6E0', accent: '#C6F135', onAccent: '#1F0B38', accentInk: '#DDFB6B', header: '#4D1F8C', onHeader: '#FBF7FF', onHeaderDim: '#DCC8F5' }),
};

const emerald: OkeyTheme = {
  cloth: ['#1C8A63', '#0E5A41', '#083A2A'], felt: 0.12,
  line: '#E9C46A', lineSoft: 'rgba(233,196,106,0.45)', field: 'rgba(2,28,20,0.55)', grid: 'rgba(220,245,230,0.12)',
  text: '#F4F7F2', dim: '#CFE3D5', label: '#E6F5EA', plate: 'rgba(8,18,15,0.9)', plateEdge: 'rgba(233,196,106,0.5)',
  on: '#E9C46A', onEdge: '#FFF0B8', onText: '#13201B',
  button: ['#1D2F29', '#0D1714'], panel: ['#142722', '#0A1411'], tab: 'rgba(255,255,255,0.06)', input: 'rgba(0,0,0,0.4)',
  go: ['#FFE08F', '#DDAE45'], goEdge: '#FFF0B8', goText: '#1A1603', accent: '#FFE08F', danger: '#FFB3A8',
  icon: { a: '#F4F7F2', b: '#F0C95F', d: '#0D1714' }, iconOn: onGo('#1A1603'),
  rack: { body: ['#2A3431', '#0D1312', '#050808'], ring: '#E9C46A', shine: 'rgba(255,255,255,0.3)', well: ['#030605', '#16201D'], lip: ['#FFEBAF', '#D9AB47', '#8D6A1F'] },
  back: ['#1C8A63', '#07301F'],
  score: { frame: ['#1D4A3A', '#0A1F18'], edge: '#E9C46A', paper: '#F6FAF4', now: '#FBEDBE', line: '#CFE0D4', ink: '#12291F', dim: '#56705F' },
  fx: { trail: ['#FFF0B8', '#E0A93A'], paws: ['#FFD978', '#F4F7F2'], flame: ['#FF9D3C', '#FFE27A'], spark: '#FFF3C4', glow: '#E9C46A' },
  look: look({ ground: '#0A1713', surface: '#13261F', well: '#0E1E18', raised: '#1E3A30', line: '#23443A', lineStrong: '#3C6656', ink: '#F4F7F2', inkSoft: '#CFE3D5', inkDim: '#9FBBAA', accent: '#E9C46A', onAccent: '#1A1603', accentInk: '#FFE08F', header: '#0E5A41', onHeader: '#F4F7F2', onHeaderDim: '#CFE3D5' }),
};

const midnight: OkeyTheme = {
  cloth: ['#3A5BD0', '#22367F', '#131F52'], felt: 0.08,
  line: '#8FD3FF', lineSoft: 'rgba(143,211,255,0.35)', field: 'rgba(6,11,40,0.5)', grid: 'rgba(220,235,255,0.13)',
  text: '#F3F7FF', dim: '#C3D2F5', label: '#E3ECFF', plate: 'rgba(11,17,48,0.88)', plateEdge: 'rgba(143,211,255,0.42)',
  on: '#4CC9F0', onEdge: '#C9F2FF', onText: '#06122B',
  button: ['#2B3D86', '#18235A'], panel: ['#1A2558', '#0D1436'], tab: 'rgba(255,255,255,0.08)', input: 'rgba(0,0,0,0.3)',
  go: ['#8BE6FF', '#3FB6E8'], goEdge: '#C9F2FF', goText: '#06122B', accent: '#8BE6FF', danger: '#FFB3C1',
  icon: { a: '#EAF4FF', b: '#4CC9F0', d: '#0B1130' }, iconOn: onGo('#0B1130'),
  rack: { body: ['#DFE9FB', '#A9BBDD', '#7F93BD'], ring: '#F5F9FF', shine: 'rgba(255,255,255,0.9)', well: ['#1B2656', '#2D3D7D'], lip: ['#FFFFFF', '#C4D2EC', '#8496BD'] },
  back: ['#3A5BD0', '#16235C'],
  score: { frame: ['#3A5BD0', '#1A2864'], edge: '#8FD3FF', paper: '#F3F7FF', now: '#CDEFFF', line: '#CBD6F0', ink: '#111C48', dim: '#56638F' },
  fx: { trail: ['#E8F7FF', '#4CC9F0'], paws: ['#8BE6FF', '#FFFFFF'], flame: ['#5B8CFF', '#A8F0FF'], spark: '#E8F7FF', glow: '#8BE6FF' },
  look: look({ ground: '#0E1638', surface: '#18234F', well: '#131C43', raised: '#26366F', line: '#2C3D7A', lineStrong: '#4A61AC', ink: '#F3F7FF', inkSoft: '#C3D2F5', inkDim: '#9DB0DD', accent: '#4CC9F0', onAccent: '#06122B', accentInk: '#8BE6FF', header: '#22367F', onHeader: '#F3F7FF', onHeaderDim: '#C3D2F5' }),
};

const turquoise: OkeyTheme = {
  cloth: ['#8EE0DA', '#4FB9B8', '#2F9399'], felt: 0.07,
  line: '#FFFFFF', lineSoft: 'rgba(255,255,255,0.6)', field: 'rgba(6,78,88,0.42)', grid: 'rgba(255,255,255,0.2)',
  text: '#12343B', dim: '#4A6B72', label: '#0C3A42', plate: 'rgba(255,255,255,0.95)', plateEdge: 'rgba(18,90,100,0.35)',
  on: '#FF7A59', onEdge: '#FFD3C6', onText: '#2B0C04',
  button: ['#FFFFFF', '#E3EFEF'], panel: ['#F7FBFB', '#DDECEC'], tab: 'rgba(18,90,100,0.08)', input: 'rgba(18,90,100,0.1)',
  go: ['#FF9A7C', '#FF7A59'], goEdge: '#FFD3C6', goText: '#2B0C04', accent: '#B23A1B', danger: '#B3261E',
  icon: { a: '#1B5963', b: '#FF7A59', d: '#FFFFFF' }, iconOn: onGo('#2B0C04'),
  rack: { body: ['#FFFFFF', '#E4EDED', '#BFD0D2'], ring: '#FFFFFF', shine: 'rgba(255,255,255,1)', well: ['#1D6F78', '#2F919A'], lip: ['#FFFFFF', '#DCE8E9', '#A9BDC0'] },
  back: ['#4FB9B8', '#1D6F78'],
  score: { frame: ['#4FB9B8', '#23747C'], edge: '#FFFFFF', paper: '#FFFFFF', now: '#FFE3DA', line: '#CFE3E4', ink: '#12343B', dim: '#4A6B72' },
  fx: { trail: ['#FFFFFF', '#FF9A7C'], paws: ['#FF7A59', '#FFFFFF'], flame: ['#FF8A5C', '#FFF3D0'], spark: '#FFF6DC', glow: '#FFFFFF' },
  look: { isDark: false, colors: { ground: '#EEF6F6', surface: '#FFFFFF', well: '#E2EFEF', raised: '#F7FBFB', line: '#C6DCDD', lineStrong: '#8FB4B7', ink: '#12343B', inkSoft: '#37585F', inkDim: '#4A666C', accent: '#FF7A59', onAccent: '#2B0C04', accentInk: '#A83415', success: '#1B6B3C', warning: '#7A5200', danger: '#B3261E', info: '#1A5C94', header: '#1D6F78', onHeader: '#FFFFFF', onHeaderDim: '#E2F3F3' } },
};

/** The cloths sold before the themes: what was bought stays, and now colours the whole table as well. */
function older(x: { cloth: OkeyTheme['cloth']; plate: string; line: string; accent: string; button: OkeyTheme['button']; text?: string; dim: string; rack: OkeyTheme['rack']['body']; well: RackLook['well']; look: OkeyTheme['look'] }): OkeyTheme {
  const [hi, , lo] = x.cloth;
  const dark = x.button[1];
  return {
    ...emerald, cloth: x.cloth, felt: 0.08, line: x.line, lineSoft: `${x.line}66`, field: 'rgba(0,0,0,0.36)', grid: 'rgba(255,255,255,0.12)',
    text: x.text ?? '#FBF8F2', dim: x.dim, label: '#F6F3EC', plate: x.plate, plateEdge: `${x.line}80`, on: x.accent, onEdge: '#FFFFFF', onText: '#16110A',
    button: x.button, panel: x.button, accent: x.accent, go: [x.accent, x.line], goEdge: '#FFFFFF', goText: '#16110A', danger: '#FFD3DB',
    icon: { a: '#FBF8F2', b: x.accent, d: dark }, iconOn: onGo('#16110A'),
    rack: { body: x.rack, ring: x.line, shine: 'rgba(255,255,255,0.35)', well: x.well, lip: ['#FFFFFF', x.accent, x.line] }, back: [hi, lo],
    score: { frame: [x.cloth[1], lo], edge: x.line, paper: '#FBFAF6', now: '#FBEDBE', line: '#DDD9CE', ink: '#221E1A', dim: '#66604F' },
    fx: { trail: ['#FFFFFF', x.accent], paws: [x.accent, '#FFFFFF'], flame: [x.line, x.accent], spark: '#FFF3C4', glow: x.accent }, look: x.look,
  };
}
const green = older({
  cloth: ['#35A35C', '#1C7A42', '#0C4A27'], plate: 'rgba(6,32,18,0.9)', line: '#BFE7A0', accent: '#E3F7B8', button: ['#1F6B3E', '#0E3F23'], dim: '#CDEBD2', rack: ['#4FB56F', '#258449', '#12552C'], well: ['#062713', '#114A28'],
  look: look({ ground: '#0A2A17', surface: '#113D23', well: '#0D331D', raised: '#1B5632', line: '#1F5C37', lineStrong: '#3B8557', ink: '#F7FBF2', inkSoft: '#CDEBD2', inkDim: '#A3CBAC', accent: '#CDEFA4', onAccent: '#122A10', accentInk: '#DDF6BC', header: '#14592F', onHeader: '#F7FBF2', onHeaderDim: '#CDEBD2' }),
});
const burgundy = older({
  cloth: ['#B23358', '#7E1F3D', '#4C0E23'], plate: 'rgba(38,8,18,0.9)', line: '#F2B6A0', accent: '#FFD9CB', button: ['#7C2440', '#4A1024'], dim: '#F3C9D2', rack: ['#C64B6D', '#8E2747', '#56122A'], well: ['#26060F', '#4A1022'],
  look: look({ ground: '#2E0A17', surface: '#451225', well: '#390E1E', raised: '#611C36', line: '#672039', lineStrong: '#964260', ink: '#FFF5F6', inkSoft: '#F3C9D2', inkDim: '#D6A3AF', accent: '#FFC7B2', onAccent: '#33100F', accentInk: '#FFD9CB', header: '#6C1A35', onHeader: '#FFF5F6', onHeaderDim: '#F3C9D2' }),
});
const violet = older({
  cloth: ['#7C6CE0', '#4C3DA8', '#2A2068'], plate: 'rgba(22,16,58,0.9)', line: '#F4B8E4', accent: '#FFD9F3', button: ['#4B3CA0', '#2A2066'], dim: '#D5CDF7', rack: ['#E3DCFF', '#B3A6EC', '#8273CB'], well: ['#1B1448', '#33297A'],
  look: look({ ground: '#1A1342', surface: '#281E5E', well: '#211850', raised: '#3A2E80', line: '#3E3287', lineStrong: '#6557B8', ink: '#F9F6FF', inkSoft: '#D5CDF7', inkDim: '#B0A5E0', accent: '#F6BCE6', onAccent: '#30102A', accentInk: '#FFD9F3', header: '#4338A0', onHeader: '#F9F6FF', onHeaderDim: '#D5CDF7' }),
});
const black = older({
  cloth: ['#4A4F5E', '#2A2D37', '#14161C'], plate: 'rgba(8,9,12,0.9)', line: '#C9CED9', accent: '#F4F6FA', button: ['#363A46', '#1D2027'], dim: '#C9CED9', rack: ['#565C6C', '#2E323D', '#14161B'], well: ['#08090C', '#1D2027'],
  look: look({ ground: '#121419', surface: '#1E2129', well: '#181A21', raised: '#2E323D', line: '#333845', lineStrong: '#5A6173', ink: '#F7F8FA', inkSoft: '#C9CED9', inkDim: '#A0A7B6', accent: '#E3E7EF', onAccent: '#14161B', accentInk: '#F4F6FA', header: '#2A2D37', onHeader: '#F7F8FA', onHeaderDim: '#C9CED9' }),
});
const gold = older({
  cloth: ['#F2C64A', '#C08F18', '#8A6208'], plate: 'rgba(38,26,2,0.9)', line: '#FFF0B8', accent: '#FFF6D6', button: ['#6E4F0C', '#3F2C04'], dim: '#F6E3AE', rack: ['#FFF0B0', '#E8B62C', '#A87A14'], well: ['#3A2804', '#64480A'],
  look: look({ ground: '#2A1E04', surface: '#3E2D08', well: '#332506', raised: '#574010', line: '#5F4713', lineStrong: '#8F6E26', ink: '#FFFBEF', inkSoft: '#F6E3AE', inkDim: '#D5BD7E', accent: '#FFD95A', onAccent: '#2A1E04', accentInk: '#FFE891', header: '#6E4F0C', onHeader: '#FFFBEF', onHeaderDim: '#F6E3AE' }),
});

export const DEFAULT_THEME = 'catpa';
/** Value of the slot `cloth` -> the theme it brings. */
export const CLOTHS: Readonly<Record<string, OkeyTheme>> = { catpa, emerald, midnight, turquoise, green, burgundy, violet, black, gold };
export const themeOf = (cloth: string | undefined): OkeyTheme => CLOTHS[cloth ?? ''] ?? catpa;
