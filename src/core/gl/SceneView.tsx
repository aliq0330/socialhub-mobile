import { GLView, type ExpoWebGLRenderingContext, type GLViewProps } from 'expo-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Platform } from 'react-native';

import { askPictures, picturesTaken } from './asked';

type Gl = ExpoWebGLRenderingContext;
/** One mounted 3D view: puts its own picture over itself (`hold`), and takes it away again (`release`). */
interface Scene { hold(): Promise<void>; release(): void }

const scenes = new Set<Scene>();
/** A view that is at rest (a page behind this one) does not draw in this time: then its picture is read as it stands. */
const NEXT_PICTURE_MS = 700;
/** For reading the picture and for showing it. */
const SHOWN_MS = 1500;

const within = <T,>(ms: number, work: Promise<T>): Promise<T | null> =>
  new Promise((done) => {
    const id = setTimeout(() => done(null), ms);
    const end = (v: T | null) => { clearTimeout(id); done(v); };
    work.then(end, () => end(null));
  });

/**
 * Reads the picture at the one moment when it is certainly whole: right after it was drawn and before it is handed to the screen (`endFrameEXP`);
 * afterwards iOS may throw it away. On a phone it is copied into a frame of its own first, because a smoothed view cannot be read directly.
 */
async function read(gl: Gl): Promise<string | null> {
  if (Platform.OS === 'web') return (gl.canvas as unknown as HTMLCanvasElement | undefined)?.toDataURL('image/png') ?? null;
  const w = gl.drawingBufferWidth;
  const h = gl.drawingBufferHeight;
  const frame = gl.createFramebuffer();
  const colour = gl.createRenderbuffer();
  const cut = gl.isEnabled(gl.SCISSOR_TEST);
  try {
    gl.bindRenderbuffer(gl.RENDERBUFFER, colour);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, w, h);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, frame);
    gl.framebufferRenderbuffer(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    if (cut) gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    // three.js believes that the screen is bound: it must be so again before the next picture
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    const shot = await GLView.takeSnapshotAsync(gl, { framebuffer: frame, rect: { x: 0, y: 0, width: w, height: h }, format: 'jpeg', compress: 0.9 });
    return shot.localUri || (shot.uri as string) || null;
  } finally {
    if (cut) gl.enable(gl.SCISSOR_TEST);
    gl.deleteFramebuffer(frame);
    gl.deleteRenderbuffer(colour);
  }
}

/** The picture of this view: of its next drawing, or as it stands when it does not draw. */
function picture(gl: Gl): Promise<string | null> {
  return new Promise((done) => {
    const own = gl.endFrameEXP;
    let taken = false;
    const take = () => {
      if (taken) return;
      taken = true;
      clearTimeout(id);
      gl.endFrameEXP = own;
      read(gl).then(done, () => done(null));
    };
    const id = setTimeout(take, NEXT_PICTURE_MS);
    gl.endFrameEXP = () => {
      take();
      own.call(gl);
    };
  });
}

/**
 * Every 3D view of the app: a `GLView` that can show a still of itself. A screenshot of a phone's screen leaves a 3D view black, so `holdScenes`
 * lays the still exactly over the view, under the buttons that stand on it, for the moment the screenshot takes.
 */
export function SceneView({ onContextCreate, ...props }: GLViewProps & { onContextCreate(gl: Gl): void }) {
  const gl = useRef<Gl | null>(null);
  const shown = useRef<(() => void) | null>(null);
  const [still, setStill] = useState<string | null>(null);
  useEffect(() => {
    const scene: Scene = {
      async hold() {
        if (!gl.current) return;
        const uri = await within(SHOWN_MS, picture(gl.current));
        if (!uri) return;
        await within(SHOWN_MS, new Promise<void>((done) => {
          shown.current = done;
          setStill(uri);
        }));
      },
      release: () => setStill(null),
    };
    scenes.add(scene);
    return () => void scenes.delete(scene);
  }, []);
  const created = useCallback((context: Gl) => {
    gl.current = context;
    onContextCreate(context);
  }, [onContextCreate]);
  return (
    <>
      <GLView {...props} onContextCreate={created} />
      {still ? <Image source={{ uri: still }} style={[props.style as object, { zIndex: undefined }]} resizeMode="stretch" fadeDuration={0} onLoad={() => shown.current?.()} onError={() => shown.current?.()} /> : null}
    </>
  );
}

/** Lays a still over every 3D view that is open; the answer takes them away again. Never throws and never waits long. */
export async function holdScenes(): Promise<() => void> {
  const held = [...scenes];
  const pictures = held.map((s) => s.hold().catch(() => undefined));
  askPictures(NEXT_PICTURE_MS);
  await Promise.all(pictures);
  picturesTaken();
  return () => held.forEach((s) => s.release());
}
