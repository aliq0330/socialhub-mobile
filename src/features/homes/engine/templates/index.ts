import type { HomeDoc } from '../types.ts';
import { cityLoft, countryHouse, emptyPlot, futureHouse, grandMansion, minimalHouse } from './homes.ts';
import { modernVilla } from './villa.ts';

export interface Template {
  id: 'villa' | 'minimal' | 'country' | 'loft' | 'future' | 'mansion' | 'empty';
  make(): HomeDoc;
}
export const TEMPLATES: readonly Template[] = [
  { id: 'villa', make: modernVilla },
  { id: 'minimal', make: minimalHouse },
  { id: 'loft', make: cityLoft },
  { id: 'country', make: countryHouse },
  { id: 'future', make: futureHouse },
  { id: 'mansion', make: grandMansion },
  { id: 'empty', make: emptyPlot },
];
