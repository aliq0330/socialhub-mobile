/** Boards, pawns and dice of ludo. Pure data: the 3D scene, the store's pictures and the tests read the same tables (docs/GAME-STORE.md). */

export const BOARDS: Readonly<Record<string, { plate: string; field: string; ring: string; cup: string }>> = {
  cream: { plate: '#F3E3C3', field: '#FFFBF0', ring: '#7A5A3C', cup: '#FFF6E2' },
  night: { plate: '#25304A', field: '#EDF1FA', ring: '#8E9CBD', cup: '#33415F' },
  candy: { plate: '#FBD3DE', field: '#FFFFFF', ring: '#C9708C', cup: '#FFF0F5' },
  // From the store (docs/GAME-STORE.md).
  mint: { plate: '#CDEFE0', field: '#FFFFFF', ring: '#3C9C7C', cup: '#EFFBF5' },
  desert: { plate: '#EBC58E', field: '#FFF6E2', ring: '#A45B2A', cup: '#F9E2B8' },
  galaxy: { plate: '#2A1650', field: '#E9E2FF', ring: '#8F6BE8', cup: '#46307A' },
  neon: { plate: '#101628', field: '#DFFBFF', ring: '#21D7E8', cup: '#1E2A48' },
  royal: { plate: '#6A1230', field: '#FFF2CC', ring: '#D9A93C', cup: '#8C2446' },
};
export const PROFILES: Readonly<Record<string, readonly [number, number][]>> = {
  classic: [[0, 0], [0.34, 0], [0.36, 0.05], [0.33, 0.12], [0.24, 0.2], [0.155, 0.34], [0.12, 0.52], [0.13, 0.58], [0.2, 0.62], [0.2, 0.655], [0.12, 0.69], [0.17, 0.75], [0.215, 0.84], [0.21, 0.94], [0.16, 1.02], [0.08, 1.06], [0, 1.07]],
  round: [[0, 0], [0.33, 0], [0.37, 0.08], [0.38, 0.22], [0.34, 0.38], [0.25, 0.49], [0.2, 0.53], [0.26, 0.6], [0.28, 0.72], [0.24, 0.85], [0.13, 0.94], [0, 0.96]],
  tower: [[0, 0], [0.35, 0], [0.35, 0.1], [0.27, 0.17], [0.215, 0.3], [0.2, 0.66], [0.27, 0.72], [0.29, 0.78], [0.29, 0.96], [0.2, 0.96], [0.2, 0.86], [0, 0.86]],
  // From the store (docs/GAME-STORE.md).
  bell: [[0, 0], [0.37, 0], [0.38, 0.06], [0.34, 0.12], [0.3, 0.3], [0.27, 0.5], [0.2, 0.66], [0.1, 0.73], [0.09, 0.78], [0.14, 0.84], [0.15, 0.91], [0.1, 0.98], [0, 1.0]],
  rocket: [[0, 0], [0.2, 0], [0.24, 0.06], [0.33, 0.1], [0.3, 0.2], [0.23, 0.3], [0.25, 0.5], [0.25, 0.68], [0.2, 0.86], [0.12, 1.02], [0.04, 1.14], [0, 1.18]],
  queen: [[0, 0], [0.35, 0], [0.37, 0.06], [0.3, 0.14], [0.2, 0.24], [0.13, 0.46], [0.12, 0.66], [0.2, 0.72], [0.14, 0.78], [0.2, 0.92], [0.29, 1.06], [0.2, 1.04], [0.12, 1.06], [0.1, 1.12], [0.06, 1.18], [0, 1.2]],
};

/** Seat colours: red, blue, yellow, green. */
export const PAWN_INKS = ['#DE3A30', '#2C7FDB', '#F0AC1E', '#2FA356'] as const; // i18n-ignore: colours
