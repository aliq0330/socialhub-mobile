import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';

/** The picture just drawn, as a file (web: a link to it that lives as long as the page). */
export async function pictureOf(gl: ExpoWebGLRenderingContext): Promise<string | null> {
  try {
    const { uri } = await GLView.takeSnapshotAsync(gl, { format: 'jpeg', compress: 0.85 });
    return typeof uri === 'string' ? uri : uri instanceof Blob ? URL.createObjectURL(uri) : null;
  } catch {
    return null;
  }
}
