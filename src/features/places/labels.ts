import { formatNumber } from '@/core/i18n';

import { lapTime, type SpotMetric } from './engine/spots';

/** A record as it stands on a board: a lap time, points, or a number of wins. */
export const recordText = (metric: SpotMetric, value: number): string => (metric === 'time' ? lapTime(value) : formatNumber(value));
