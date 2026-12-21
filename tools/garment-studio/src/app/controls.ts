/**
 * The studio's controls as data: every slider (label, range, unit, which slots it applies to), the presets, the history and the
 * garment id. Pure: no DOM, so it is tested with node.
 */
import { defaultParams, type FitParams, type Slot } from '../engine/params.ts';

export type Tab = 'place' | 'fit' | 'cut' | 'look' | 'brush' | 'send';

export interface Slider {
  key: keyof FitParams;
  tab: Tab;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  /** shown value = stored value * scale, with the unit */
  scale: number;
  unit: string;
  digits: number;
  slots: readonly Slot[];
  /** a cut: off at 0, a switch turns it on at `on` */
  cut?: { on: (slot: Slot) => number };
  /** only for a garment from a file, or only for one made from the body ("Bedenden üret"); both when absent */
  only?: 'file' | 'made';
  /** 0 is kept as "the default" when read back (a made garment's cut heights before the body measured them) */
  zeroDefault?: true;
}

const ALL: readonly Slot[] = ['top', 'bottom', 'shoes', 'hair'];
const CLOTH: readonly Slot[] = ['top', 'bottom'];

export const SLIDERS: readonly Slider[] = [
  { key: 'scale', tab: 'place', label: 'Ölçek', hint: 'Otomatik ölçeğin üstüne çarpan', min: 0.7, max: 1.4, step: 0.005, scale: 1, unit: '×', digits: 3, slots: ALL, only: 'file' },
  { key: 'widthScale', tab: 'place', label: 'Genişlik', hint: 'Yalnız yana doğru', min: 0.8, max: 1.3, step: 0.005, scale: 1, unit: '×', digits: 3, slots: ALL, only: 'file' },
  { key: 'depthScale', tab: 'place', label: 'Derinlik', hint: 'Önden arkaya kalınlık', min: 0.7, max: 1.4, step: 0.005, scale: 1, unit: '×', digits: 3, slots: ALL, only: 'file' },
  { key: 'lengthScale', tab: 'place', label: 'Boy', hint: 'Üst: koltuk altından aşağısı · Alt: ağdan aşağısı · Saç: tepeden aşağısı', min: 0.7, max: 1.5, step: 0.005, scale: 1, unit: '×', digits: 3, slots: ['top', 'bottom', 'hair'], only: 'file' },
  { key: 'offsetY', tab: 'place', label: 'Yükseklik', hint: 'Yukarı / aşağı', min: -0.08, max: 0.08, step: 0.001, scale: 100, unit: 'cm', digits: 1, slots: ALL, only: 'file' },
  { key: 'offsetZ', tab: 'place', label: 'İleri – geri', hint: 'Öne / arkaya', min: -0.06, max: 0.06, step: 0.001, scale: 100, unit: 'cm', digits: 1, slots: ALL, only: 'file' },
  { key: 'offsetX', tab: 'place', label: 'Yana', hint: 'Sola / sağa', min: -0.04, max: 0.04, step: 0.001, scale: 100, unit: 'cm', digits: 1, slots: ALL, only: 'file' },
  { key: 'rotY', tab: 'place', label: 'Dönüş', hint: 'Dosya ters bakıyorsa 180°', min: -180, max: 180, step: 1, scale: 1, unit: '°', digits: 0, slots: ALL, only: 'file' },
  { key: 'limbAngle', tab: 'place', label: 'Kol / paça açısı', hint: '+ yukarı ya da dışa', min: -20, max: 20, step: 0.5, scale: 1, unit: '°', digits: 1, slots: CLOTH, only: 'file' },
  { key: 'limbScale', tab: 'place', label: 'Kol / paça kalınlığı', hint: 'Kesitin çarpanı', min: 0.7, max: 1.5, step: 0.01, scale: 1, unit: '×', digits: 2, slots: CLOTH, only: 'file' },
  { key: 'ease', tab: 'fit', label: 'Deri payı', hint: 'Kumaşın deriden en az uzaklığı', min: 0, max: 0.025, step: 0.0005, scale: 1000, unit: 'mm', digits: 1, slots: ALL },
  { key: 'hemEase', tab: 'fit', label: 'Etek / paça payı', hint: 'Alt kenara doğru artan ek pay', min: 0, max: 0.03, step: 0.0005, scale: 1000, unit: 'mm', digits: 1, slots: CLOTH },
  { key: 'looseness', tab: 'fit', label: 'Serbestlik', hint: '0: bedene sarar · 1: giysinin kendi biçimi kalır', min: 0, max: 1, step: 0.01, scale: 100, unit: '%', digits: 0, slots: CLOTH, only: 'file' },
  { key: 'smooth', tab: 'fit', label: 'Yumuşatma', hint: 'Yüzeyin düzeltme turu', min: 0, max: 30, step: 1, scale: 1, unit: 'tur', digits: 0, slots: CLOTH },
  { key: 'drape', tab: 'fit', label: 'Dökülme', hint: 'Göğüsten bele düz inen kumaş (en çok)', min: 0, max: 0.04, step: 0.001, scale: 1000, unit: 'mm', digits: 0, slots: ['top'] },
  { key: 'armSpread', tab: 'fit', label: 'Kol açıklığı', hint: 'Kalın giysi: kollar gövdeden bu kadar açılır (uygulama her karede uygular); puf mont 6–8°', min: 0, max: 15, step: 0.5, scale: 1, unit: '°', digits: 1, slots: ['top'] },
  { key: 'flare', tab: 'fit', label: 'Etek açılımı', hint: 'Bacakların altında etek, her metrede bu kadar genişler (A kesim)', min: 0, max: 0.3, step: 0.005, scale: 100, unit: 'cm/m', digits: 1, slots: ['top'], only: 'made' },
  { key: 'triangles', tab: 'fit', label: 'Üçgen bütçesi', hint: 'En çok 12 000; az üçgen küçük dosya', min: 3000, max: 12000, step: 250, scale: 1, unit: '', digits: 0, slots: ALL },
  { key: 'upperEdge', tab: 'cut', label: 'Yaka / bel yüksekliği', hint: 'Üst: yakanın yerden yüksekliği · Alt: belin yerden yüksekliği', min: 0.85, max: 1.75, step: 0.005, scale: 100, unit: 'cm', digits: 1, slots: CLOTH, only: 'made', zeroDefault: true },
  { key: 'hemCut', tab: 'cut', label: 'Etek boyu', hint: 'Alt kenarın yerden yüksekliği', min: 0.75, max: 1.3, step: 0.005, scale: 100, unit: 'cm', digits: 1, slots: ['top'], cut: { on: () => 1.0 } },
  { key: 'sleeveCut', tab: 'cut', label: 'Kol boyu', hint: 'Omuz ekleminden', min: 0.05, max: 0.55, step: 0.005, scale: 100, unit: 'cm', digits: 1, slots: ['top'], cut: { on: () => 0.25 } },
  { key: 'legCut', tab: 'cut', label: 'Paça yüksekliği', hint: 'Paçanın yerden yüksekliği', min: 0.03, max: 0.6, step: 0.005, scale: 100, unit: 'cm', digits: 1, slots: ['bottom'], cut: { on: () => 0.08 } },
  { key: 'detail', tab: 'look', label: 'Dikiş ve kıvrım detayı', hint: 'Dosyanın ince geometrisi (dikiş, ribana, kıvrım) normal haritaya işlenir; 0 = kapalı', min: 0, max: 2, step: 0.05, scale: 100, unit: '%', digits: 0, slots: ALL },
  { key: 'quiltSpacing', tab: 'look', label: 'Kapitone aralığı', hint: 'Puf montun dikişli kanalları bu aralıkla; 0 = düz kumaş', min: 0, max: 0.15, step: 0.005, scale: 100, unit: 'cm', digits: 1, slots: CLOTH, only: 'made' },
  { key: 'quiltDepth', tab: 'look', label: 'Kapitone kabarıklığı', hint: 'Kanalların geometride ne kadar kabardığı (gölgesi normal haritada)', min: 0, max: 0.008, step: 0.0005, scale: 1000, unit: 'mm', digits: 1, slots: CLOTH, only: 'made' },
  { key: 'roughness', tab: 'look', label: 'Pürüzlülük', hint: 'Mat ↔ parlak', min: 0, max: 1, step: 0.01, scale: 100, unit: '%', digits: 0, slots: ALL },
  { key: 'metalness', tab: 'look', label: 'Metalik', hint: 'Kumaşta 0', min: 0, max: 1, step: 0.01, scale: 100, unit: '%', digits: 0, slots: ALL },
];

export function slidersFor(tab: Tab, slot: Slot, made = false): Slider[] {
  return SLIDERS.filter((s) => s.tab === tab && s.slots.includes(slot) && (!s.only || (s.only === 'made') === made));
}

export interface Preset {
  id: string;
  label: string;
  slots: readonly Slot[];
  /** the fit keys it changes (the rest of the settings stay) */
  apply: (slot: Slot) => Partial<FitParams>;
}

export const PRESETS: readonly Preset[] = [
  { id: 'snug', label: 'Dar', slots: CLOTH, apply: () => ({ ease: 0.005, hemEase: 0.006, looseness: 0.05, drape: 0, widthScale: 1 }) },
  {
    id: 'regular', label: 'Normal', slots: CLOTH, apply: (slot) => {
      const d = defaultParams(slot);
      return { ease: d.ease, hemEase: d.hemEase, looseness: d.looseness, drape: d.drape, widthScale: d.widthScale };
    },
  },
  { id: 'relaxed', label: 'Bol', slots: CLOTH, apply: () => ({ ease: 0.014, hemEase: 0.02, looseness: 0.45, drape: 0.02, widthScale: 1 }) },
  { id: 'oversize', label: 'Çok bol', slots: ['top'], apply: () => ({ ease: 0.02, hemEase: 0.028, looseness: 0.7, drape: 0.035, widthScale: 1.06 }) },
];

/** Undo / redo over whole parameter sets (one entry per finished change, not per slider tick). */
export class History<T> {
  private past: string[] = [];
  private future: string[] = [];
  private now: string;
  private limit: number;

  constructor(initial: T, limit = 80) {
    this.now = JSON.stringify(initial);
    this.limit = limit;
  }

  get current(): T {
    return JSON.parse(this.now) as T;
  }

  commit(next: T): boolean {
    const s = JSON.stringify(next);
    if (s === this.now) return false;
    this.past.push(this.now);
    if (this.past.length > this.limit) this.past.shift();
    this.now = s;
    this.future = [];
    return true;
  }

  undo(): T | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(this.now);
    this.now = prev;
    return this.current;
  }

  redo(): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(this.now);
    this.now = next;
    return this.current;
  }

  reset(to: T): void {
    this.past = [];
    this.future = [];
    this.now = JSON.stringify(to);
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }
}

const TR_MAP: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', i̇: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

/** The id's last part from a name: lower case ASCII words joined by "_" (Turkish letters folded). */
export function slugify(name: string): string {
  return name
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşüâîû]|i̇/g, (c) => TR_MAP[c] ?? c)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40)
    .replace(/_+$/g, '');
}

export function garmentId(sex: 'female' | 'male', slot: Slot, suffix: string): string {
  const s = slugify(suffix);
  return s ? `${sex}_${slot}_${s}` : '';
}

/** Ranges in which a stored settings value is accepted when read back (old browser data, a hot reload). */
export function sanitiseParams(slot: Slot, raw: unknown): FitParams {
  const base = defaultParams(slot);
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const out: FitParams = { ...base };
  for (const s of SLIDERS) {
    const v = r[s.key];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    if ((s.cut || s.zeroDefault) && v === 0) {
      (out as unknown as Record<string, number>)[s.key] = 0;
      continue;
    }
    (out as unknown as Record<string, number>)[s.key] = Math.min(s.max, Math.max(s.min, v));
  }
  if (typeof r.straightEdges === 'boolean') out.straightEdges = r.straightEdges;
  if (typeof r.thickEdges === 'boolean') out.thickEdges = slot === 'top' || slot === 'bottom' ? r.thickEdges : false;
  if (r.texture === 'knit' || r.texture === 'source') out.texture = slot === 'top' ? r.texture : 'source';
  if (r.textureSize === 512 || r.textureSize === 1024) out.textureSize = r.textureSize;
  const rgb = (x: unknown, lo: number, hi: number): [number, number, number] | null =>
    Array.isArray(x) && x.length === 3 && x.every((c) => typeof c === 'number' && Number.isFinite(c)) ? (x.map((c: number) => Math.min(hi, Math.max(lo, c))) as [number, number, number]) : null;
  out.tint = rgb(r.tint, 0, 1.5) ?? base.tint;
  out.knitColour = r.knitColour === null ? null : rgb(r.knitColour, 0, 255) ?? base.knitColour;
  if (Array.isArray(r.strokes)) {
    out.strokes = r.strokes
      .filter((s): s is Record<string, unknown> => !!s && typeof s === 'object')
      .filter((s) => ['x', 'y', 'z', 'radius', 'amount'].every((k) => typeof s[k] === 'number' && Number.isFinite(s[k] as number)) && (s.mode === 'push' || s.mode === 'smooth'))
      .slice(0, 400)
      .map((s) => ({ x: s.x as number, y: s.y as number, z: s.z as number, radius: Math.min(0.12, Math.max(0.005, s.radius as number)), amount: Math.min(0.03, Math.max(-0.03, s.amount as number)), mode: s.mode as 'push' | 'smooth' }));
  }
  return out;
}
