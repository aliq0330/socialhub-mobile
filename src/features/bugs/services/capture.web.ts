/** A picture of the page. A browser cannot photograph itself: the library draws the page once more, and is fetched only for that. */
export async function takePicture(): Promise<string | null> {
  const { default: draw } = await import('html2canvas-pro');
  const canvas = await draw(document.body, {
    useCORS: true, logging: false, scale: Math.min(2, window.devicePixelRatio || 1),
    width: window.innerWidth, height: window.innerHeight, windowWidth: window.innerWidth, windowHeight: window.innerHeight,
  });
  return canvas.toDataURL('image/jpeg', 0.9);
}
