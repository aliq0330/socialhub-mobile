import { svg2dRenderer } from './Svg2DRenderer';
import { threeRenderer } from './threeRenderer';
import type { AvatarRendererAdapter } from './types';

/** Preference order: the first AVAILABLE renderer wins. 3D is tried first and skipped while unavailable. */
const RENDERERS: readonly AvatarRendererAdapter[] = [threeRenderer, svg2dRenderer];

export function getActiveRenderer(): AvatarRendererAdapter {
  return RENDERERS.find((r) => r.probe().available && r.Component) ?? svg2dRenderer;
}

export interface RendererStatus {
  activeId: AvatarRendererAdapter['id'];
  activeLabel: string;
  threeAvailable: boolean;
  threeReason: string | null;
}

/** What to tell the user about the preview. The 3D line is honest: it says when 3D is not working. */
export function getRendererStatus(): RendererStatus {
  const active = getActiveRenderer();
  const three = threeRenderer.probe();
  return { activeId: active.id, activeLabel: active.label, threeAvailable: three.available, threeReason: three.reason ?? null };
}
