import type { VictoryShape } from './victoryShapes.ts';

export type VictoryMotion = 'rain' | 'burst' | 'rise' | 'orbit';

/** A show over the winner's podium: one drawn shape in a few colours, and the way it moves. */
export interface VictoryShow {
  shape: VictoryShape;
  motion: VictoryMotion;
  colours: readonly string[];
}

/** Three shows per game, bought in its store (slot `victory`). Okey has its own result screen and none of these. */
export const VICTORIES: Readonly<Record<string, Readonly<Record<string, VictoryShow>>>> = {
  chess: {
    crowns: { shape: 'crown', motion: 'rain', colours: ['#FFD23F', '#FFF0B0', '#E8A41E'] },
    knights: { shape: 'knight', motion: 'burst', colours: ['#F4F0E6', '#8AB4FF', '#FFD23F'] },
    checkmate: { shape: 'chessking', motion: 'orbit', colours: ['#FFD23F', '#B07CFF', '#FFFFFF'] },
  },
  backgammon: {
    dice: { shape: 'die', motion: 'burst', colours: ['#FFF8EA', '#E0384A', '#FFD23F'] },
    tulips: { shape: 'tulip', motion: 'rise', colours: ['#FF5A4A', '#FFB03A', '#FF9BB5'] },
    sultan: { shape: 'crown', motion: 'orbit', colours: ['#FFD23F', '#E0384A', '#FFF0B0'] },
  },
  ludo: {
    confetti: { shape: 'candy', motion: 'rain', colours: ['#FF5A7A', '#FFD23F', '#4CC8FF', '#5CE08A'] },
    rockets: { shape: 'rocket', motion: 'rise', colours: ['#FF5A3C', '#FFFFFF', '#FFD23F'] },
    carnival: { shape: 'balloon', motion: 'orbit', colours: ['#FF5AA0', '#5CC8FF', '#FFD23F', '#8CE06A'] },
  },
  hockey: {
    snow: { shape: 'snow', motion: 'rain', colours: ['#FFFFFF', '#9BE8FF', '#D6F4FF'] },
    sparks: { shape: 'bolt', motion: 'burst', colours: ['#35F0FF', '#FF4AD0', '#FFE94A'] },
    supernova: { shape: 'star', motion: 'orbit', colours: ['#FFD23F', '#FF5AD0', '#5CE8FF'] },
  },
  headball: {
    balls: { shape: 'football', motion: 'rain', colours: ['#FFFFFF', '#D8E4F0', '#FFD23F'] },
    flares: { shape: 'flame', motion: 'rise', colours: ['#FF4A2E', '#FFB03A', '#FFE94A'] },
    worldcup: { shape: 'trophy', motion: 'burst', colours: ['#FFD23F', '#FFF0B0', '#FFFFFF'] },
  },
  hoops: {
    hoops: { shape: 'basketball', motion: 'rain', colours: ['#FF8A3C', '#FFB46A', '#E0561E'] },
    fire: { shape: 'flame', motion: 'rise', colours: ['#FF4A1E', '#FFB03A', '#FFE94A'] },
    allstar: { shape: 'star', motion: 'orbit', colours: ['#FFD23F', '#5CC8FF', '#FFFFFF'] },
  },
  bowling: {
    pins: { shape: 'pin', motion: 'rain', colours: ['#FFFFFF', '#F4F0FF', '#D8E8FF'] },
    lightning: { shape: 'bolt', motion: 'burst', colours: ['#2BE0F5', '#FF4AD0', '#FFE94A'] },
    champion: { shape: 'trophy', motion: 'orbit', colours: ['#FFD23F', '#FFF0B0', '#FF7AE0'] },
  },
  colorstorm: {
    cards: { shape: 'playcard', motion: 'rain', colours: ['#FF5A4A', '#3FA9FF', '#3FDC84', '#FFCB2E'] },
    drops: { shape: 'drop', motion: 'rise', colours: ['#3FA9FF', '#FF5A4A', '#FFCB2E', '#3FDC84'] },
    thunder: { shape: 'bolt', motion: 'orbit', colours: ['#FFCB2E', '#FFFFFF', '#8FA4FF'] },
  },
  forbidden: {
    megaphones: { shape: 'megaphone', motion: 'burst', colours: ['#D3202A', '#FFFFFF', '#FFD43A'] },
    stamps: { shape: 'cross', motion: 'rain', colours: ['#D3202A', '#E0483A', '#1B57C4'] },
    headline: { shape: 'star', motion: 'orbit', colours: ['#FFD43A', '#FFFFFF', '#D3202A'] },
  },
  copsrobbers: {
    coins: { shape: 'coin', motion: 'rain', colours: ['#FFC533', '#FFE39A', '#E89A1C'] },
    sheriff: { shape: 'badge', motion: 'burst', colours: ['#F2B632', '#FFFFFF', '#3D86FF'] },
    loot: { shape: 'sack', motion: 'orbit', colours: ['#C6A06A', '#FFC533', '#FF9A2E'] },
  },
  balloons: {
    balloons: { shape: 'balloon', motion: 'rise', colours: ['#FFC21A', '#7A3EF0', '#FF5A6A', '#46B9FF'] },
    pops: { shape: 'star', motion: 'burst', colours: ['#FFC21A', '#FFFFFF', '#7A3EF0'] },
    airship: { shape: 'crown', motion: 'orbit', colours: ['#FFD02E', '#FFF3B8', '#46B9FF'] },
  },
  giantball: {
    footballs: { shape: 'football', motion: 'rain', colours: ['#FFFFFF', '#59E6FF', '#FF9A80'] },
    fireballs: { shape: 'flame', motion: 'burst', colours: ['#FF7A1A', '#FFD23F', '#FF3D2E'] },
    champions: { shape: 'trophy', motion: 'orbit', colours: ['#FFD23F', '#FFF3B0', '#2F9BFF'] },
  },
  starship: {
    snow: { shape: 'snow', motion: 'rain', colours: ['#7CD8FF', '#FFFFFF', '#B8ECFF'] },
    launch: { shape: 'rocket', motion: 'rise', colours: ['#FFFFFF', '#FF7A2A', '#6FE3FF'] },
    galaxy: { shape: 'planet', motion: 'orbit', colours: ['#B07CFF', '#6FE3FF', '#FFD23F'] },
  },
  dodgeball: {
    balls: { shape: 'dodgeball', motion: 'rain', colours: ['#FF6A1A', '#2F7BFF', '#FF3350', '#FFD21F'] },
    comets: { shape: 'flame', motion: 'rise', colours: ['#FFD21F', '#FF6A1A', '#FFFFFF'] },
    champion: { shape: 'trophy', motion: 'orbit', colours: ['#FFD23F', '#FFF0B0', '#8FC0FF'] },
  },
  hideseek: {
    questions: { shape: 'question', motion: 'rain', colours: ['#2FE0A2', '#FFC93C', '#FF6FA8'] },
    balloons: { shape: 'balloon', motion: 'rise', colours: ['#FF6FA8', '#5AC8FF', '#FFC93C', '#2FE0A2'] },
    searchlights: { shape: 'eye', motion: 'orbit', colours: ['#FFC93C', '#5AC8FF', '#FFFFFF'] },
  },
  dragon: {
    embers: { shape: 'flame', motion: 'rise', colours: ['#FF7A2E', '#FFD23F', '#FF4D3A'] },
    eggs: { shape: 'egg', motion: 'rain', colours: ['#FFC23D', '#FFE7A3', '#F08A24'] },
    crowns: { shape: 'crown', motion: 'orbit', colours: ['#FFD23F', '#FFFFFF', '#FF7A2E'] },
  },
  estate: {
    keys: { shape: 'key', motion: 'burst', colours: ['#FFC23D', '#FFE7A3', '#F08A24'] },
    skyline: { shape: 'tower', motion: 'rise', colours: ['#FFFFFF', '#E2343B', '#2BC4D8'] },
    money: { shape: 'bill', motion: 'rain', colours: ['#3FBF7F', '#FFC23D', '#8FE3B4'] },
  },
  checkers: {
    tulips: { shape: 'tulip', motion: 'rain', colours: ['#E2343B', '#FFB7C5', '#F2C661'] },
    lanterns: { shape: 'lantern', motion: 'rise', colours: ['#FFB03A', '#FFE7A3', '#E2582F'] },
    crowns: { shape: 'crown', motion: 'burst', colours: ['#FFD23F', '#FFF0B0', '#FFFFFF'] },
  },
  fourup: {
    bubbles: { shape: 'bubble', motion: 'rise', colours: ['#8FD0FF', '#FFFFFF', '#2F74FF'] },
    gulls: { shape: 'gull', motion: 'orbit', colours: ['#FFFFFF', '#D6E6FF', '#FFCB2E'] },
    discs: { shape: 'chip', motion: 'rain', colours: ['#E8182E', '#FFC51C', '#FFFFFF'] },
  },
  mangala: {
    petals: { shape: 'petal', motion: 'rain', colours: ['#FFB7C5', '#FFFFFF', '#F2B84B'] },
    drops: { shape: 'drop', motion: 'rise', colours: ['#18A7C8', '#9FE0E6', '#FFFFFF'] },
    treasure: { shape: 'coin', motion: 'burst', colours: ['#FFD23F', '#FFF0B0', '#E8A41E'] },
  },
  domino: {
    tiles: { shape: 'domino', motion: 'rain', colours: ['#FFF6E4', '#FFE7B8', '#D9485E'] },
    embers: { shape: 'flame', motion: 'rise', colours: ['#FF8A3C', '#FFE94A', '#E2343B'] },
    chain: { shape: 'domino', motion: 'orbit', colours: ['#FFD23F', '#FFF0B0', '#FFFFFF'] },
  },
  king: {
    crowns: { shape: 'crown', motion: 'rain', colours: ['#FFD35C', '#FFF0B0', '#E01F3D'] },
    hearts: { shape: 'suits', motion: 'burst', colours: ['#FF3D5E', '#FFD0D8', '#FFD35C'] },
    throne: { shape: 'crown', motion: 'orbit', colours: ['#FFD23F', '#FFFFFF', '#FF5C8A'] },
  },
  rummy51: {
    cards: { shape: 'playcard', motion: 'rain', colours: ['#FFFDF6', '#F4B942', '#2E6BC4'] },
    gulls: { shape: 'gull', motion: 'rise', colours: ['#FFFFFF', '#BFE0FF', '#F4B942'] },
    anchor: { shape: 'anchor', motion: 'orbit', colours: ['#FFD23F', '#FFF0B0', '#8FD0FF'] },
  },
  bluff: {
    masks: { shape: 'mask', motion: 'rain', colours: ['#FF4F6A', '#FFC94A', '#39E6A2'] },
    flames: { shape: 'flame', motion: 'rise', colours: ['#FF7A1E', '#FFD23F', '#FF4F6A'] },
    eyes: { shape: 'eye', motion: 'orbit', colours: ['#FFD23F', '#39E6A2', '#FFFFFF'] },
  },
  pool: {
    balls: { shape: 'poolball', motion: 'burst', colours: ['#FFD23F', '#E0384A', '#3A6BFF', '#2FA86A'] },
    smoke: { shape: 'bubble', motion: 'rise', colours: ['#35F0FF', '#FF4AD0', '#B07CFF'] },
    jackpot: { shape: 'coin', motion: 'rain', colours: ['#FFD23F', '#FFF0B0', '#E8A41E'] },
  },
  golf: {
    balls: { shape: 'golfball', motion: 'rain', colours: ['#FFFFFF', '#D8F0DC', '#B9FF3C'] },
    flags: { shape: 'flag', motion: 'rise', colours: ['#E0384A', '#FFD23F', '#FFFFFF'] },
    fireworks: { shape: 'star', motion: 'burst', colours: ['#FF5A7A', '#5CE8FF', '#FFD23F', '#B9FF3C'] },
  },
  korebe: {
    lokum: { shape: 'candy', motion: 'rain', colours: ['#FFB3C8', '#FFE2B0', '#C8F0D0'] },
    lanterns: { shape: 'lantern', motion: 'rise', colours: ['#FFB03A', '#FF7A3C', '#FFE2A0'] },
    festival: { shape: 'tulip', motion: 'orbit', colours: ['#FF5A7A', '#FFD23F', '#5CD8D0'] },
  },
  battleship: {
    bubbles: { shape: 'bubble', motion: 'rise', colours: ['#9BE8FF', '#FFFFFF', '#5CC8FF'] },
    anchors: { shape: 'anchor', motion: 'rain', colours: ['#FFD23F', '#D8E4F0', '#5CC8FF'] },
    treasure: { shape: 'coin', motion: 'burst', colours: ['#FFD23F', '#FFF0B0', '#5CE0B0'] },
  },
  categories: {
    pencils: { shape: 'pencil', motion: 'rain', colours: ['#FFB03A', '#5CC8FF', '#FF5A7A', '#5CE08A'] },
    planes: { shape: 'plane', motion: 'rise', colours: ['#FFFFFF', '#9BD0FF', '#FFE08A'] },
    stars: { shape: 'star', motion: 'orbit', colours: ['#FFD23F', '#FFF0B0', '#FF8A5C'] },
  },
  sketch: {
    paint: { shape: 'drop', motion: 'rain', colours: ['#FF5A7A', '#FFD23F', '#4CC8FF', '#5CE08A'] },
    brushes: { shape: 'brush', motion: 'burst', colours: ['#FF8A3C', '#5CC8FF', '#B07CFF'] },
    gallery: { shape: 'star', motion: 'orbit', colours: ['#FFD23F', '#FF5AA0', '#5CE8FF'] },
  },
  vampire: {
    bats: { shape: 'bat', motion: 'rise', colours: ['#B07CFF', '#FF5A7A', '#D8CCFF'] },
    petals: { shape: 'petal', motion: 'rain', colours: ['#E0184A', '#FF6A8A', '#8C0F30'] },
    bloodmoon: { shape: 'moon', motion: 'orbit', colours: ['#FF5A4A', '#FFB03A', '#FFE2C0'] },
  },
  pisti: {
    suits: { shape: 'suits', motion: 'rain', colours: ['#E0384A', '#FFFFFF', '#FFD23F'] },
    seagulls: { shape: 'gull', motion: 'rise', colours: ['#FFFFFF', '#D6F0FF', '#FFE2B0'] },
    pisti: { shape: 'bolt', motion: 'burst', colours: ['#FFD23F', '#FF5A3C', '#FFFFFF'] },
  },
  batak: {
    suits: { shape: 'suits', motion: 'rain', colours: ['#FFFFFF', '#E0384A', '#8CE0B0'] },
    chips: { shape: 'chip', motion: 'burst', colours: ['#E0384A', '#3A6BFF', '#2FA86A', '#FFD23F'] },
    aces: { shape: 'spade', motion: 'orbit', colours: ['#FFD23F', '#FFFFFF', '#B07CFF'] },
  },
  trivia: {
    bulbs: { shape: 'bulb', motion: 'rain', colours: ['#FFE94A', '#FFFFFF', '#FFB03A'] },
    questions: { shape: 'question', motion: 'burst', colours: ['#FF5AA0', '#5CC8FF', '#FFD23F'] },
    spotlight: { shape: 'star', motion: 'orbit', colours: ['#FFD23F', '#FFFFFF', '#FF5A5A'] },
  },
  memory: {
    tulips: { shape: 'tulip', motion: 'rise', colours: ['#D9432F', '#E3A72F', '#1C9CA0'] },
    tiles: { shape: 'rosette', motion: 'burst', colours: ['#1D4E9E', '#1C9CA0', '#FFFFFF'] },
    eye: { shape: 'eye', motion: 'orbit', colours: ['#1D6EDE', '#FFFFFF', '#5CD8FF'] },
  },
  word_chain: {
    letters: { shape: 'letter', motion: 'rain', colours: ['#F6F4EA', '#F7D774', '#FFB3C1', '#A9D6F5'] },
    books: { shape: 'book', motion: 'rise', colours: ['#FF8A5C', '#5CC8FF', '#FFD23F'] },
    graduation: { shape: 'cap', motion: 'orbit', colours: ['#FFD23F', '#FFFFFF', '#B9E8A8'] },
  },
  subway: {
    bolts: { shape: 'bolt', motion: 'rain', colours: ['#FFE94A', '#5CE8FF', '#FFFFFF'] },
    trails: { shape: 'star', motion: 'rise', colours: ['#5CE8FF', '#FF5AD0', '#FFFFFF'] },
    express: { shape: 'coin', motion: 'burst', colours: ['#FFD23F', '#FFF0B0', '#FF8A3C'] },
  },
  racing: {
    flags: { shape: 'flag', motion: 'rain', colours: ['#FFFFFF', '#20242F', '#E0384A'] },
    nitro: { shape: 'flame', motion: 'burst', colours: ['#5CC8FF', '#3A6BFF', '#FFFFFF'] },
    podium: { shape: 'bubble', motion: 'rise', colours: ['#FFE9A8', '#FFD23F', '#FFFFFF'] },
  },
};

export function victoryShow(gameId: string, value: string | undefined): VictoryShow | null {
  return (value && VICTORIES[gameId]?.[value]) || null;
}
