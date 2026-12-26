import { classOfChip, type PhoneClass } from './phone.ts';

/**
 * The level the map and the homes start at, from the class of the phone's graphics chip (`phone.ts`, the one list of chips). Only a first
 * guess: `governor.ts` watches the pace and `memory.ts` remembers what came of it. Pure.
 */
export type Strength = 'low' | 'medium' | 'high';
export const STRENGTHS: readonly Strength[] = ['low', 'medium', 'high'];
export const weaker = (a: Strength, b: Strength): Strength => (STRENGTHS.indexOf(a) < STRENGTHS.indexOf(b) ? a : b);
export const below = (s: Strength): Strength => STRENGTHS[Math.max(0, STRENGTHS.indexOf(s) - 1)]!;

export const strengthOfClass = (is: PhoneClass): Strength => (is === 'weak' ? 'low' : is === 'middle' ? 'medium' : 'high');

/** `gpu`: what the phone calls its graphics chip. An unknown Android chip is taken for a weak one: starting too low looks fine, starting too high stutters. */
export const strengthOf = (gpu: string, os: string): Strength => strengthOfClass(classOfChip(gpu) ?? (os === 'ios' || os === 'web' ? 'middle' : 'weak'));
