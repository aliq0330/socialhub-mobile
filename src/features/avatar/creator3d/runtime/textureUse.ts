/**
 * Frees the GPU memory of garment pictures nobody wears any more (pure, no three.js). `loadTexture` keeps one texture object per
 * bundled picture for good; without this, trying on every garment one after the other would leave all their pictures on the GPU.
 * A disposed three.js texture is uploaded again the next time it is drawn, so a picture may come back at any time.
 */
export interface Disposable {
  dispose(): void;
}

const uses = new Map<Disposable, number>();

/** Marks the pictures as in use; the returned function gives them back (once), and the last user's release frees them. */
export function holdTextures(textures: readonly Disposable[]): () => void {
  for (const t of textures) uses.set(t, (uses.get(t) ?? 0) + 1);
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    for (const t of textures) {
      const left = (uses.get(t) ?? 1) - 1;
      if (left > 0) uses.set(t, left);
      else {
        uses.delete(t);
        t.dispose();
      }
    }
  };
}
