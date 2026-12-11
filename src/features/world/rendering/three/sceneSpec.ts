import type { Rect, WorldLayout } from '../../engine/types.ts';

import { decorFor, type VenueDecor } from './decor/index.ts';

/**
 * A static description of a venue's 3D scene, derived from the same `WorldLayout` the engine collides against.
 * Because the walls, tables and seats ARE the layout's colliders and seats, what you see is what blocks you.
 * Heights and colours are presentation only. There are no model files; the scene is built from boxes.
 */
export type BoxRole = 'wall' | 'furniture' | 'counter';

export interface SceneBox {
  cx: number;
  cz: number;
  w: number;
  d: number;
  h: number;
  role: BoxRole;
  /** Which outer wall of the room this belongs to, or null for interior pieces. */
  side: Side | null;
}

export type Side = 'north' | 'south' | 'east' | 'west';

export interface SceneMarker {
  id: string;
  x: number;
  z: number;
  radius: number;
  kind: string;
  label: string;
}

export interface ScenePalette {
  sky: string;
  floor: string;
  wall: string;
  furniture: string;
  counter: string;
  seat: string;
  marker: string;
  fog: string;
}

export interface SceneSpec {
  venueId: string;
  floor: { cx: number; cz: number; w: number; d: number };
  boxes: SceneBox[];
  seats: Array<{ id: string; x: number; z: number; rot: number }>;
  markers: SceneMarker[];
  palette: ScenePalette;
  outdoor: boolean;
  bounds: Rect;
  /** Hand-placed decoration; when present it replaces the blockout furniture and chairs (the outer walls stay). */
  decor: VenueDecor | null;
}

const PALETTES: Record<WorldLayout['theme'], ScenePalette> = {
  indoor: { sky: '#1B2030', floor: '#C9BFAE', wall: '#E8E2D6', furniture: '#8B5E3C', counter: '#5B4636', seat: '#B5523B', marker: '#F5C542', fog: '#1B2030' },
  stage: { sky: '#0B0B14', floor: '#2A2A3A', wall: '#1B1B2A', furniture: '#4A3F6B', counter: '#3A2F58', seat: '#8B2E4A', marker: '#F28C28', fog: '#0B0B14' },
  outdoor: { sky: '#8EC8F0', floor: '#6DB36B', wall: '#3E8A4A', furniture: '#9A7B52', counter: '#7A6044', seat: '#A8845A', marker: '#F5C542', fog: '#8EC8F0' },
  water: { sky: '#9DD4F2', floor: '#3FA7D6', wall: '#D8C9A3', furniture: '#B58C5A', counter: '#8E6B43', seat: '#E5E0D0', marker: '#F5C542', fog: '#9DD4F2' },
};

export const WALL_HEIGHT = 2.8;
const EDGE = 0.6;

function touchesBoundary(r: Rect, b: Rect, edge = EDGE): boolean {
  return r.minX <= b.minX + edge || r.maxX >= b.maxX - edge || r.minZ <= b.minZ + edge || r.maxZ >= b.maxZ - edge;
}

/** The outer wall a boundary piece belongs to: the edge it lies closest to. */
export function sideOf(r: Rect, b: Rect): Side {
  const gaps: Array<[Side, number]> = [
    ['south', r.minZ - b.minZ],
    ['north', b.maxZ - r.maxZ],
    ['west', r.minX - b.minX],
    ['east', b.maxX - r.maxX],
  ];
  return gaps.sort((x, y) => x[1] - y[1])[0]![0];
}

/**
 * `exactEdge`: only a piece that really reaches the boundary is an outer wall (a dressed venue has furniture 0.5 m from a wall, such as the courtroom's
 * balustrade or the cinema's stage, which must not be drawn as a wall of the hall's height).
 */
export function classifyCollider(r: Rect, bounds: Rect, exactEdge = false): { role: BoxRole; h: number; side: Side | null } {
  const w = r.maxX - r.minX;
  const d = r.maxZ - r.minZ;
  const thin = Math.min(w, d) <= 0.5 && Math.max(w, d) >= 3;
  const edge = touchesBoundary(r, bounds, exactEdge ? 0.05 : EDGE);
  if (thin || edge) return { role: 'wall', h: WALL_HEIGHT, side: edge ? sideOf(r, bounds) : null };
  const area = w * d;
  if (area < 1.6) return { role: 'furniture', h: 0.75, side: null };
  return { role: 'counter', h: 1.05, side: null };
}

export function buildSceneSpec(layout: WorldLayout): SceneSpec {
  const b = layout.bounds;
  const outdoor = layout.theme === 'outdoor' || layout.theme === 'water';
  const decor = decorFor(layout);
  const boxes: SceneBox[] = layout.colliders.map((r) => {
    const c = classifyCollider(r, b, decor !== null);
    // Outdoors, boundary "walls" become low hedges/railings so the sky stays open.
    let h = outdoor && c.role === 'wall' ? 0.9 : c.h;
    if (decor && c.side) h = decor.wallHeight;
    return { cx: (r.minX + r.maxX) / 2, cz: (r.minZ + r.maxZ) / 2, w: r.maxX - r.minX, d: r.maxZ - r.minZ, h, role: c.role, side: c.side };
  });
  return {
    venueId: layout.venueId,
    floor: { cx: (b.minX + b.maxX) / 2, cz: (b.minZ + b.maxZ) / 2, w: b.maxX - b.minX, d: b.maxZ - b.minZ },
    boxes,
    seats: layout.seats.map((s) => ({ id: s.id, x: s.x, z: s.z, rot: s.rot })),
    markers: layout.interactionPoints.map((p) => ({ id: p.id, x: p.x, z: p.z, radius: p.radius, kind: p.kind, label: p.label })),
    palette: decor ? { ...PALETTES[layout.theme], ...decor.palette } : PALETTES[layout.theme],
    outdoor,
    bounds: b,
    decor,
  };
}
