import { createContext, useContext } from 'react';

/** True while the home header floats over the hero picture: its buttons are then glass, not flat. */
export const HeaderOverPictureContext = createContext(false);

/** Whether the opening of the Home tab is on the screen (false once it was scrolled away): a 3D view in it rests meanwhile. Read every frame, so it is a ref. */
export const HomeInViewContext = createContext<{ current: boolean }>({ current: true });
export const useHomeInView = () => useContext(HomeInViewContext);
