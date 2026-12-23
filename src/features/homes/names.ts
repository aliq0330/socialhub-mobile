import { translate, translateOr } from '@/core/i18n';

import type { RoomUse } from './engine/types';

/** Names of data in the active language. Components that show them call `useT()` / `useLanguage()` so that they follow a change of language. */
export const pieceName = (k: string): string => translateOr(`homeParts.piece.${k}`, k);
export const finishName = (s: string): string => translateOr(`homeParts.finish.${s}`, translateOr(`homeParts.art.${s}`, s));
export const groupName = (g: string): string => translateOr(`homeParts.finishGroup.${g}`, g);
export const slotName = (s: string): string => translateOr(`homeParts.slot.${s}`, s);
export const openingName = (k: string): string => translateOr(`homeParts.opening.${k}`, k);
export const categoryName = (c: string): string => translateOr(`homeParts.category.${c}`, c);
export const roomName = (u: RoomUse | string): string => translateOr(`homeParts.use.${u}`, u);
export const templateName = (id: string): string => translateOr(`homeParts.template.${id}`, id);
export const templateNote = (id: string): string => translateOr(`homeParts.templateNote.${id}`, '');
export const wallName = (k: string): string => translateOr(`homeParts.wall.${k}`, k);
export const areaName = (k: string): string => translateOr(`homeParts.area.${k}`, k);
export const roofName = (k: string): string => translateOr(`homeParts.roof.${k}`, k);
export const railName = (k: string): string => translateOr(`homeParts.rail.${k}`, k);
export const actName = (act: string, on: boolean): string => translateOr(`homeParts.act.${act}_${on ? 'on' : 'off'}`, translate('homes.visit.use'));
