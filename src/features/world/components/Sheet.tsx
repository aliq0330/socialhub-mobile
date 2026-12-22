import type { ReactNode } from 'react';

import { Sheet as SharedSheet } from '@/shared/components';

interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  minHeight?: number;
}

/** Bottom sheet of the 3D room (players, chat, emotes, profile card, settings). The room behind stays undimmed. */
export function Sheet({ visible, title, onClose, children, minHeight }: SheetProps) {
  return (
    <SharedSheet visible={visible} title={title} onClose={onClose} dim={false} minHeight={minHeight}>
      {children}
    </SharedSheet>
  );
}
