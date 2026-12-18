/**
 * Weapon data. Names are invented; the models are Quaternius CC0 (assets/nightfall/THIRD_PARTY.md). The server uses these numbers to
 * decide every shot; the phone uses the same numbers for the crosshair, the viewmodel recoil and the buy menu.
 */
export type WeaponId = 'volk' | 'talon' | 'hornet' | 'longbow' | 'breacher' | 'viper' | 'judge' | 'knife';
export type GrenadeId = 'he' | 'smoke';
export type WeaponClass = 'rifle' | 'smg' | 'sniper' | 'shotgun' | 'pistol' | 'melee';
export type SlotKind = 'primary' | 'secondary' | 'melee';
export type SoundId = 'fire_ak' | 'fire_m4' | 'fire_smg' | 'fire_sniper' | 'fire_shotgun' | 'fire_glock' | 'fire_deagle' | 'knife_swing';
export type ReloadSound = 'reload_rifle' | 'reload_smg' | 'reload_pistol' | 'shotgun_pump' | 'bolt';

export interface WeaponDef {
  id: WeaponId;
  cls: WeaponClass;
  slot: SlotKind;
  price: number;
  /** Damage of one bullet (one pellet for the shotgun) at 0 m to the chest. */
  damage: number;
  pellets: number;
  /** Share of the damage that goes through kevlar (the rest is mostly absorbed). */
  armorPen: number;
  headMult: number;
  /** Damage multiplier per 10 m of distance. */
  rangeMod: number;
  /** Max distance a bullet counts (m). */
  range: number;
  /** Seconds between shots. */
  interval: number;
  auto: boolean;
  mag: number;
  reserve: number;
  reload: number;
  draw: number;
  /** Multiplier of the running speed with this weapon in hand. */
  speed: number;
  /** Money for a kill with this weapon. */
  killReward: number;
  /** Inaccuracy (radians, cone half-angle) standing still, moving at full speed, in the air; crouch multiplies by `crouch`. */
  spreadStand: number;
  spreadMove: number;
  spreadAir: number;
  crouch: number;
  /** Multiplier while aiming down the sights / scoped. */
  ads: number;
  /** Field of view multiplier while aiming (0.25 = 4x scope). */
  zoom: number;
  /** Extra inaccuracy per consecutive shot, recovered at `recover` per second. */
  bloom: number;
  recover: number;
  /** View kick per shot (radians) for the pattern below; the pattern is the same every spray so players can learn it. */
  kick: number;
  sound: SoundId;
  reloadSound: ReloadSound;
  /** Tracer every n-th bullet (1 = every bullet). */
  tracer: number;
  /** Units: shells loaded one by one (shotgun) or the whole magazine. */
  shellReload: boolean;
}

const RIFLE_PATTERN_SEED = [
  [0, 1],
  [0, 1.1],
  [0.05, 1.2],
  [-0.05, 1.3],
  [0.1, 1.3],
  [0.2, 1.2],
  [0.35, 1.0],
  [0.5, 0.8],
  [0.3, 0.6],
  [-0.2, 0.5],
  [-0.6, 0.4],
  [-0.9, 0.3],
  [-0.8, 0.2],
  [-0.4, 0.2],
  [0.2, 0.2],
  [0.7, 0.2],
  [1.0, 0.1],
  [0.8, 0.1],
  [0.2, 0.1],
  [-0.5, 0.1],
  [-0.9, 0.1],
  [-0.7, 0.1],
  [-0.1, 0.1],
  [0.5, 0.1],
] as const;

/**
 * Recoil pattern of shot `n` (0-based) of a spray: [yaw, pitch] in units of the weapon's `kick`. Positive pitch kicks up, positive yaw to
 * the right. After the table the pattern keeps swaying left and right.
 */
export function recoilStep(def: WeaponDef, n: number): [number, number] {
  if (def.cls === 'sniper' || def.cls === 'shotgun' || def.cls === 'melee') return [0, 1];
  const t = RIFLE_PATTERN_SEED;
  const style = def.id === 'talon' ? -0.8 : def.id === 'hornet' ? 0.7 : def.cls === 'pistol' ? 0.4 : 1;
  const row = t[n];
  if (row) return [row[0] * style, row[1]];
  return [Math.sin(n * 0.7) * 0.8 * style, 0.1];
}

/** Sum of the pattern up to shot n: where the bullet goes relative to the aim (the client shows the same as a view kick). */
export function recoilOffset(def: WeaponDef, n: number): [number, number] {
  let y = 0;
  let p = 0;
  const steps = Math.min(n, 40);
  for (let i = 0; i < steps; i++) {
    const [dy, dp] = recoilStep(def, i);
    y += dy * def.kick;
    p += dp * def.kick;
  }
  return [y, p];
}

const deg = Math.PI / 180;

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  volk: {
    id: 'volk',
    cls: 'rifle',
    slot: 'primary',
    price: 2700,
    damage: 36,
    pellets: 1,
    armorPen: 0.775,
    headMult: 4,
    rangeMod: 0.98,
    range: 180,
    interval: 0.1,
    auto: true,
    mag: 30,
    reserve: 90,
    reload: 2.45,
    draw: 1.0,
    speed: 0.9,
    killReward: 300,
    spreadStand: 0.25 * deg,
    spreadMove: 6 * deg,
    spreadAir: 12 * deg,
    crouch: 0.75,
    ads: 0.55,
    zoom: 0.8,
    bloom: 0.55 * deg,
    recover: 9 * deg,
    kick: 0.42 * deg,
    sound: 'fire_ak',
    reloadSound: 'reload_rifle',
    tracer: 1,
    shellReload: false,
  },
  talon: {
    id: 'talon',
    cls: 'rifle',
    slot: 'primary',
    price: 3100,
    damage: 33,
    pellets: 1,
    armorPen: 0.7,
    headMult: 4,
    rangeMod: 0.97,
    range: 180,
    interval: 0.09,
    auto: true,
    mag: 30,
    reserve: 90,
    reload: 3.05,
    draw: 1.0,
    speed: 0.92,
    killReward: 300,
    spreadStand: 0.2 * deg,
    spreadMove: 5.5 * deg,
    spreadAir: 12 * deg,
    crouch: 0.75,
    ads: 0.5,
    zoom: 0.8,
    bloom: 0.45 * deg,
    recover: 10 * deg,
    kick: 0.34 * deg,
    sound: 'fire_m4',
    reloadSound: 'reload_rifle',
    tracer: 1,
    shellReload: false,
  },
  hornet: {
    id: 'hornet',
    cls: 'smg',
    slot: 'primary',
    price: 1500,
    damage: 27,
    pellets: 1,
    armorPen: 0.65,
    headMult: 4,
    rangeMod: 0.82,
    range: 120,
    interval: 0.075,
    auto: true,
    mag: 30,
    reserve: 120,
    reload: 2.6,
    draw: 0.8,
    speed: 0.98,
    killReward: 600,
    spreadStand: 0.5 * deg,
    spreadMove: 2.5 * deg,
    spreadAir: 8 * deg,
    crouch: 0.8,
    ads: 0.7,
    zoom: 0.88,
    bloom: 0.35 * deg,
    recover: 12 * deg,
    kick: 0.24 * deg,
    sound: 'fire_smg',
    reloadSound: 'reload_smg',
    tracer: 2,
    shellReload: false,
  },
  longbow: {
    id: 'longbow',
    cls: 'sniper',
    slot: 'primary',
    price: 4750,
    damage: 115,
    pellets: 1,
    armorPen: 0.975,
    headMult: 4,
    rangeMod: 0.99,
    range: 300,
    interval: 1.45,
    auto: false,
    mag: 5,
    reserve: 30,
    reload: 3.6,
    draw: 1.2,
    speed: 0.8,
    killReward: 100,
    spreadStand: 5 * deg,
    spreadMove: 12 * deg,
    spreadAir: 20 * deg,
    crouch: 0.85,
    /** Scoped: almost no inaccuracy when standing still. */
    ads: 0.012,
    zoom: 0.25,
    bloom: 0,
    recover: 20 * deg,
    kick: 2.2 * deg,
    sound: 'fire_sniper',
    reloadSound: 'bolt',
    tracer: 1,
    shellReload: false,
  },
  breacher: {
    id: 'breacher',
    cls: 'shotgun',
    slot: 'primary',
    price: 1200,
    damage: 24,
    pellets: 9,
    armorPen: 0.5,
    headMult: 2,
    rangeMod: 0.6,
    range: 40,
    interval: 0.88,
    auto: false,
    mag: 7,
    reserve: 32,
    reload: 0.5,
    draw: 1.0,
    speed: 0.88,
    killReward: 900,
    spreadStand: 3.2 * deg,
    spreadMove: 4 * deg,
    spreadAir: 6 * deg,
    crouch: 0.95,
    ads: 0.85,
    zoom: 0.9,
    bloom: 0,
    recover: 10 * deg,
    kick: 2.8 * deg,
    sound: 'fire_shotgun',
    reloadSound: 'shotgun_pump',
    tracer: 1,
    shellReload: true,
  },
  viper: {
    id: 'viper',
    cls: 'pistol',
    slot: 'secondary',
    price: 200,
    damage: 28,
    pellets: 1,
    armorPen: 0.47,
    headMult: 4,
    rangeMod: 0.85,
    range: 90,
    interval: 0.15,
    auto: false,
    mag: 20,
    reserve: 120,
    reload: 2.2,
    draw: 0.6,
    speed: 1,
    killReward: 300,
    spreadStand: 0.6 * deg,
    spreadMove: 2.2 * deg,
    spreadAir: 6 * deg,
    crouch: 0.85,
    ads: 0.7,
    zoom: 0.9,
    bloom: 0.6 * deg,
    recover: 9 * deg,
    kick: 0.55 * deg,
    sound: 'fire_glock',
    reloadSound: 'reload_pistol',
    tracer: 1,
    shellReload: false,
  },
  judge: {
    id: 'judge',
    cls: 'pistol',
    slot: 'secondary',
    price: 700,
    damage: 63,
    pellets: 1,
    armorPen: 0.93,
    headMult: 4,
    rangeMod: 0.81,
    range: 120,
    interval: 0.27,
    auto: false,
    mag: 7,
    reserve: 35,
    reload: 2.2,
    draw: 0.7,
    speed: 0.96,
    killReward: 300,
    spreadStand: 0.35 * deg,
    spreadMove: 4.5 * deg,
    spreadAir: 9 * deg,
    crouch: 0.85,
    ads: 0.6,
    zoom: 0.85,
    bloom: 2.2 * deg,
    recover: 7 * deg,
    kick: 2.0 * deg,
    sound: 'fire_deagle',
    reloadSound: 'reload_pistol',
    tracer: 1,
    shellReload: false,
  },
  knife: {
    id: 'knife',
    cls: 'melee',
    slot: 'melee',
    price: 0,
    /** Quick slash; ALT is the heavy stab (KNIFE_HEAVY), from behind it kills. */
    damage: 40,
    pellets: 1,
    armorPen: 0.85,
    headMult: 1,
    rangeMod: 1,
    range: 1.9,
    interval: 0.45,
    auto: true,
    mag: 0,
    reserve: 0,
    reload: 0,
    draw: 0.4,
    speed: 1.04,
    killReward: 1500,
    spreadStand: 0,
    spreadMove: 0,
    spreadAir: 0,
    crouch: 1,
    ads: 1,
    zoom: 1,
    bloom: 0,
    recover: 1,
    kick: 0.4 * deg,
    sound: 'knife_swing',
    reloadSound: 'reload_pistol',
    tracer: 0,
    shellReload: false,
  },
};

export const KNIFE_HEAVY = { damage: 65, backstab: 180, interval: 1.0, range: 1.6 };

export const WEAPON_IDS: WeaponId[] = ['volk', 'talon', 'hornet', 'longbow', 'breacher', 'viper', 'judge', 'knife'];
export const PRIMARY_IDS: WeaponId[] = ['volk', 'talon', 'hornet', 'longbow', 'breacher'];
export const SECONDARY_IDS: WeaponId[] = ['viper', 'judge'];

export interface GrenadeDef {
  id: GrenadeId;
  price: number;
  fuse: number;
  /** HE: damage at the centre and radius; smoke: cloud radius and how long it lasts. */
  damage: number;
  radius: number;
  duration: number;
}

export const GRENADES: Record<GrenadeId, GrenadeDef> = {
  he: { id: 'he', price: 300, fuse: 1.6, damage: 98, radius: 7, duration: 0 },
  smoke: { id: 'smoke', price: 300, fuse: 1.8, damage: 0, radius: 4.6, duration: 17 },
};

export const GRENADE_SPEED = 17;
export const GRENADE_ROLL_SPEED = 7;

/** Equipment for sale. */
export const EQUIPMENT = {
  kevlar: { price: 650 },
  helmet: { price: 350 },
  kit: { price: 400 },
} as const;

export type BuyItem = WeaponId | GrenadeId | 'kevlar' | 'kevlar_helmet' | 'kit';

export const BUY_ITEMS: BuyItem[] = ['volk', 'talon', 'hornet', 'longbow', 'breacher', 'viper', 'judge', 'kevlar', 'kevlar_helmet', 'he', 'smoke', 'kit'];

/** Weapons only one side may buy (as in the genre): the AK-style rifle for attackers, the M4-style rifle and the kit for defenders. */
export function canTeamBuy(team: 'attackers' | 'defenders', item: BuyItem): boolean {
  if (item === 'volk') return team === 'attackers';
  if (item === 'talon' || item === 'kit') return team === 'defenders';
  return true;
}

export function isWeaponId(v: unknown): v is WeaponId {
  return typeof v === 'string' && (WEAPON_IDS as string[]).includes(v);
}

export function isBuyItem(v: unknown): v is BuyItem {
  return typeof v === 'string' && (BUY_ITEMS as string[]).includes(v);
}

/**
 * Inaccuracy (radians) of the next bullet. `speed01` is the ground speed as a share of the running speed, `bloom` the accumulated
 * spray penalty.
 */
export function inaccuracy(def: WeaponDef, o: { speed01: number; air: boolean; crouch: number; aiming: boolean; bloom: number }): number {
  let a = def.spreadStand + (def.spreadMove - def.spreadStand) * Math.min(1, Math.max(0, o.speed01 - 0.25) / 0.75);
  if (o.air) a = def.spreadAir;
  a *= 1 + (def.crouch - 1) * o.crouch;
  a += o.bloom;
  if (o.aiming) a *= def.ads;
  // The sniper is inaccurate while scoped and moving.
  if (def.cls === 'sniper' && o.aiming && o.speed01 > 0.3) a = Math.max(a, def.spreadMove * 0.3);
  return a;
}

/** Damage after distance, before the hit-group multiplier and armour. */
export function rangedDamage(def: WeaponDef, distance: number): number {
  return def.damage * Math.pow(def.rangeMod, distance / 10);
}
