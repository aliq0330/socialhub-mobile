/**
 * Giysi Atölyesi: the page. Each slot (top, bottom, shoes, hair) holds its own garment file, settings (with undo) and names; all
 * of them are worn on the body at once, and the controls edit the chosen slot. Talks to the worker, draws the controls and sends
 * the chosen slot's package (artifact assets + a db row that Claude reads). Every heavy step runs in the worker; this file only
 * wires things together.
 */
import { defaultParams, geometryKey, LIMITS, TOPOLOGY_KEYS, type FitParams, type Slot } from '../engine/params.ts';
import { garmentId, History, PRESETS, sanitiseParams, slidersFor, slugify, SLIDERS, type Slider, type Tab } from './controls.ts';
import type { DetailState, FittedMesh, FromWorker, PackageMeta, Sex, SourceInfo, ToWorker } from './protocol.ts';
import { Viewer, type Look, type Shot, type SkinMode } from './viewer.ts';

// ---------- platform (optional everywhere: the page works without it, only sending needs it)
interface DocSnap { id: string; exists: boolean; data(): Record<string, unknown> | undefined }
interface QuerySnap { docs: DocSnap[] }
interface DocRef { set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> }
interface Coll { doc(id: string): DocRef; orderBy(f: string, d?: 'asc' | 'desc'): Coll; limit(n: number): Coll; onSnapshot(n: (s: QuerySnap) => void, e?: (err: { code: string; message: string }) => void): () => void }
interface Db { collection(p: string): Coll }
interface Assets { upload(b: Blob, o?: { type?: string }): Promise<{ id: string; url: string; sizeBytes: number }>; delete(id: string): Promise<{ deleted: boolean }> }
interface Downloads { save(r: { filename: string; data: Blob | string }): Promise<{ status: string }> }
interface Hot { snapshot(f: () => unknown): void; ready?(f: (d: unknown) => void): void; data?: unknown }
interface ClaudeRuntime { use(name: 'db'): Promise<Db | null>; use(name: 'assets'): Promise<Assets | null>; use(name: 'downloads'): Promise<Downloads | null>; hot?: Hot }
const claude = (window as unknown as { claude?: ClaudeRuntime }).claude;

// ---------- helpers
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SLOTS_TR: Record<Slot, string> = { top: 'Üst', bottom: 'Alt', shoes: 'Ayakkabı', hair: 'Saç' };
const SEX_TR: Record<Sex, string> = { female: 'Kadın', male: 'Erkek' };
const STAGES: Record<string, string> = {
  read: 'Dosya okunuyor', prepare: 'Hazırlanıyor', place: 'Yerleştiriliyor', layer: 'Dış yüzey ayrılıyor', reduce: 'Sadeleştiriliyor',
  fit: 'Bedene oturtuluyor', region: 'Beden bölgesi kesiliyor', offset: 'Deriden ayrılıyor', cut: 'Kenarlar temizleniyor', skin: 'İskelete bağlanıyor', done: 'Hazır', pictures: 'Dokular', detail: 'Detay işleniyor', package: 'Paketleniyor',
};
const fmt = (v: number, d: number) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const kb = (b: number) => `${fmt(b / 1024, 0)} KB`;
const hex = (rgb: readonly number[]) => '#' + rgb.map((c) => Math.round(Math.min(255, Math.max(0, c))).toString(16).padStart(2, '0')).join('');
const unhex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

let toastTimer = 0;
function toast(msg: string, bad = false): void {
  const t = $('toast');
  t.textContent = msg;
  t.className = 'toast on' + (bad ? ' bad' : '');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.className = 'toast'), bad ? 6000 : 3500);
}

// ---------- state
interface Names { tr: string; en: string; suffix: string; touched: boolean }
interface Brush { mode: 'push' | 'pull' | 'smooth'; radius: number; strength: number }
interface Saved { v: 1; sex: Sex; slot: Slot; params: Partial<Record<Slot, FitParams>>; names: Partial<Record<Slot, Names>>; tab: Tab; brush: Brush; look: Look; skin: SkinMode }

const SLOTS: readonly Slot[] = ['top', 'bottom', 'shoes', 'hair'];
const state: Saved = {
  v: 1, sex: 'female', slot: 'top', params: {}, names: {}, tab: 'place',
  brush: { mode: 'push', radius: 0.035, strength: 0.004 }, look: 'texture', skin: 'hide',
};
/** the chosen slot's settings and their undo history (the other slots keep theirs in `state.params` and `histories`) */
let prm: FitParams = defaultParams('top');
let history = new History<FitParams>(prm);
const histories = new Map<Slot, History<FitParams>>();

/** What a slot holds: its file, its last fit and pictures, and whether a fit is running for it. */
interface SlotView {
  info: SourceInfo | null;
  /** counts the files opened in the slot (a fit of a closed or replaced file is thrown away) */
  fileSeq: number;
  fitted: FittedMesh | null;
  pictureBytes: { base: number; normal: number };
  detailState: DetailState | null;
  lastGeom: string;
  lastPictures: string;
  fitMs: number;
  fitting: boolean;
  again: boolean;
}
const views = Object.fromEntries(SLOTS.map((s) => [s, {
  info: null, fileSeq: 0, fitted: null, pictureBytes: { base: 0, normal: 0 }, detailState: null, lastGeom: '', lastPictures: '', fitMs: 0, fitting: false, again: false,
} satisfies SlotView])) as Record<Slot, SlotView>;
/** the chosen slot's view */
const V = (): SlotView => views[state.slot];
const namesOf = (slot: Slot): Names => (state.names[slot] ??= { tr: '', en: '', suffix: '', touched: false });
const paramsOf = (slot: Slot): FitParams => (slot === state.slot ? prm : state.params[slot] ?? defaultParams(slot));
const wornSlots = (): Slot[] => SLOTS.filter((s) => views[s].info);
/** the slot's garment is made from the body ("Bedenden üret"), not read from a file */
const isMade = (slot: Slot = state.slot): boolean => !!views[slot].info?.made;
/** a made garment's cut heights and the slot's name of the default, for the sliders that start at the body's defaults */
const MADE_CUTS = ['upperEdge', 'hemCut', 'sleeveCut', 'legCut'] as const;
/** the marker kept in IndexedDB for a slot whose garment is made from the body (no file to keep) */
const MADE_MARK = '#made';

function loadSaved(raw: unknown): void {
  if (!raw || typeof raw !== 'object') return;
  const r = raw as Partial<Saved>;
  if (r.sex === 'female' || r.sex === 'male') state.sex = r.sex;
  if (r.slot && ['top', 'bottom', 'shoes', 'hair'].includes(r.slot)) state.slot = r.slot;
  if (r.params && typeof r.params === 'object') for (const s of ['top', 'bottom', 'shoes', 'hair'] as Slot[]) if (r.params[s]) state.params[s] = sanitiseParams(s, r.params[s]);
  if (r.names && typeof r.names === 'object') {
    const clean = (n: Partial<Names>): Names => ({ tr: String(n.tr ?? '').slice(0, 60), en: String(n.en ?? '').slice(0, 60), suffix: String(n.suffix ?? '').slice(0, 40), touched: !!n.touched });
    // before the slots had their own names, one set was kept for the page: it goes to the slot that was chosen
    if ('tr' in r.names || 'en' in r.names) state.names = { [state.slot]: clean(r.names as Partial<Names>) };
    else for (const s of SLOTS) {
      const n = (r.names as Partial<Record<Slot, Partial<Names>>>)[s];
      if (n && typeof n === 'object') state.names[s] = clean(n);
    }
  }
  if (r.tab && ['place', 'fit', 'cut', 'look', 'brush', 'send'].includes(r.tab)) state.tab = r.tab;
  if (r.brush && typeof r.brush === 'object') {
    const b = r.brush as Partial<Brush>;
    if (b.mode === 'push' || b.mode === 'pull' || b.mode === 'smooth') state.brush.mode = b.mode;
    if (typeof b.radius === 'number') state.brush.radius = Math.min(0.1, Math.max(0.01, b.radius));
    if (typeof b.strength === 'number') state.brush.strength = Math.min(0.012, Math.max(0.001, b.strength));
  }
  if (r.look && ['texture', 'clay', 'gap', 'wire'].includes(r.look)) state.look = r.look;
  if (r.skin && ['hide', 'show', 'mark'].includes(r.skin)) state.skin = r.skin;
}

let saveTimer = 0;
function persist(): void {
  state.params[state.slot] = prm;
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem('garment-studio.v1', JSON.stringify(state));
    } catch {
      /* private mode: settings live for this visit only */
    }
  }, 250);
}

// ---------- each slot's garment file, kept in this browser (IndexedDB) so a reload does not lose it
function idb(): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    try {
      const rq = indexedDB.open('garment-studio', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('files');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
    } catch {
      res(null);
    }
  });
}
async function keepFile(key: string, name: string, bytes: ArrayBuffer): Promise<void> {
  const d = await idb();
  if (!d) return;
  try {
    d.transaction('files', 'readwrite').objectStore('files').put({ name, bytes }, key);
  } catch {
    /* quota: the file is simply not remembered */
  }
}
async function forgetFile(key: string): Promise<void> {
  const d = await idb();
  if (!d) return;
  try {
    d.transaction('files', 'readwrite').objectStore('files').delete(key);
  } catch {
    /* nothing kept */
  }
}
/** `slot:<slot>` for a slot's file; `last` is where the page kept its one file before the slots had their own. */
async function keptFile(key: string): Promise<{ name: string; bytes: ArrayBuffer } | null> {
  const d = await idb();
  if (!d) return null;
  return new Promise((res) => {
    try {
      const rq = d.transaction('files').objectStore('files').get(key);
      rq.onsuccess = () => res((rq.result as { name: string; bytes: ArrayBuffer } | undefined) ?? null);
      rq.onerror = () => res(null);
    } catch {
      res(null);
    }
  });
}

// ---------- worker
/** The engine's reasons, in the page's words (an unknown error is shown as it came). */
const FIT_FAILURES: Record<string, string> = {
  no_chest: 'Dosyada göğüs bulunamadı. Bu bir üst giysi mi? Yuvayı ve Döndür ayarını kontrol et.',
  no_hips: 'Dosyada kalça bulunamadı. Bu bir alt giysi mi? Yuvayı ve Döndür ayarını kontrol et.',
  no_cloth: 'Gövdenin çevresinde kumaş bulunamadı. Yuvayı, Döndür ve Ölçek ayarlarını kontrol et.',
};
function fitFailure(e: unknown): string {
  const code = (e as { code?: string } | null)?.code;
  if (code && FIT_FAILURES[code]) return FIT_FAILURES[code];
  return `Oturtma başarısız: ${e instanceof Error ? e.message : String(e)}`;
}

const worker = new Worker(new URL('./worker.js', document.baseURI), { type: 'module' });
let seq = 0;
const waiting = new Map<number, { ok: (m: FromWorker) => void; bad: (e: Error) => void; progress?: (stage: string, f: number) => void }>();
worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const m = e.data;
  const w = waiting.get(m.seq);
  if (!w) return;
  if (m.t === 'progress') {
    w.progress?.(m.stage, m.f);
    return;
  }
  waiting.delete(m.seq);
  if (m.t === 'error') w.bad(Object.assign(new Error(m.message), { code: m.code }));
  else w.ok(m);
};
worker.onerror = (e) => {
  toast(`Çalışan durdu: ${e.message || 'bilinmeyen hata'}`, true);
  for (const w of waiting.values()) w.bad(new Error('worker failed'));
  waiting.clear();
};

type WithoutSeq<T> = T extends unknown ? Omit<T, 'seq'> : never;
function call<K extends FromWorker['t']>(msg: WithoutSeq<ToWorker>, transfer: Transferable[] = [], progress?: (stage: string, f: number) => void): Promise<Extract<FromWorker, { t: K }>> {
  const id = ++seq;
  return new Promise((ok, bad) => {
    waiting.set(id, { ok: ok as (m: FromWorker) => void, bad, progress });
    worker.postMessage({ ...msg, seq: id } as ToWorker, transfer);
  });
}

// ---------- busy indicator
let busyStage = '';
function busy(stage: string, f: number): void {
  busyStage = stage;
  $('prog').style.width = stage ? `${Math.round(f * 100)}%` : '0';
  renderStatus();
}

// ---------- view
const viewer = new Viewer($<HTMLCanvasElement>('view'));
viewer.onFrameError = (e) => toast(`Görünüm hatası: ${e instanceof Error ? e.message : String(e)}`, true);
const isDark = () => {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
};
const applyTheme = () => {
  viewer.setBackground(isDark());
  $('stage').style.background = isDark() ? '#1b1c1f' : '#dcdee2';
};
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

function renderStatus(): void {
  const { info, fitted } = V();
  const chips: string[] = [];
  if (info?.made) chips.push(`<span class="chip">${esc(SLOTS_TR[state.slot])}: bedenden üretildi</span>`);
  else if (info) chips.push(`<span class="chip">${esc(SLOTS_TR[state.slot])}: ${esc(info.fileName)} · <b class="num">${fmt(info.triangles, 0)}</b> üçgen</span>`);
  else if (wornSlots().length) chips.push(`<span class="chip">${esc(SLOTS_TR[state.slot])} yuvası boş · Dosya ile ekle</span>`);
  const others = wornSlots().filter((s) => s !== state.slot);
  if (others.length) chips.push(`<span class="chip">Giyili: ${esc(others.map((s) => SLOTS_TR[s]).join(', '))}</span>`);
  if (busyStage) chips.push(`<span class="chip busy">${esc(STAGES[busyStage] ?? busyStage)}</span>`);
  else if (fitted) {
    const r = fitted.report;
    if (r.inside > 0) chips.push(`<span class="chip warn">${fmt(r.inside, 0)} nokta deri içinde</span>`);
    if (fitted.glbBytes > LIMITS.maxGlbBytes) chips.push('<span class="chip warn">GLB sınırı aşıldı</span>');
  }
  if (viewer.animating && state.tab === 'brush') chips.push('<span class="chip">Fırça yalnız T-pozunda</span>');
  $('status').innerHTML = chips.join('');
}

function renderReport(): void {
  const { fitted } = V();
  const r = fitted?.report;
  const figs: Array<[string, string, string]> = r
    ? [
      ['Üçgen', fmt(r.triangles, 0), r.triangles > LIMITS.maxTriangles ? 'bad' : ''],
      ['GLB', kb(fitted!.glbBytes), fitted!.glbBytes > LIMITS.maxGlbBytes ? 'bad' : ''],
      ['Boşluk ort.', `${fmt(r.gapMeanMm, 1)} mm`, ''],
      ['Boşluk %95', `${fmt(r.gap95Mm, 1)} mm`, ''],
      ['Deri içinde', fmt(r.inside, 0), r.inside > 0 ? 'bad' : 'ok'],
      ['Gizli deri üçgeni', fmt(r.hiddenBodyTriangles, 0), ''],
    ]
    : [['Üçgen', '–', ''], ['GLB', '–', ''], ['Boşluk ort.', '–', ''], ['Boşluk %95', '–', ''], ['Deri içinde', '–', ''], ['Gizli deri üçgeni', '–', '']];
  $('report').innerHTML = figs.map(([k, v, c]) => `<div class="fig"><small>${esc(k)}</small><b class="num ${c}">${esc(v)}</b></div>`).join('');
}

/** What the normal map holds of the file's fine geometry, in a sentence under the detail slider. */
function detailNote(): string {
  const { info, detailState } = V();
  const d = detailState;
  if (!info || !d) return '';
  if (d.state === 'no_uv') return '<p class="note">Dosyada UV yok: dikiş ve kıvrım detayı dokuya işlenemez.</p>';
  if (d.state === 'knit') return '<p class="note">Örgü seçiliyken dosyanın dikiş detayı işlenmez (örgünün kendi deseni var).</p>';
  if (d.state === 'made') {
    const pct = `%${fmt(d.covered * 100, 0)}`;
    return `<p class="note">${esc(d.quilted
      ? `Giysi bedenden üretildi: kapitone kanalları ve fermuar normal haritaya çizildi (kanallar düz ve eşit aralıklı) · doku alanı ${pct}. Detay kaydırıcısı kabartmanın gücüdür.`
      : `Giysi bedenden üretildi: düz kumaş · doku alanı ${pct}. Kapitone için Kapitone aralığını aç.`)}</p>`;
  }
  if (d.state === 'overlap') return '<p class="note">Dosyanın UV\'leri kumaşın birçok yerini dokunun aynı noktasına koyuyor: detay işlenemedi, normal harita dosyanınki (yoksa düz).</p>';
  if (d.state !== 'atlas' && d.state !== 'baked') return '<p class="note">Detay kapalı.</p>';
  const pct = (x: number) => `%${fmt(x * 100, 0)}`;
  let s: string;
  if (d.state === 'atlas') {
    s = `Giysiye kendi doku haritası açıldı; renk, dikiş ve kıvrımlar ${fmt(d.fileTriangles, 0)} üçgenlik asıl yüzeyden işlendi · kaplanan alan ${pct(d.covered)} · belirgin detay ${pct(d.share)} · ortalama eğim ${fmt(d.meanTiltDeg, 1)}°`;
    if (d.covered < 0.85) s += '. Asıl yüzeyin bir kısmı giysiye uzak kaldı (yerleşimi kontrol et): oralar komşu renkle dolduruldu.';
  } else {
    s = `Detay işlendi: ${fmt(d.fileTriangles, 0)} üçgenlik asıl yüzeyden · doku alanı ${pct(d.texels / (prm.textureSize * prm.textureSize))} · belirgin detay ${pct(d.share)} · ortalama eğim ${fmt(d.meanTiltDeg, 1)}°`;
    if (d.conflicts > d.texels * 0.02) s += `. Dosyanın UV'leri ${fmt(d.conflicts, 0)} noktada üst üste biniyor: oralarda detay atlandı.`;
  }
  if (d.share < 0.01) s += '. Dosyada ince geometri az.';
  return `<p class="note">${esc(s)}</p>`;
}

// ---------- fitting
function pictureKey(slot: Slot, p: FitParams): string {
  const v = views[slot];
  // the detail map and the atlas pictures follow the garment's parts and triangle budget (the topology settings), not the fit
  // a made garment's pictures are drawn on its finished mesh: every change of its shape makes them again
  const topo = v.info?.made ? [state.sex, slot, geometryKey(p)]
    : (p.detail > 0 && v.fitted?.uvMode === 'source') || v.fitted?.uvMode === 'atlas' ? [state.sex, slot, ...TOPOLOGY_KEYS.map((k) => p[k])] : null;
  return JSON.stringify([v.fileSeq, v.fitted?.uvMode, p.tint, p.knitColour, p.textureSize, p.texture, p.detail, topo]);
}

/** The view shows the largest arm clearance of the worn tops (the app takes the largest of the worn garments). */
function syncArmSpread(): void {
  let d = 0;
  for (const s of SLOTS) if (views[s].info && s === 'top') d = Math.max(d, paramsOf(s).armSpread ?? 0);
  viewer.setArmSpread(d);
}

/** Fits the slot's garment (the chosen slot unless named) and makes its pictures; a change while it runs fits again after. */
async function refit(slot: Slot = state.slot): Promise<void> {
  const v = views[slot];
  if (!v.info) return;
  syncArmSpread();
  if (v.fitting) {
    v.again = true;
    return;
  }
  v.fitting = true;
  try {
    do {
      v.again = false;
      const file = v.fileSeq;
      const p: FitParams = JSON.parse(JSON.stringify(paramsOf(slot)));
      const geom = `${file}|${state.sex}|${slot}|${geometryKey(p)}`;
      if (geom !== v.lastGeom) {
        const t0 = performance.now();
        const m = await call<'fitted'>({ t: 'fit', sex: state.sex, slot, prm: p }, [], busy);
        // the slot's file was closed or replaced meanwhile
        if (!v.info) break;
        if (v.fileSeq !== file) {
          v.again = true;
          continue;
        }
        v.lastGeom = geom;
        v.fitted = m.mesh;
        await viewer.setBody(state.sex);
        viewer.showGarment(slot, m.mesh);
        viewer.setSurface(slot, p.roughness, p.metalness);
        syncArmSpread();
        v.fitMs = performance.now() - t0;
      }
      const pk = pictureKey(slot, p);
      if (pk !== v.lastPictures) {
        busy('pictures', 0.95);
        const r = await call<'pictures'>({ t: 'pictures', slot, prm: p });
        if (!v.info) break;
        if (v.fileSeq !== file) {
          v.again = true;
          continue;
        }
        v.lastPictures = pk;
        v.pictureBytes = { base: r.pictures.baseBytes, normal: r.pictures.normalBytes };
        v.detailState = r.pictures.detail;
        await viewer.setMaps(slot, new Blob([r.pictures.base], { type: 'image/jpeg' }), new Blob([r.pictures.normal], { type: 'image/jpeg' }), r.pictures.wrap);
      }
    } while (v.again);
  } catch (e) {
    toast(`${SLOTS_TR[slot]}: ${fitFailure(e)}`, true);
  } finally {
    v.fitting = false;
    busy('', 0);
    if (slot === state.slot) {
      renderReport();
      if (state.tab === 'send' || state.tab === 'look') renderPane();
    }
  }
}

/** Opens a garment file in a slot (the chosen one unless named): the garments of the other slots stay on. */
async function openFile(name: string, bytes: ArrayBuffer, remember: boolean, slot: Slot = state.slot): Promise<void> {
  if (!/\.glb$/i.test(name)) {
    toast('Yalnız .glb dosyası açılır (Meshy: Download → GLB).', true);
    return;
  }
  if (bytes.byteLength > 60 * 1024 * 1024) {
    toast('Dosya 60 MB\'tan büyük.', true);
    return;
  }
  try {
    const m = await call<'loaded'>({ t: 'load', slot, file: bytes.slice(0), name }, [], busy);
    const v = views[slot];
    v.info = m.info;
    v.fileSeq += 1;
    v.lastGeom = v.lastPictures = '';
    v.detailState = null;
    v.fitted = null;
    v.pictureBytes = { base: 0, normal: 0 };
    $('drop').style.display = 'none';
    if (remember) void keepFile(`slot:${slot}`, name, bytes);
    if (!namesOf(slot).touched) {
      const base = name.replace(/\.glb$/i, '').replace(/^export_Meshy_AI_?/i, '').replace(/_?[0-9a-f]{6,}$/i, '').replace(/[_-]+/g, ' ').trim();
      state.names[slot] = { tr: '', en: base.slice(0, 40), suffix: slugify(base).slice(0, 30), touched: false };
      persist();
    }
    renderSlots();
    renderStatus();
    if (slot === state.slot) renderPane();
    await refit(slot);
    if (slot === state.slot) viewer.shot('front');
  } catch (e) {
    busy('', 0);
    toast(`${SLOTS_TR[slot]} dosyası açılamadı: ${e instanceof Error ? e.message : String(e)}`, true);
  }
}

/**
 * "Bedenden üret": the slot's garment is made from the body itself (a top or a bottom), no file. Its cut heights start at the
 * body's defaults when the slot's settings have none.
 */
async function makeIn(slot: Slot, remember: boolean): Promise<void> {
  if (slot !== 'top' && slot !== 'bottom') {
    toast('Bedenden yalnız üst ve alt giysi üretilir.', true);
    return;
  }
  try {
    const m = await call<'loaded'>({ t: 'make', sex: state.sex, slot }, [], busy);
    const v = views[slot];
    v.info = m.info;
    v.fileSeq += 1;
    v.lastGeom = v.lastPictures = '';
    v.detailState = null;
    v.fitted = null;
    v.pictureBytes = { base: 0, normal: 0 };
    const d = m.info.made!;
    const p = { ...paramsOf(slot) };
    let filled = false;
    for (const k of MADE_CUTS) if (!p[k]) {
      p[k] = d[k];
      filled = true;
    }
    if (filled) {
      if (slot === state.slot) setParams(p, true);
      else state.params[slot] = p;
      persist();
    }
    $('drop').style.display = 'none';
    if (remember) void keepFile(`slot:${slot}`, MADE_MARK, new ArrayBuffer(0));
    if (!namesOf(slot).touched && !namesOf(slot).en) {
      state.names[slot] = { tr: '', en: '', suffix: '', touched: false };
      persist();
    }
    renderSlots();
    renderStatus();
    if (slot === state.slot) renderPane();
    await refit(slot);
    if (slot === state.slot) viewer.shot('front');
  } catch (e) {
    busy('', 0);
    toast(`${SLOTS_TR[slot]}: bedenden üretilemedi: ${e instanceof Error ? e.message : String(e)}`, true);
  }
}

/** Takes the slot's garment off the body and closes its file (its settings and names stay). */
async function closeSlot(slot: Slot): Promise<void> {
  const v = views[slot];
  if (!v.info) return;
  v.info = null;
  v.fileSeq += 1;
  v.fitted = null;
  v.detailState = null;
  v.lastGeom = v.lastPictures = '';
  v.pictureBytes = { base: 0, normal: 0 };
  viewer.clearGarment(slot);
  void forgetFile(`slot:${slot}`);
  if (!wornSlots().length) $('drop').style.display = '';
  renderSlots();
  renderStatus();
  renderReport();
  renderPane();
  syncArmSpread();
  try {
    await call<'unloaded'>({ t: 'unload', slot });
  } catch {
    /* the worker keeps the file until the page closes */
  }
}

/** A dot on each slot button that holds a garment. */
function renderSlots(): void {
  for (const b of $('slot').querySelectorAll<HTMLButtonElement>('button[data-v]')) {
    const has = !!views[b.dataset.v as Slot]?.info;
    b.classList.toggle('has', has);
    b.title = has ? `${SLOTS_TR[b.dataset.v as Slot]}: ${views[b.dataset.v as Slot].info!.made ? 'bedenden üretildi' : views[b.dataset.v as Slot].info!.fileName}` : `${SLOTS_TR[b.dataset.v as Slot]}: boş`;
  }
}

// ---------- settings changes
function setParams(next: FitParams, commit: boolean): void {
  prm = next;
  if (commit && history.commit(prm)) persist();
  $<HTMLButtonElement>('undo').disabled = !history.canUndo;
  $<HTMLButtonElement>('redo').disabled = !history.canRedo;
}

function applyUndo(p: FitParams | null): void {
  if (!p) return;
  prm = p;
  persist();
  $<HTMLButtonElement>('undo').disabled = !history.canUndo;
  $<HTMLButtonElement>('redo').disabled = !history.canRedo;
  viewer.setSurface(state.slot, prm.roughness, prm.metalness);
  renderPane();
  void refit();
}

/** The controls move to another slot; every garment stays on the body. */
function switchSlot(slot: Slot): void {
  state.params[state.slot] = prm;
  histories.set(state.slot, history);
  state.slot = slot;
  prm = state.params[slot] ?? defaultParams(slot);
  history = histories.get(slot) ?? new History<FitParams>(prm);
  setParams(prm, false);
  viewer.setSlot(slot);
  pressed('slot', slot);
  persist();
  renderStatus();
  renderReport();
  renderPane();
  void refit();
}

async function switchSex(sex: Sex): Promise<void> {
  const { fitted } = V();
  state.sex = sex;
  pressed('sex', sex);
  persist();
  for (const s of SLOTS) views[s].lastGeom = '';
  try {
    await viewer.setBody(sex);
    fillClips();
  } catch (e) {
    toast(`Gövde yüklenemedi: ${e instanceof Error ? e.message : String(e)}`, true);
  }
  // every worn garment is fitted again to the other body, the chosen slot first
  for (const s of [state.slot, ...SLOTS.filter((x) => x !== state.slot)]) void refit(s);
}

function pressed(groupId: string, v: string): void {
  for (const b of $(groupId).querySelectorAll<HTMLButtonElement>('button[data-v]')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
}

// ---------- the panel
function sliderRow(s: Slider): string {
  const v = prm[s.key] as number;
  const d = defaultParams(state.slot)[s.key] as number;
  const made = V().info?.made;
  // a made garment's cut heights are always on: 0 means the body's default
  const off = !!s.cut && v === 0 && !made;
  const madeDefault = made && (MADE_CUTS as readonly string[]).includes(s.key) ? made[s.key as (typeof MADE_CUTS)[number]] : 0;
  const shown = off ? s.cut!.on(state.slot) : v === 0 && madeDefault ? madeDefault : v;
  const p = ((shown - s.min) / (s.max - s.min)) * 100;
  const changed = Math.abs(v - d) > s.step / 2;
  return `<div class="row${changed ? ' changed' : ''}${off ? ' off' : ''}" data-k="${s.key}">
    <div class="top"><label for="r-${s.key}">${esc(s.label)}</label>
      ${s.cut && !made ? `<span class="sw"><input type="checkbox" data-cut="${s.key}" ${off ? '' : 'checked'} aria-label="${esc(s.label)} kesimi">Kes</span>` : ''}
      <button class="reset" data-reset="${s.key}" aria-label="${esc(s.label)} varsayılan">Sıfırla</button>
      <span class="val"><input class="num" inputmode="decimal" id="n-${s.key}" data-num="${s.key}" value="${off ? '—' : fmt(shown * s.scale, s.digits)}" ${off ? 'disabled' : ''} aria-label="${esc(s.label)} değeri"><span class="unit">${esc(s.unit)}</span></span>
    </div>
    <input type="range" id="r-${s.key}" data-range="${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" value="${shown}" style="--p:${p}%" ${off ? 'disabled' : ''}>
    <div class="hint">${esc(s.hint)}</div>
  </div>`;
}

function renderPane(): void {
  const { info, fitted, pictureBytes, fitMs } = V();
  const tab = state.tab;
  const made = !!info?.made;
  const canMake = state.slot === 'top' || state.slot === 'bottom';
  for (const b of $('tabs').querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-selected', String(b.dataset.v === tab));
  const slot = state.slot;
  let html = '';
  if (tab === 'place') {
    if (made) html += `<p class="note">Bu giysi bedenden üretildi: biçimi bedenin kendi yüzeyi, yerleştirme gerekmez. Boyları Kesim, bolluğu Oturtma, rengi ve kapitoneyi Görünüm sekmesinde ayarla.</p>`;
    else {
      html += `<p class="note">Otomatik yerleşimin üstüne ince ayar. Ölçek ve konum ${esc(SLOTS_TR[slot].toLocaleLowerCase('tr'))} için bedenden ölçülür.</p>`;
      html += slidersFor('place', slot).map(sliderRow).join('');
    }
    const makeBtn = canMake ? `<button class="btn" data-act="make">${made ? 'Bedenden yeniden üret' : 'Bedenden üret'}</button>` : '';
    if (info) html += `<div class="actions"><button class="btn" data-act="close">${esc(SLOTS_TR[slot])} giysisini çıkar</button>${made ? makeBtn : ''}</div>`;
    else {
      html += `<p class="note">${esc(SLOTS_TR[slot])} yuvası boş. Dosya ile bir GLB aç${canMake ? ' ya da giysiyi bedenden üret (dosya gerekmez: bedenin kendi yüzeyinden, düz kesimli)' : ''}: diğer yuvalardaki giysiler üstünde kalır.</p>`;
      if (makeBtn) html += `<div class="actions">${makeBtn}</div>`;
    }
  } else if (tab === 'fit') {
    const ps = PRESETS.filter((p) => p.slots.includes(slot));
    if (ps.length) html += `<div class="presets">${ps.map((p) => `<button class="btn" data-preset="${p.id}">${esc(p.label)}</button>`).join('')}</div>`;
    html += slidersFor('fit', slot, made).map(sliderRow).join('');
  } else if (tab === 'cut') {
    const rows = slidersFor('cut', slot, made);
    if (made) html += '<p class="note">Bedenden üretilen giysi tam düz düzlemlerle kesilir; boylar bedenin ölçülerinden başlar.</p>';
    if ((slot === 'top' || slot === 'bottom') && !made) {
      html += `<div class="row"><div class="top"><label for="se">Düz kenarlar</label><span class="sw"><input type="checkbox" id="se" data-bool="straightEdges" ${prm.straightEdges ? 'checked' : ''}></span></div><div class="hint">Yaka, etek ve kol ağızlarındaki tırtıklı kenarı düzgün bir çizgiyle keser; en çok 6 mm, kenardaki dikişli şerit kalır.</div></div>`;
    }
    if (slot === 'top' || slot === 'bottom') {
      html += `<div class="row"><div class="top"><label for="te">Kalın kenarlar</label><span class="sw"><input type="checkbox" id="te" data-bool="thickEdges" ${prm.thickEdges ? 'checked' : ''}></span></div><div class="hint">${made
        ? 'Yaka, etek ve kol ağızlarını yuvarlak kıvırır: kapitoneli giyside 8 mm, düz kumaşta 4 mm.'
        : 'Yaka, etek ve kol ağızlarını kumaşın kalınlığı kadar yuvarlak kıvırır; kalınlık dosyadan ölçülür.'} Şerit bütçenin üstüne eklenir; 12 000 sınırına sığmazsa daha az sıra (bütçeyi düşürünce daha yuvarlak).</div></div>`;
    }
    html += rows.length ? rows.map(sliderRow).join('') : '<p class="note">Bu yuvada kesim yok: ayakkabı ve saç olduğu gibi kalır.</p>';
  } else if (tab === 'look' && made) {
    const c = prm.knitColour ?? info!.meanColour;
    html += `<div class="colour"><input type="color" id="knitc" value="${hex(c)}" aria-label="Kumaş rengi"><div><div style="font-weight:500">Kumaş rengi</div><div class="note">${prm.knitColour ? 'Seçilen renk' : 'Lacivert (varsayılan)'}</div></div>
      ${prm.knitColour ? '<button class="btn" data-act="meancolour">Varsayılana dön</button>' : ''}</div>`;
    html += `<div class="sub">Doku boyutu</div><div class="seg" role="group" aria-label="Doku boyutu">
      <button data-size="512" aria-pressed="${prm.textureSize === 512}">512 px</button><button data-size="1024" aria-pressed="${prm.textureSize === 1024}">1024 px</button></div>`;
    html += slidersFor('look', slot, true).map(sliderRow).join('');
    html += detailNote();
    if (pictureBytes.base) html += `<p class="note">Dokular: renk ${kb(pictureBytes.base)} · normal ${kb(pictureBytes.normal)} (her biri en çok ${kb(LIMITS.maxPictureBytes)})</p>`;
  } else if (tab === 'look') {
    const knitOk = slot === 'top';
    html += `<div class="sub">Doku kaynağı</div><div class="seg" role="group" aria-label="Doku kaynağı">
      <button data-tex="source" aria-pressed="${prm.texture === 'source'}">Dosyanın dokusu</button>
      <button data-tex="knit" aria-pressed="${prm.texture === 'knit'}" ${knitOk ? '' : 'disabled'}>Örgü</button></div>`;
    if (!knitOk) html += '<p class="note">Örgü dokusu yalnız üst giysilerde.</p>';
    if (info && !info.hasPicture && prm.texture === 'source') html += '<p class="note">Dosyada doku yok: malzeme rengi kullanılır.</p>';
    if (prm.texture === 'knit' && knitOk) {
      const c = prm.knitColour ?? info?.meanColour ?? [180, 170, 160];
      html += `<div class="colour"><input type="color" id="knitc" value="${hex(c)}" aria-label="Örgü rengi"><div><div style="font-weight:500">Örgü rengi</div><div class="note">${prm.knitColour ? 'Seçilen renk' : 'Dosyanın ortalama rengi'}</div></div>
        ${prm.knitColour ? '<button class="btn" data-act="meancolour">Ortalamaya dön</button>' : ''}</div>`;
    } else {
      html += `<div class="colour"><input type="color" id="tint" value="${hex(prm.tint.map((x) => x * 255))}" aria-label="Renk tonu"><div><div style="font-weight:500">Renk tonu</div><div class="note">Dokuyla çarpılır; beyaz = değişmez</div></div>
        ${prm.tint.some((x) => Math.abs(x - 1) > 1e-3) ? '<button class="btn" data-act="notint">Beyaza dön</button>' : ''}</div>`;
    }
    html += `<div class="sub">Doku boyutu</div><div class="seg" role="group" aria-label="Doku boyutu">
      <button data-size="512" aria-pressed="${prm.textureSize === 512}">512 px</button><button data-size="1024" aria-pressed="${prm.textureSize === 1024}">1024 px</button></div>`;
    html += slidersFor('look', slot).map(sliderRow).join('');
    html += detailNote();
    if (pictureBytes.base) html += `<p class="note">Dokular: renk ${kb(pictureBytes.base)} · normal ${kb(pictureBytes.normal)} (her biri en çok ${kb(LIMITS.maxPictureBytes)})</p>`;
  } else if (tab === 'brush') {
    const b = state.brush;
    html += `<p class="brushhelp">Giysinin üstünde parmağını ya da fareyi sürükle. Fırça T-pozunda çalışır; döndürmek için boş alanı sürükle.</p>
      <div class="seg" role="group" aria-label="Fırça türü">
        <button data-bmode="push" aria-pressed="${b.mode === 'push'}">Dışa it</button><button data-bmode="pull" aria-pressed="${b.mode === 'pull'}">İçe çek</button><button data-bmode="smooth" aria-pressed="${b.mode === 'smooth'}">Yumuşat</button></div>
      <div class="row"><div class="top"><label for="br">Yarıçap</label><span class="val num">${fmt(b.radius * 100, 1)}<span class="unit">cm</span></span></div>
        <input type="range" id="br" data-brush="radius" min="0.01" max="0.1" step="0.0025" value="${b.radius}" style="--p:${((b.radius - 0.01) / 0.09) * 100}%"></div>
      <div class="row"><div class="top"><label for="bs">Güç</label><span class="val num">${fmt(b.strength * 1000, 1)}<span class="unit">mm</span></span></div>
        <input type="range" id="bs" data-brush="strength" min="0.001" max="0.012" step="0.0005" value="${b.strength}" style="--p:${((b.strength - 0.001) / 0.011) * 100}%" ${b.mode === 'smooth' ? 'disabled' : ''}>
        <div class="hint">Her darbede kumaşı bu kadar oynatır</div></div>
      <div class="actions"><button class="btn" data-act="unstroke" ${prm.strokes.length ? '' : 'disabled'}>Son darbeyi geri al</button><button class="btn" data-act="nostrokes" ${prm.strokes.length ? '' : 'disabled'}>Hepsini sil</button></div>
      <p class="note">${fmt(prm.strokes.length, 0)} darbe kayıtlı. Darbeler her oturtmada yeniden uygulanır.</p>`;
  } else {
    html += sendPane();
  }
  if (fitted && tab !== 'send') {
    html += `<details class="notes"><summary>Motor notları (${fitted.report.notes.length})</summary><ul>${fitted.report.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul><p>Süre ${fmt(fitMs / 1000, 1)} sn · açıklıklar ${fitted.report.openings.map((o) => fmt(o * 100, 0) + ' cm').join(', ') || '—'}</p></details>`;
  }
  $('pane').innerHTML = html;
}

function checks(): Array<[boolean, string, string]> {
  const { info, fitted, pictureBytes } = V();
  const n = namesOf(state.slot);
  const id = garmentId(state.sex, state.slot, n.suffix);
  const r = fitted?.report;
  return [
    [!!info, info?.made ? 'Bedenden üretildi' : 'Giysi dosyası açıldı', info ? (info.made ? 'Dosya yok: bedenin kendi yüzeyi' : `${info.fileName}`) : 'Önce bir GLB aç ya da bedenden üret'],
    [!!fitted && !busyStage, 'Oturtma bitti', fitted ? `${fmt(r!.triangles, 0)} üçgen` : ''],
    [!!r && r.triangles <= LIMITS.maxTriangles, `En çok ${fmt(LIMITS.maxTriangles, 0)} üçgen`, ''],
    [!!fitted && fitted.glbBytes <= LIMITS.maxGlbBytes, `GLB en çok ${kb(LIMITS.maxGlbBytes)}`, fitted ? kb(fitted.glbBytes) : ''],
    [!!r && r.inside === 0, 'Hiçbir nokta deri içinde değil', r && r.inside ? `${fmt(r.inside, 0)} nokta: Deri payını artır` : ''],
    [!!pictureBytes.base && pictureBytes.base < LIMITS.maxPictureBytes && pictureBytes.normal < LIMITS.maxPictureBytes, `Dokular en çok ${kb(LIMITS.maxPictureBytes)}`,
      pictureBytes.base ? `${kb(pictureBytes.base)} + ${kb(pictureBytes.normal)}${pictureBytes.normal >= LIMITS.maxPictureBytes || pictureBytes.base >= LIMITS.maxPictureBytes ? ': Doku boyutunu 512 yap' : ''}` : ''],
    [n.tr.trim().length > 1 && n.en.trim().length > 1 && !/[|`]/.test(n.tr + n.en), 'Türkçe ve İngilizce ad', /[|`]/.test(n.tr + n.en) ? '| ve ` kullanılamaz' : ''],
    [/^[a-z0-9]+(?:_[a-z0-9]+)*$/.test(slugify(n.suffix)) && !!id, 'Kimlik', id || 'Kimliğin son kısmını yaz'],
  ];
}

function sendPane(): string {
  const n = namesOf(state.slot);
  const id = garmentId(state.sex, state.slot, n.suffix);
  const cs = checks();
  const ready = cs.every((c) => c[0]);
  return `<div class="field"><label for="name-tr">Türkçe ad</label><input type="text" id="name-tr" data-name="tr" value="${esc(n.tr)}" maxlength="60" placeholder="Gri çizgili tişört" autocomplete="off"></div>
    <div class="field"><label for="name-en">İngilizce ad</label><input type="text" id="name-en" data-name="en" value="${esc(n.en)}" maxlength="60" placeholder="Grey ringer T-shirt" autocomplete="off"></div>
    <div class="field"><label for="name-id">Kimlik</label><div class="idline"><span class="num">${esc(state.sex)}_${esc(state.slot)}_</span><input type="text" id="name-id" class="num" data-name="suffix" value="${esc(n.suffix)}" maxlength="40" autocapitalize="off" autocomplete="off" spellcheck="false"></div>
      <div class="hint">Uygulamadaki dosya adı: <span class="num">${esc(id || '…')}.glb</span></div></div>
    <ul class="checks">${cs.map(([ok, t, s]) => `<li class="${ok ? '' : 'bad'}"><span>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</span></li>`).join('')}</ul>
    <div class="actions"><button class="btn primary" data-act="send" ${ready ? '' : 'disabled'}>Claude'a gönder</button><button class="btn" data-act="download" ${ready ? '' : 'disabled'}>İndir</button></div>
    <p class="note">Gönderilen paket bu sayfada saklanır. Sonra sohbette "giysiyi al" de: Claude paketi okur, uygulamaya ekler ve önizlemesini gösterir.</p>
    <div class="sub">Gönderilenler</div><ul class="sent" id="sent">${sentHtml()}</ul>`;
}

// ---------- events
function numberOf(text: string): number {
  return parseFloat(text.replace(/\s/g, '').replace(',', '.'));
}

function sliderOf(key: string): Slider | undefined {
  return SLIDERS.find((s) => s.key === key);
}

function rowUpdate(s: Slider, v: number): void {
  const row = $('pane').querySelector<HTMLElement>(`.row[data-k="${s.key}"]`);
  if (!row) return;
  const num = row.querySelector<HTMLInputElement>('input[data-num]');
  const rng = row.querySelector<HTMLInputElement>('input[data-range]');
  if (num && document.activeElement !== num) num.value = fmt(v * s.scale, s.digits);
  if (rng) rng.style.setProperty('--p', `${((v - s.min) / (s.max - s.min)) * 100}%`);
  const d = defaultParams(state.slot)[s.key] as number;
  row.classList.toggle('changed', Math.abs(v - d) > s.step / 2);
}

$('pane').addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.range) {
    const s = sliderOf(t.dataset.range)!;
    const v = parseFloat(t.value);
    setParams({ ...prm, [s.key]: v }, false);
    rowUpdate(s, v);
    if (s.key === 'roughness' || s.key === 'metalness') viewer.setSurface(state.slot, prm.roughness, prm.metalness);
    if (s.key === 'armSpread') syncArmSpread();
  } else if (t.dataset.brush) {
    const v = parseFloat(t.value);
    if (t.dataset.brush === 'radius') state.brush.radius = v;
    else state.brush.strength = v;
    const row = t.closest('.row')!;
    const val = row.querySelector('.val')!;
    val.innerHTML = t.dataset.brush === 'radius' ? `${fmt(v * 100, 1)}<span class="unit">cm</span>` : `${fmt(v * 1000, 1)}<span class="unit">mm</span>`;
    t.style.setProperty('--p', `${((v - parseFloat(t.min)) / (parseFloat(t.max) - parseFloat(t.min))) * 100}%`);
    persist();
  } else if (t.dataset.name) {
    const k = t.dataset.name as 'tr' | 'en' | 'suffix';
    const n = namesOf(state.slot);
    n[k] = t.value;
    if (k === 'en' && !n.touched) n.suffix = slugify(t.value).slice(0, 30);
    if (k === 'suffix') n.touched = true;
    persist();
    refreshSendChecks();
  }
});

function refreshSendChecks(): void {
  if (state.tab !== 'send') return;
  const n = namesOf(state.slot);
  const idIn = $('pane').querySelector<HTMLInputElement>('#name-id');
  if (idIn && document.activeElement !== idIn) idIn.value = n.suffix;
  const id = garmentId(state.sex, state.slot, n.suffix);
  const hint = $('pane').querySelector('.field .hint .num');
  if (hint) hint.textContent = `${id || '…'}.glb`;
  const cs = checks();
  const list = $('pane').querySelector('.checks');
  if (list) list.innerHTML = cs.map(([ok, t, s]) => `<li class="${ok ? '' : 'bad'}"><span>${esc(t)}${s ? `<small>${esc(s)}</small>` : ''}</span></li>`).join('');
  const ready = cs.every((c) => c[0]);
  for (const b of $('pane').querySelectorAll<HTMLButtonElement>('[data-act=send],[data-act=download]')) b.disabled = !ready || sending;
}

$('pane').addEventListener('change', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.dataset.range) {
    setParams(prm, true);
    const s = sliderOf(t.dataset.range)!;
    if (s.key !== 'roughness' && s.key !== 'metalness') void refit();
  } else if (t.dataset.num) {
    const s = sliderOf(t.dataset.num)!;
    const raw = numberOf(t.value) / s.scale;
    if (!Number.isFinite(raw)) {
      t.value = fmt((prm[s.key] as number) * s.scale, s.digits);
      return;
    }
    const v = Math.min(s.max, Math.max(s.min, raw));
    setParams({ ...prm, [s.key]: v }, true);
    renderPane();
    if (s.key === 'roughness' || s.key === 'metalness') viewer.setSurface(state.slot, prm.roughness, prm.metalness);
    else void refit();
  } else if (t.dataset.cut) {
    const s = sliderOf(t.dataset.cut)!;
    setParams({ ...prm, [s.key]: t.checked ? s.cut!.on(state.slot) : 0 }, true);
    renderPane();
    void refit();
  } else if (t.dataset.bool === 'straightEdges') {
    setParams({ ...prm, straightEdges: t.checked }, true);
    void refit();
  } else if (t.dataset.bool === 'thickEdges') {
    setParams({ ...prm, thickEdges: t.checked }, true);
    void refit();
  } else if (t.id === 'knitc') {
    setParams({ ...prm, knitColour: unhex(t.value) }, true);
    renderPane();
    void refit();
  } else if (t.id === 'tint') {
    setParams({ ...prm, tint: unhex(t.value).map((c) => c / 255) as [number, number, number] }, true);
    renderPane();
    void refit();
  }
});

$('pane').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.reset) {
    const s = sliderOf(d.reset)!;
    setParams({ ...prm, [s.key]: defaultParams(state.slot)[s.key] }, true);
    renderPane();
    if (s.key === 'roughness' || s.key === 'metalness') viewer.setSurface(state.slot, prm.roughness, prm.metalness);
    else void refit();
  } else if (d.preset) {
    const p = PRESETS.find((x) => x.id === d.preset)!;
    setParams({ ...prm, ...p.apply(state.slot) }, true);
    renderPane();
    toast(`${p.label} ayarı uygulandı`);
    void refit();
  } else if (d.tex) {
    setParams({ ...prm, texture: d.tex as 'source' | 'knit' }, true);
    renderPane();
    void refit();
  } else if (d.size) {
    setParams({ ...prm, textureSize: Number(d.size) as 512 | 1024 }, true);
    renderPane();
    void refit();
  } else if (d.bmode) {
    state.brush.mode = d.bmode as Brush['mode'];
    persist();
    renderPane();
  } else if (d.act === 'meancolour') {
    setParams({ ...prm, knitColour: null }, true);
    renderPane();
    void refit();
  } else if (d.act === 'notint') {
    setParams({ ...prm, tint: [1, 1, 1] }, true);
    renderPane();
    void refit();
  } else if (d.act === 'unstroke') {
    setParams({ ...prm, strokes: prm.strokes.slice(0, -1) }, true);
    renderPane();
    void refit();
  } else if (d.act === 'nostrokes') {
    setParams({ ...prm, strokes: [] }, true);
    renderPane();
    void refit();
  } else if (d.act === 'close') void closeSlot(state.slot);
  else if (d.act === 'make') void makeIn(state.slot, true);
  else if (d.act === 'send') void send();
  else if (d.act === 'download') void download();
  else if (d.del) void removeSent(d.del, b);
});

$('tabs').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
  if (!b) return;
  state.tab = b.dataset.v as Tab;
  if (state.tab === 'brush' && viewer.animating) {
    viewer.stop();
    $<HTMLSelectElement>('clip').value = '';
    renderStatus();
  }
  persist();
  renderPane();
});

$('sex').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
  if (b && b.dataset.v !== state.sex) void switchSex(b.dataset.v as Sex);
});
$('slot').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
  if (b && b.dataset.v !== state.slot) switchSlot(b.dataset.v as Slot);
});
$('shot').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
  if (b) viewer.shot(b.dataset.v as Shot);
});
$('look').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
  if (!b) return;
  state.look = b.dataset.v as Look;
  viewer.setLook(state.look);
  pressed('look', state.look);
  $('legend').classList.toggle('on', state.look === 'gap');
  persist();
});
$('skin').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]');
  if (!b) return;
  state.skin = b.dataset.v as SkinMode;
  viewer.setSkin(state.skin);
  pressed('skin', state.skin);
  persist();
});
$<HTMLSelectElement>('clip').addEventListener('change', (e) => {
  const v = (e.target as HTMLSelectElement).value;
  viewer.play(v || null);
  renderStatus();
});
/** The app's clips in its own order, with Turkish names (a clip the list does not know keeps its file name). */
const CLIP_TR: Array<[string, string]> = [
  ['Idle_11', 'Bekleme 1'], ['Idle_12', 'Bekleme 2'], ['Walking', 'Yürüme'], ['Running', 'Koşma'], ['Big_Heart_Gesture', 'Kalp'],
  ['Cheer_with_Both_Hands_1', 'Tezahürat'], ['Scheming_Hand_Rub', 'El ovuşturma'], ['Stand_Clap_and_Sit_Down', 'Alkışlayıp oturma'],
  ['Step_Right_for_Exercise', 'Sağa adım'], ['mage_soell_cast_4', 'Büyü'], ['Walk_Backward_with_Grenade_inplace', 'Geri yürüme'],
  ['Sit_and_Drink', 'Oturup içme'], ['Fall1', 'Düşme'],
];
function fillClips(): void {
  const sel = $<HTMLSelectElement>('clip');
  const cur = sel.value;
  const have = viewer.clipNames();
  const names = [...CLIP_TR.map((c) => c[0]).filter((n) => have.includes(n)), ...have.filter((n) => !CLIP_TR.some((c) => c[0] === n))];
  const label = (n: string) => CLIP_TR.find((c) => c[0] === n)?.[1] ?? n.replace(/_/g, ' ');
  sel.innerHTML = '<option value="">T-pozu</option>' + names.map((n) => `<option value="${esc(n)}">${esc(label(n))}</option>`).join('');
  sel.value = names.includes(cur) ? cur : '';
}

$('undo').addEventListener('click', () => applyUndo(history.undo()));
$('redo').addEventListener('click', () => applyUndo(history.redo()));
addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
  const el = document.activeElement as HTMLElement | null;
  if (el && (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text')) return;
  e.preventDefault();
  applyUndo(e.shiftKey ? history.redo() : history.undo());
});

const fileInput = $<HTMLInputElement>('file');
for (const id of ['open', 'open2']) $(id).addEventListener('click', () => fileInput.click());
$('make2').addEventListener('click', () => void makeIn(state.slot === 'top' || state.slot === 'bottom' ? state.slot : 'top', true));
fileInput.addEventListener('change', async () => {
  const f = fileInput.files?.[0];
  fileInput.value = '';
  if (f) await openFile(f.name, await f.arrayBuffer(), true);
});
$('gosend').addEventListener('click', () => {
  state.tab = 'send';
  renderPane();
  // the page does not scroll (the view stays put): the settings column starts at the top of the send tab
  $('pane').scrollTop = 0;
});

const stage = $('stage');
stage.addEventListener('dragover', (e) => {
  e.preventDefault();
  stage.classList.add('dragging');
});
stage.addEventListener('dragleave', () => stage.classList.remove('dragging'));
stage.addEventListener('drop', async (e) => {
  e.preventDefault();
  stage.classList.remove('dragging');
  const f = e.dataTransfer?.files?.[0];
  if (f) await openFile(f.name, await f.arrayBuffer(), true);
});

// ---------- brush
let stroking: { id: number; dabs: FitParams['strokes']; last: { x: number; y: number; z: number } | null } | null = null;
const canvas = $<HTMLCanvasElement>('view');
function dabAt(clientX: number, clientY: number): void {
  const hit = viewer.pick(clientX, clientY);
  viewer.showCursor(hit, state.brush.radius);
  if (!hit || !stroking) return;
  const p = hit.point;
  const l = stroking.last;
  if (l && Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z) < state.brush.radius * 0.45) return;
  const b = state.brush;
  stroking.dabs.push({ x: p.x, y: p.y, z: p.z, radius: b.radius, amount: b.mode === 'smooth' ? 0 : b.mode === 'push' ? b.strength : -b.strength, mode: b.mode === 'smooth' ? 'smooth' : 'push' });
  stroking.last = { x: p.x, y: p.y, z: p.z };
}
canvas.addEventListener('pointerdown', (e) => {
    const { fitted } = V();
  if (state.tab !== 'brush' || !fitted || viewer.animating) return;
  const hit = viewer.pick(e.clientX, e.clientY);
  if (!hit) return;
  viewer.orbit = false;
  canvas.setPointerCapture(e.pointerId);
  stroking = { id: e.pointerId, dabs: [], last: null };
  dabAt(e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', (e) => {
    const { fitted } = V();
  if (state.tab !== 'brush' || !fitted) return;
  if (stroking && e.pointerId === stroking.id) dabAt(e.clientX, e.clientY);
  else if (e.pointerType === 'mouse') viewer.showCursor(viewer.pick(e.clientX, e.clientY), state.brush.radius);
});
const endStroke = (e: PointerEvent) => {
  if (!stroking || e.pointerId !== stroking.id) return;
  const dabs = stroking.dabs;
  stroking = null;
  viewer.orbit = true;
  if (e.pointerType !== 'mouse') viewer.showCursor(null, 0);
  if (!dabs.length) return;
  setParams({ ...prm, strokes: [...prm.strokes, ...dabs].slice(-400) }, true);
  if (state.tab === 'brush') renderPane();
  void refit();
};
canvas.addEventListener('pointerup', endStroke);
canvas.addEventListener('pointercancel', endStroke);
canvas.addEventListener('pointerleave', (e) => {
  if (!stroking && e.pointerType === 'mouse') viewer.showCursor(null, 0);
});

// ---------- sending
let sending = false;
interface SentRow { key: string; id: string; names: { tr: string; en: string }; sex: string; slot: string; createdAt: string; glbBytes: number; triangles: number; preview: string | null; asset: string }
let sent: SentRow[] = [];
let sentState: 'loading' | 'ready' | 'none' | 'error' = 'loading';

function sentHtml(): string {
  if (sentState === 'none') return '<li class="note">Gönderme bu görünümde kullanılamıyor (oturum ya da izin yok). İndir ile dosyayı alabilirsin.</li>';
  if (sentState === 'error') return '<li class="note">Liste okunamadı.</li>';
  if (sentState === 'loading') return '<li class="note">Yükleniyor…</li>';
  if (!sent.length) return '<li class="note">Henüz gönderilen yok.</li>';
  return sent.map((r) => {
    const when = new Date(r.createdAt);
    const date = Number.isNaN(when.getTime()) ? '' : when.toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const img = r.preview && /^[A-Za-z0-9_-]{8,64}$/.test(r.preview) ? `<img src="/_blob/${esc(r.preview)}" alt="">` : '<img alt="">';
    return `<li>${img}<div><div class="t">${esc(r.names.tr || r.id)}</div><div class="m num">${esc(r.id)}</div><div class="m">${esc(date)} · ${esc(fmt(r.triangles, 0))} üçgen · ${esc(kb(r.glbBytes))}</div></div><button class="btn" data-del="${esc(r.key)}">Sil</button></li>`;
  }).join('');
}

function renderSent(): void {
  const ul = document.getElementById('sent');
  if (ul) ul.innerHTML = sentHtml();
}

async function watchSent(): Promise<void> {
  const db = claude ? await claude.use('db') : null;
  if (!db) {
    sentState = 'none';
    renderSent();
    return;
  }
  const timer = window.setTimeout(() => {
    if (sentState === 'loading') {
      sentState = 'error';
      renderSent();
    }
  }, 10000);
  db.collection('packages').orderBy('createdAt', 'desc').limit(50).onSnapshot(
    (s) => {
      clearTimeout(timer);
      sentState = 'ready';
      sent = s.docs.map((d) => {
        const x = d.data() ?? {};
        const names = (x.names ?? {}) as { tr?: unknown; en?: unknown };
        return {
          key: d.id, id: String(x.id ?? ''), names: { tr: String(names.tr ?? ''), en: String(names.en ?? '') }, sex: String(x.sex ?? ''), slot: String(x.slot ?? ''),
          createdAt: String(x.createdAt ?? ''), glbBytes: Number(x.glbBytes ?? 0), triangles: Number(x.triangles ?? 0), preview: typeof x.preview === 'string' ? x.preview : null, asset: String(x.asset ?? ''),
        };
      });
      renderSent();
    },
    () => {
      clearTimeout(timer);
      sentState = 'error';
      renderSent();
    },
  );
}

async function makePackage(): Promise<{ json: string; glbBytes: number; meta: PackageMeta }> {
  const n = namesOf(state.slot);
  const meta: PackageMeta = { id: garmentId(state.sex, state.slot, n.suffix), names: { tr: n.tr.trim(), en: n.en.trim() } };
  const r = await call<'package'>({ t: 'package', sex: state.sex, slot: state.slot, prm: JSON.parse(JSON.stringify(prm)), meta }, [], busy);
  return { json: r.json, glbBytes: r.glbBytes, meta };
}

async function send(): Promise<void> {
  const { info, fitted } = V();
  if (sending) return;
  sending = true;
  refreshSendChecks();
  try {
    const [db, assets] = claude ? await Promise.all([claude.use('db'), claude.use('assets')]) : [null, null];
    if (!db || !assets) {
      toast('Gönderme bu görünümde kullanılamıyor; İndir ile dosyayı al.', true);
      return;
    }
    busy('package', 0.9);
    const pkg = await makePackage();
    const up = await assets.upload(new Blob([pkg.json], { type: 'application/json' }), { type: 'application/json' });
    let preview: string | null = null;
    try {
      viewer.play(null);
      $<HTMLSelectElement>('clip').value = '';
      viewer.shot('front');
      const png = await viewer.snapshot();
      if (png) preview = (await assets.upload(png, { type: 'image/png' })).id;
    } catch {
      /* the preview is optional */
    }
    const stamp = new Date();
    const key = `${pkg.meta.id}--${stamp.getTime()}`;
    await db.collection('packages').doc(key).set({
      id: pkg.meta.id, names: pkg.meta.names, sex: state.sex, slot: state.slot, asset: up.id, preview, sizeBytes: up.sizeBytes, glbBytes: pkg.glbBytes,
      triangles: fitted?.report.triangles ?? 0, fileName: info?.fileName ?? '', createdAt: stamp.toISOString(), format: 'socialhub-garment', version: 1,
    });
    toast(`Gönderildi: ${pkg.meta.id}. Sohbette "giysiyi al" de.`);
  } catch (e) {
    const err = e as { code?: string; message?: string };
    toast(`Gönderilemedi: ${err.message ?? String(e)}${err.code ? ` (${err.code})` : ''}`, true);
  } finally {
    sending = false;
    busy('', 0);
    refreshSendChecks();
  }
}

async function download(): Promise<void> {
  if (sending) return;
  sending = true;
  refreshSendChecks();
  try {
    const dl = claude ? await claude.use('downloads') : null;
    if (!dl) {
      toast('İndirme bu görünümde kullanılamıyor.', true);
      return;
    }
    const pkg = await makePackage();
    await dl.save({ filename: `${pkg.meta.id}.garment.json`, data: new Blob([pkg.json], { type: 'application/json' }) });
    toast('İndirildi.');
  } catch (e) {
    const err = e as { code?: string; message?: string };
    if (err.code !== 'declined') toast(`İndirilemedi: ${err.message ?? String(e)}`, true);
  } finally {
    sending = false;
    busy('', 0);
    refreshSendChecks();
  }
}

let armed = '';
async function removeSent(key: string, button: HTMLButtonElement): Promise<void> {
  if (armed !== key) {
    armed = key;
    button.textContent = 'Emin misin?';
    window.setTimeout(() => {
      if (armed === key) {
        armed = '';
        button.textContent = 'Sil';
      }
    }, 3000);
    return;
  }
  armed = '';
  const row = sent.find((r) => r.key === key);
  try {
    const [db, assets] = claude ? await Promise.all([claude.use('db'), claude.use('assets')]) : [null, null];
    if (!db) return;
    await db.collection('packages').doc(key).delete();
    if (assets && row) {
      for (const id of [row.asset, row.preview]) if (id) await assets.delete(id).catch(() => undefined);
    }
    toast('Silindi.');
  } catch (e) {
    toast(`Silinemedi: ${e instanceof Error ? e.message : String(e)}`, true);
  }
}

// ---------- start
async function start(hotData: unknown): Promise<void> {
  try {
    loadSaved(JSON.parse(localStorage.getItem('garment-studio.v1') ?? 'null'));
  } catch {
    /* no saved settings */
  }
  if (hotData && typeof hotData === 'object' && 'v' in (hotData as object)) loadSaved(hotData);
  prm = state.params[state.slot] ?? defaultParams(state.slot);
  history = new History<FitParams>(prm);
  pressed('sex', state.sex);
  pressed('slot', state.slot);
  pressed('look', state.look);
  pressed('skin', state.skin);
  $('legend').classList.toggle('on', state.look === 'gap');
  viewer.setSlot(state.slot);
  viewer.setLook(state.look);
  viewer.setSkin(state.skin);
  applyTheme();
  renderReport();
  renderPane();
  claude?.hot?.snapshot(() => ({ ...state, params: { ...state.params, [state.slot]: prm } }));
  try {
    await viewer.setBody(state.sex);
    fillClips();
    viewer.shot('front');
  } catch (e) {
    toast(`Gövde yüklenemedi: ${e instanceof Error ? e.message : String(e)}`, true);
  }
  renderSlots();
  renderStatus();
  void watchSent();
  // each slot's kept file, the chosen slot first; the page's one file from before the slots had their own goes to the chosen slot
  for (const s of [state.slot, ...SLOTS.filter((x) => x !== state.slot)]) {
    const kept = await keptFile(`slot:${s}`);
    if (kept?.name === MADE_MARK) await makeIn(s, false);
    else if (kept) await openFile(kept.name, kept.bytes, false, s);
  }
  if (!wornSlots().length) {
    const old = await keptFile('last');
    if (old) {
      await openFile(old.name, old.bytes, true, state.slot);
      void forgetFile('last');
    }
  }
}

const hot = claude?.hot;
if (hot?.ready) hot.ready((d) => void start(d));
else void start(hot?.data ?? null);
