import { useEffect, useRef } from 'react';

import { ENKAZ_LEAVE } from './address';
import type { EnkazFrameProps } from './EnkazFrame';

/** The page of ENKAZ inside the web build. */
export function EnkazFrame({ address, color, onReady, onLeave }: EnkazFrameProps) {
  const ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.source === ref.current?.contentWindow && e.data === ENKAZ_LEAVE) onLeave();
    };
    window.addEventListener('message', heard);
    return () => window.removeEventListener('message', heard);
  }, [onLeave]);
  return <iframe ref={ref} src={address} title="ENKAZ" allow="autoplay; fullscreen; gamepad" onLoad={onReady} style={{ flex: 1, width: '100%', height: '100%', border: 0, backgroundColor: color }} />;
}
