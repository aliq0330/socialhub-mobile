import type { ReactNode } from 'react';

import { Sheet as SharedSheet } from '@/shared/components';

interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  scroll?: boolean;
}

/** Bottom sheet of the 3D room (players, chat, emotes, profile card, settings). The room behind stays undimmed. */
export function Sheet({ visible, title, onClose, children, scroll }: SheetProps) {
  return (
    <SharedSheet visible={visible} title={title} onClose={onClose} dim={false} scroll={scroll}>
      {children}
    </SharedSheet>
  );
}
