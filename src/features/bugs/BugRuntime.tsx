import { useEffect } from 'react';

import { setWindowOverlay } from '@/shared/components/windowOverlay';

import { BugButton } from './components/BugButton';
import { usePageTrail } from './page';

/** Once in the app's root: follows the pages and puts the button over them and into every sheet. */
export function BugRuntime() {
  usePageTrail();
  useEffect(() => {
    setWindowOverlay(BugButton);
    return () => setWindowOverlay(null);
  }, []);
  return <BugButton />;
}
