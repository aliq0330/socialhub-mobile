import { memo, useEffect, useRef } from 'react';

import { useT } from '@/core/i18n';

import { readMessage, type PlayerProps } from './player';

/** YouTube's own player in the web build. */
export const YoutubePlayer = memo(function YoutubePlayer({ address, handle, onMessage }: PlayerProps) {
  const t = useT();
  const ref = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow) return;
      const m = readMessage(e.data);
      if (m) onMessage(m);
    };
    window.addEventListener('message', heard);
    handle.current = { send: (c) => ref.current?.contentWindow?.postMessage(JSON.stringify(c), new URL(address, window.location.href).origin) };
    return () => {
      window.removeEventListener('message', heard);
      handle.current = null;
    };
  }, [address, handle, onMessage]);
  return <iframe ref={ref} src={address} title={t('places.youtube.name')} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />;
});
