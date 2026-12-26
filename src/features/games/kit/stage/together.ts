/** So long the loading screen stays for the others once the player's own figure is there; whoever is not ready by then comes in later. */
export const MOST_WAIT_MS = 9000;
/** In a match on this phone nobody waits for it: rather a little longer at the beginning than a figure that is built while one plays. */
export const ALONE_WAIT_MS = 30_000;

/**
 * Waits behind the loading screen until everybody can be drawn. A figure that is built while the opening camera flies (its files read, its pictures
 * sent to the graphics chip) stops the picture for a moment each time. `first` must be there; for `all` it waits no longer than `most`.
 */
export async function together(first: Promise<unknown>, all: Promise<unknown>, most: number = MOST_WAIT_MS): Promise<void> {
  await first;
  let id: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([all.catch(() => undefined), new Promise<void>((r) => { id = setTimeout(r, most); })]);
  clearTimeout(id);
}
