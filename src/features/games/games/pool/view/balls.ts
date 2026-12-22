/** Colours of the balls 1 to 8; 9 to 15 are the same as stripes. The pictures on the balls come from `tools/games/build_pool.py`. */
export const BALL_INKS = ['#F6F0E0', '#F2B705', '#1B4FC4', '#D92B2B', '#5B2A9D', '#F07818', '#0E7A46', '#7E1D26', '#17181C'] as const; // i18n-ignore: colours
export const ballInk = (n: number): string => BALL_INKS[n > 8 ? n - 8 : n]!;
