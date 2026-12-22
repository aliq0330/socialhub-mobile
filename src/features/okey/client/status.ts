/** The HTTP status address of an Okey server, from its WebSocket address (`wss://host/ws` → `https://host/status`). */
export function statusUrl(socketUrl: string): string {
  return `${socketUrl.trim().replace(/^ws/, 'http').replace(/\/ws\/?$/, '').replace(/\/+$/, '')}/status`;
}

/** Tables waiting for players, from the server's status answer; null when the answer is not an Okey status. */
export function waitingTables(body: unknown): number | null {
  const o = body && typeof body === 'object' ? (body as { name?: unknown; lobby?: unknown }) : null;
  return o?.name === 'okey' && typeof o.lobby === 'number' && o.lobby >= 0 ? Math.floor(o.lobby) : null;
}
