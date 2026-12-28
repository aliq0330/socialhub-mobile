import { useRef, useState } from 'react';
import { View } from 'react-native';

import { formatNumber, useT } from '@/core/i18n';
import { Button, ListRow, Notice, Sheet, Text, Toggle } from '@/shared/components';

import { costOf, placePrice, worthOf, type AreaState } from '../engine/land';
import type { Area, Plot } from '../engine/layout';
import type { Land } from '../hooks/useLand';
import { areaName } from '../names';

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, minHeight: 24 }}>
      <Text variant={strong ? 'bodyStrong' : 'body'} tone={strong ? undefined : 'secondary'} style={{ flexShrink: 1 }}>
        {label}
      </Text>
      <Text variant="bodyStrong">{value}</Text>
    </View>
  );
}

/** Free ground: what it costs and taking it. My house already stands on it behind the sheet, to try. */
export function PlotSheet({ picked, land, onTaken, onClose }: { picked: { plot: Plot; area: Area; state: AreaState } | null; land: Land; onTaken: () => void; onClose: () => void }) {
  const t = useT();
  const last = useRef(picked);
  const [hide, setHide] = useState(false);
  if (picked) last.current = picked;
  const p = last.current;
  const now = land.land;
  if (!p || !now) return null;
  const { plot, area, state } = p;
  const place = placePrice(state, plot.no);
  const cost = costOf(now, state, plot.no);
  const moving = now.mine !== null;
  const phone = land.kind === 'phone';
  const lost = now.mine ? worthOf(now, now.mine) : 0;
  const short = Math.max(0, cost - now.coins);
  const front = state.frontFrom !== null && plot.no >= state.frontFrom;
  const money = (n: number) => (n > 0 ? t('map.plot.coins', { coins: formatNumber(n) }) : t('map.plot.free'));
  const label = cost > 0 ? t('map.plot.buy', { coins: formatNumber(cost) }) : moving ? t('map.plot.move') : t('map.plot.take');
  return (
    <Sheet scroll visible={picked !== null} title={t('map.plot.title', { area: areaName(t, area), no: plot.no })} onClose={onClose} dim={false}>
      <Text tone="secondary">{t(`map.plot.kind.${front ? 'front' : area.kind}`)}</Text>
      <View style={{ gap: 4 }}>
        <Line label={t('map.plot.place')} value={money(place)} />
        {now.fee > 0 ? <Line label={t('map.plot.fee')} value={money(now.fee)} /> : null}
        {now.fee > 0 ? <Line strong label={t('map.plot.total')} value={money(cost)} /> : null}
      </View>
      <Text variant="caption" tone="secondary">
        {moving ? t(now.mine?.flat ? 'map.plot.movingFlat' : 'map.plot.moving') : cost === 0 ? t('map.plot.first') : phone ? t('map.plot.account') : t('map.plot.balance', { coins: formatNumber(now.coins) })}
        {moving && cost > 0 ? ` ${t('map.plot.balance', { coins: formatNumber(now.coins) })}` : ''}
      </Text>
      {lost > 0 && !phone ? <Notice tone="info" message={t('map.plot.lost', { coins: formatNumber(lost) })} /> : null}
      {!moving && !phone ? <ListRow icon="eye-off" title={t('map.mine.hide')} subtitle={t('map.mine.hideNote')} chevron={false} trailing={<Toggle value={hide} onValueChange={setHide} accessibilityLabel={t('map.mine.hide')} />} /> : null}
      {short > 0 && !phone ? <Notice tone="info" message={t('map.plot.missing', { coins: formatNumber(short) })} /> : null}
      {land.take.error ? <Notice tone="error" message={land.take.error.message} /> : null}
      <Button icon="home" label={label} loading={land.take.isPending} disabled={short > 0} onPress={() => land.take.mutate({ area: plot.area, no: plot.no, expected: cost, hide: moving || phone ? null : hide }, { onSuccess: onTaken })} />
    </Sheet>
  );
}
