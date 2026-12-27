/**
 * YouTube in a private cinema (docs/PLACES.md §6): addresses, names and where the player lies. Pure.
 * The video is always shown by YouTube's own player (public/watch/index.html), at least 200 points high and with nothing of ours in front of it.
 */

/** The number of videos that may wait in the list of a room (the database has the same). */
export const LIST_MAX = 20;
export const YOUTUBE_HOME = 'https://m.youtube.com/';
/** The page with YouTube's player, on our own site: a player needs a real address it is embedded in. */
export const PLAYER_PAGE = 'https://aliq0330.github.io/socialhub-mobile/watch/index.html';
export const YOUTUBE_TERMS = 'https://www.youtube.com/t/terms';
export const GOOGLE_PRIVACY = 'https://policies.google.com/privacy';

const ID = /^[A-Za-z0-9_-]{11}$/;
const hostOf = (url: string): { host: string; path: string; query: string } | null => {
  const m = /^https?:\/\/([^/?#:]+)(?::\d+)?([^?#]*)(?:\?([^#]*))?/i.exec(url.trim());
  return m ? { host: m[1]!.toLowerCase(), path: m[2] ?? '', query: m[3] ?? '' } : null;
};
const isYoutube = (host: string): boolean => host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be' || host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com');

/** The video an address leads to, or null. */
export function videoOfUrl(url: string): string | null {
  const u = hostOf(url);
  if (!u || !isYoutube(u.host)) return null;
  const parts = u.path.split('/').filter(Boolean);
  const id = u.host === 'youtu.be' ? parts[0] : parts[0] === 'watch' ? /(?:^|&)v=([^&]+)/.exec(u.query)?.[1] : ['shorts', 'live', 'embed', 'v'].includes(parts[0] ?? '') ? parts[1] : undefined;
  return id && ID.test(id) ? id : null;
}

/** The video in a pasted text: an address, also with words around it or without "https://". */
export function videoOfText(text: string): string | null {
  for (const m of text.matchAll(/(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)\/[^\s<>"']+/gi)) {
    const id = videoOfUrl(/^https?:/i.test(m[0]) ? m[0] : `https://${m[0]}`);
    if (id) return id;
  }
  return null;
}

/** What the browser in the room may open: YouTube, and Google's page that asks about cookies. No sign-in, no other site, no other app. */
export function mayOpen(url: string): boolean {
  if (url === 'about:blank') return true;
  const u = hostOf(url);
  if (!u || !/^https:/i.test(url)) return false;
  return isYoutube(u.host) || /^consent\.(?:youtube|google)\.[a-z.]+$/.test(u.host);
}
export const isSignIn = (url: string): boolean => hostOf(url)?.host === 'accounts.google.com';

export const thumbOf = (video: string): string => `https://i.ytimg.com/vi/${video}/mqdefault.jpg`;
export const watchUrl = (video: string): string => `https://www.youtube.com/watch?v=${video}`;
export const lookUpUrl = (video: string): string => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(video))}`;

export interface VideoCard {
  video: string;
  title: string;
  channel: string;
}
export function readCard(video: string, v: unknown): VideoCard | null {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const title = typeof r.title === 'string' ? r.title.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  return title ? { video, title, channel: typeof r.author_name === 'string' ? r.author_name.trim().slice(0, 100) : '' } : null;
}

/** "1:02:05" or "4:07". */
export function clockOf(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600);
  return h > 0 ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
/** YouTube asks for 200 x 200 at least. */
export const PLAYER_MIN = 200;
/** Height of the row of buttons under the player, and of the card with the title, the time and the buttons an upright phone has room for. */
export const DESK = 46;
export const CARD = 142;
/** Reactions and "look around" at the foot of an upright phone. */
const FOOT = 128;
/** How far the buttons at the player jump. */
export const JUMP = 10;

/** Is there room for the card, or only for the row? */
export const hasCard = (v: { width: number; height: number; insets: { bottom: number }; chat: unknown }, box: Box): boolean =>
  v.height > v.width && !v.chat && box.top + box.height + CARD + FOOT + v.insets.bottom <= v.height;

/**
 * Where the player lies: under the bars at the top, over the buttons, never behind either. Upright it is as wide as the phone, on its side it stands at the
 * right and leaves the left to the chat. `chat`: the open chat (its width at the left, or its height at the bottom).
 */
export function playerBox(v: { width: number; height: number; insets: { top: number; bottom: number; left: number; right: number }; topEdge: number; chat: { width: number | null; height: number } | null }): Box {
  const { width, height, insets, topEdge } = v;
  if (width > height) {
    const free = width - insets.right - 12 - (v.chat?.width ? v.chat.width + 10 : insets.left + 74);
    const top = topEdge + 6;
    const tall = Math.max(PLAYER_MIN, height - top - DESK - 6 - Math.max(insets.bottom, 8));
    const w = Math.round(Math.min(free, (tall * 16) / 9));
    return { left: Math.round(width - insets.right - 12 - w), top, width: w, height: Math.round(Math.max(PLAYER_MIN, (w * 9) / 16)) };
  }
  const w = Math.min(width, 720);
  const h = Math.max(PLAYER_MIN, Math.round((w * 9) / 16));
  const top = v.chat ? topEdge + 6 : Math.max(topEdge + 40, Math.round(height * 0.38 - h / 2));
  return { left: Math.round((width - w) / 2), top, width: w, height: h };
}
