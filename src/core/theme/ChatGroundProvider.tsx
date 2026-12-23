import { useContext, useMemo, type ReactNode } from 'react';

import { chatPalette, type ChatGroundName } from './chatGround';
import { ThemeContext } from './ThemeProvider';

/** Draws a chat (and its header) in the colours of the ground the person chose for it. */
export function ChatGroundProvider({ ground, children }: { ground: ChatGroundName; children: ReactNode }) {
  const base = useContext(ThemeContext);
  const theme = useMemo(() => ({ ...base, colors: chatPalette(base.colors, ground, base.isDark) }), [base, ground]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
