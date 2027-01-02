# Game looks: every game in its own theme

Added 2026-12-22 (owner's request: every game has its own theme and its own in-game screens). A game no longer looks like the app around it:
its lobby, play screen, results, menu and best-times screens are drawn in its own colours, typeface and artwork. The pages around the games (games home,
game detail, "play on your phone", history) keep the app's design; there a game shows itself with its card (`GameCard`, `GameThumb` in `components/Covers.tsx`):
colours in `colors.gameCards`, picture and name size in `components/coverArt.ts`, the name in the game's typeface.

| Game | Idea | Typeface | Artwork (`LookArtId`) |
| --- | --- | --- | --- |
| Trivia | Theatre stage: velvet curtain, marquee whose bulbs go out with the time, desks with lamps | Righteous | `curtain` |
| Memory | Wall of İznik tiles; the only look with a light ground | Reem Kufi Bold | `tiles` |
| Word chain | School blackboard, every player writes in their own chalk | Patrick Hand | `chalkboard` |
| Rüzgâr Kuryeleri | The sky after sunset: indigo, a turquoise wind, coral light | Exo 2 Black Italic | `wind` |
| Racing | Asphalt, signal red, chequered flag | Barlow Condensed ExtraBold Italic | `checkers` |
| Okey | Catpa purple, lime, ivory tiles with a paw; the worn table theme recolours the whole look (`okey/themes.ts`) | Yeseva One | `felt` |
| Bowling | Neon hall at night: turquoise and pink on violet black | Lobster | `lane` |
| Renk Fırtınası (Color Storm) | Night sky over a round table, a pinwheel of four elements | Bungee | `storm` |
| Şehrin Sahibi (City Tycoon) | Seaside at sunset: turquoise header, golden sun, deep blue ground, coral roofs | DynaPuff Bold | `skyline` |
| Gemideki Hain (The Traitor Aboard) | Space ship at night: ice blue on deep navy, warning orange and red | Chakra Petch Bold | `starship` |
| Yakan Top (Dodgeball) | Sports hall in the evening: cherry red and royal blue on deep navy, sun yellow | Racing Sans One | `dodgeball` |
| Hırsız Polis (Cops & Robbers) | An old Istanbul neighbourhood in the evening: lamp amber and police blue on night ink | Grandstander | `neighbourhood` |
| Balon Savaşı (Balloon Battle) | A clear morning above the clouds: sky blue, white clouds, sun yellow against grape purple | Cherry Bomb One | `balloons` |
| Dev Top (Giant Ball) | Street at night before kick-off: neon turquoise and warm red on violet blue | Kanit Black Italic | `giantball` |
| Efsane Geçitler (Legendary Passes) | Inside a volcano: ember orange on plum black, violet rock | Metamorphous | `flames` |
| Hangisi Sahte? (Spot the Fake) | An old school at night: ink blue, blackboard green, the warm yellow of a torch | Coiny | `disguise` |
| Dama (Checkers) | Old inn: walnut, brass, tulip inlay | Philosopher Bold | `tulip` |
| Dörtle (Four Up) | Seaside at night: royal blue, red and yellow discs | Alfa Slab One | `discs` |
| Mangala | Garden table: leaf green, carved wood, coloured glass | Marmelad | `hollows` |
| Domino (Dominoes) | By the fireside: wine red, ivory, brass | Oswald Bold | `dominoes` |
| King | A ball at the palace: bordeaux velvet, candle gold | Abril Fatface | `crown` |
| 51 | Saloon of an old steamer: deep sea blue, brass, linen | Fjalla One | `steamer` |
| Blöf (Bluff) | Back room at midnight: bottle green, lipstick red | Pacifico | `mask` |
| Yasak Kelime (Forbidden Words) | Stage and posters: sun yellow, black, red; light ground | Anton | `megaphone` |

The other arcade games: `games/<id>/look.ts`.

The scoreboard of a match is drawn from the look too; its frame (paper, wood, LED ...) is named in `kit/score/boards.ts` (`docs/MATCH-TALK.md` §2).

## How it works
- A look is **data**: `games/<id>/look.ts`, type `GameLook` in `src/core/theme/gameLook.ts` (colours as `#RRGGBB`, one
  typeface, font scale, corner style, artwork id). The single list is `src/features/games/games/looks.ts`; `gameLook(id)` finds one.
- `GameLookProvider` turns the look into a normal `Theme`, so every shared component inside a game takes the game's colours, corners and title font
  without knowing about it. Screens keep using `useTheme().colors` and `useStyles`. Glass is flat inside a look; the status bar is light.
- A look is the same in the app's light and dark theme.
- `plain` on the provider takes only the colours and leaves the app's typeface and corners: the room before a match, making a room and quick match (RULES.md J.29).
- `withGameLook(look, Screen)` wraps a game's own routes (Rüzgâr Kuryeleri, Racing, Okey). `GameRoomScreen` wraps lobby, play and results.
- `LookArt` draws the artwork (SVG, no picture files). `quiet` is the version for blocks full of words (the lobby's room sign, the results stage): the motif stays
  faint or at the bottom edge so nothing crosses the text. `LookBanner` is the sign over a game's menu, `GameLookHeader` draws the stack header in the look.
- Layout is the app's "Canlı" design; radii of shared controls come from `theme.radius`, so a look's corner style reaches buttons, chips, lists and fields.
  Never hard-code a radius in a shared component.
- Typefaces are loaded at run time with `expo-font` (`src/core/theme/gameFonts.ts`), only when a look or the game's card is on screen; until then titles use the app's font.
  Files and licences: `assets/fonts/games/` (SIL OFL 1.1, `THIRD_PARTY.md`). Titles, numbers and buttons use them where legible; body text stays the app's typeface (Sora).

## The three rebuilt play screens (all `fullScreen: true`)
- **Trivia** (`TriviaView.tsx`, `bulbs.ts`): bulbs = time left; all light up for a correct answer. Phones under 720 pt get smaller contestants.
- **Memory** (`MemoryView.tsx`, `Tile.tsx`, `tiles.ts`): closed tiles join into one pattern, 15 own motifs differ in shape as well as colour, found pairs are framed
  in the finder's colour. The flip animation is off with Reduce Motion.
- **Word chain** (`WordChainView.tsx`, `Chalkboard.tsx`, `chain.ts`): the ring round a word's last letter is tied to the next word (for a closing "ğ" the letter
  before it, as on the server); what you type appears on the board. Words that no longer fit are listed under the board.
- `StageNotice` shows error > connection > watching; `StageClose` is the way out. Rules, timing and scores are unchanged: the server still decides everything.

## Adding a look for a new game
1. `games/<id>/look.ts` + a line in `games/looks.ts`; a new `LookArtId` needs its drawing in `LookArt.tsx`.
2. A new typeface: check that it has ç ğ ı İ ö ş ü, enter in `src/core/theme/fontLanguages.ts` which of Russian, Arabic, Hindi, Vietnamese and Thai it can write (a title in another one is in the phone's own heavy font), add the `.ttf` and its licence to `assets/fonts/games/`, `THIRD_PARTY.md` and `gameFonts.ts`.
3. Its card: colours in `colors.gameCards` (`src/core/theme/colors.ts`), a picture with a transparent ground in `assets/art/covers/` (never a photograph; `docs/design/renkli-mockup/models.py`, licence row) and a line in `components/coverArt.ts`.
4. `npm test`: `games/__tests__/looks.test.ts` fails for a game without a look, two games sharing a colour/font/artwork, text under 4.5:1 contrast, or a font without a licence.

## Not proven
No phone run (`UI_ONLY`): font loading in Expo Go, VoiceOver order, keyboard behaviour of the blackboard on a real iPhone. Checked only in desktop Chromium
(390×844, 375×667, 844×390) with made-up room data for the room games.

`<GameLookProvider over>` is for something that lies over a match beside it (chat, gifts, microphone, settings): in Arabic the provider draws a left-to-right layer of its own, and without `over` that layer takes a share of the screen.
