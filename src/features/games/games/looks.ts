import type { GameLook } from '../../../core/theme/gameLook.ts';
import { okeyLook } from '../../okey/public.ts';

import { battleshipLook } from './battleship/look.ts';
import { categoriesLook } from './categories/look.ts';
import { chessLook } from './chess/look.ts';
import { backgammonLook } from './backgammon/look.ts';
import { pistiLook } from './pisti/look.ts';
import { batakLook } from './batak/look.ts';
import { vampireLook } from './vampire/look.ts';
import { golfLook } from './golf/look.ts';
import { headballLook } from './headball/look.ts';
import { bowlingLook } from './bowling/look.ts';
import { colorstormLook } from './colorstorm/look.ts';
import { forbiddenLook } from './forbidden/look.ts';
import { korebeLook } from './korebe/look.ts';
import { copsrobbersLook } from './copsrobbers/look.ts';
import { giantballLook } from './giantball/look.ts';
import { hideseekLook } from './hideseek/look.ts';
import { starshipLook } from './starship/look.ts';
import { dodgeballLook } from './dodgeball/look.ts';
import { dragonLook } from './dragon/look.ts';
import { estateLook } from './estate/look.ts';
import { kingLook } from './king/look.ts';
import { rummy51Look } from './rummy51/look.ts';
import { bluffLook } from './bluff/look.ts';
import { checkersLook } from './checkers/look.ts';
import { fourupLook } from './fourup/look.ts';
import { mangalaLook } from './mangala/look.ts';
import { dominoLook } from './domino/look.ts';
import { hockeyLook } from './hockey/look.ts';
import { hoopsLook } from './hoops/look.ts';
import { poolLook } from './pool/look.ts';
import { sketchLook } from './sketch/look.ts';
import { ludoLook } from './ludo/look.ts';
import { memoryLook } from './memory/look.ts';
import { nightfallLook } from './nightfall/look.ts';
import { racingLook } from './racing/look.ts';
import { subwayLook } from './subway/look.ts';
import { triviaLook } from './trivia/look.ts';
import { wordChainLook } from './word_chain/look.ts';

/**
 * Every game's look (docs/GAME-LOOKS.md): the ONE list. Pure, so a test checks that each room game has one and that its text is readable.
 * Okey is its own module; its look comes through that module's public entry.
 */
export const GAME_LOOKS: readonly GameLook[] = [triviaLook, memoryLook, wordChainLook, subwayLook, racingLook, okeyLook, nightfallLook,
  battleshipLook, ludoLook, categoriesLook, chessLook, backgammonLook, pistiLook, batakLook, vampireLook, sketchLook, poolLook, golfLook, hoopsLook, hockeyLook, headballLook, korebeLook, bowlingLook, colorstormLook, forbiddenLook, starshipLook, hideseekLook, estateLook, kingLook, rummy51Look, bluffLook, checkersLook, fourupLook, mangalaLook,dominoLook, copsrobbersLook, giantballLook, dragonLook, dodgeballLook];

const BY_ID = new Map(GAME_LOOKS.map((l) => [l.id, l]));

/** The look of a game, or null for a game this app version does not know (the app's own theme is used then). */
export const gameLook = (id: string | null | undefined): GameLook | null => (id ? (BY_ID.get(id) ?? null) : null);
