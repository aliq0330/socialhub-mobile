/** The web build carries the page itself. */
export const playerPage = (language: string): string => `${process.env.EXPO_BASE_URL ?? ''}/watch/index.html?lang=${language}&controls=0`;
