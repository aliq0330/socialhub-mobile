import { useState } from 'react';
import { View } from 'react-native';

import { formatNumber, useT, type TKey } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Card, Icon, ListRow, Notice, Text, Toggle } from '@/shared/components';

import { MOST_FLOORS } from '../engine/buildings';
import type { BuildingDetail } from '../engine/buildingDetail';
import { worthOf, type LandMap } from '../engine/land';
import type { BuildingActions } from '../hooks/useBuilding';
import { floorName } from '../names';

const RULES: readonly TKey[] = ['map.building.rules.own', 'map.building.rules.free', 'map.building.rules.vote', 'map.building.rules.first'];

function Yes({ on, label }: { on: boolean; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
      <Icon name={on ? 'check-circle' : 'clock'} size={20} color={on ? colors.success : colors.textSecondary} />
      <Text variant="captionStrong" tone={on ? undefined : 'secondary'} style={{ flexShrink: 1 }} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

/** A floor for me: which one, what it costs, who has said yes so far. Nothing happens and nothing is paid before both have. */
export function AgreementCard({ b, land, myPlace, actions, onMoved, onElsewhere, onClub }: {
  b: BuildingDetail;
  land: LandMap | undefined;
  /** Where I live now, in words. */
  myPlace: string;
  actions: BuildingActions;
  onMoved: () => void;
  /** Look for free ground near here. */
  onElsewhere: () => void;
  onClub: (id: string) => void;
}) {
  const t = useT();
  const { ask, decline, moveIn } = actions;
  const mine = land?.mine ?? null;
  const [wish, setHide] = useState<boolean | null>(null);
  const hide = wish ?? mine?.hidden ?? false;
  const wrong = ask.error ?? decline.error ?? moveIn.error;
  if (b.liveHere) return null;
  // every agreement can be taken back, also one that leads nowhere any more: the building filled up, I left its community, somebody in it blocked me
  const drop = b.deal ? <Button compact variant="ghost" label={t(b.deal.ok ? 'map.building.noThanks' : 'map.building.takeBack')} loading={decline.isPending} onPress={() => decline.mutate()} /> : null;
  const failed = drop && wrong ? <Notice tone="error" message={wrong.message} /> : null;
  if (b.membersOnly) {
    return (
      <Card>
        <View style={{ gap: 12 }}>
          <Text tone="secondary">{t('map.building.membersOnly')}</Text>
          {b.community ? <Button compact variant="secondary" icon="people" label={t('map.building.toClub')} onPress={() => onClub(b.community!.id)} /> : null}
          {drop}
          {failed}
        </View>
      </Card>
    );
  }
  if (b.full) {
    return (
      <Card>
        <View style={{ gap: 12 }}>
          <Text tone="secondary">{t(b.community ? 'map.building.fullClub' : 'map.building.full', { most: MOST_FLOORS })}</Text>
          <Button compact variant="secondary" icon="pin" label={t('map.building.elsewhere')} onPress={onElsewhere} />
          {drop}
          {failed}
        </View>
      </Card>
    );
  }
  if (!b.open || !b.offer) {
    return (
      <View style={{ gap: 12 }}>
        <Text tone="secondary">{t('map.building.closed')}</Text>
        {drop}
        {failed}
      </View>
    );
  }
  const { offer, deal } = b;
  const floor = floorName(t, offer.floor);
  const cost = offer.cost > 0 ? t('map.plot.coins', { coins: formatNumber(offer.cost) }) : t('map.plot.free');
  const short = Math.max(0, offer.cost - (land?.coins ?? 0));
  const lost = land && mine ? worthOf(land, mine) : 0;
  return (
    <Card>
      <View style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="caption" tone="secondary">
              {t(deal?.ok ? 'map.building.agreement' : offer.fresh ? 'map.building.newFloor' : 'map.building.emptyFloor')}
            </Text>
            <Text variant="heading" numberOfLines={1}>
              {floor}
            </Text>
          </View>
          <Text variant="bodyStrong">{cost}</Text>
        </View>
        {deal ? (
          <>
            <View style={{ flexDirection: 'row', gap: 12 }} accessibilityLiveRegion="polite">
              <Yes on={deal.ok} label={t(deal.ok ? 'map.building.managerYes' : 'map.building.managerWaits')} />
              <Yes on={deal.kind === 'ask'} label={t(deal.kind === 'ask' ? 'map.building.youYes' : 'map.building.youWait')} />
            </View>
            {deal.ok ? null : (
              <Text variant="caption" tone="secondary">
                {t('map.building.waiting')}
              </Text>
            )}
          </>
        ) : (
          <Text variant="caption" tone="secondary">
            {t('map.building.askNote')}
          </Text>
        )}
        {deal?.ok && mine ? (
          <Notice tone="info" message={[t(mine.flat ? 'map.building.leavesFlat' : 'map.building.leavesPlot', { place: myPlace }), lost > 0 ? t('map.plot.lost', { coins: formatNumber(lost) }) : null].filter(Boolean).join(' ')} />
        ) : null}
        {deal?.ok ? <ListRow icon="eye-off" title={t('map.mine.hide')} subtitle={t('map.building.hideNote')} chevron={false} trailing={<Toggle value={hide} onValueChange={setHide} accessibilityLabel={t('map.mine.hide')} />} /> : null}
        {deal?.ok && short > 0 ? <Notice tone="info" message={t('map.plot.missing', { coins: formatNumber(short) })} /> : null}
        {wrong ? <Notice tone="error" message={wrong.message} /> : null}
        {deal?.ok ? (
          <Button
            icon="check"
            label={offer.cost > 0 ? t('map.building.moveInFor', { coins: formatNumber(offer.cost) }) : t('map.building.moveIn')}
            disabled={short > 0}
            loading={moveIn.isPending}
            onPress={() => moveIn.mutate({ floor: offer.floor, expected: offer.cost, hide }, { onSuccess: onMoved })}
          />
        ) : null}
        {drop ?? (
          <Button icon="building" label={t(offer.fresh ? 'map.building.askTop' : 'map.building.askEmpty')} loading={ask.isPending} onPress={() => ask.mutate(offer.floor)} />
        )}
        {/* after the buttons, so that these are in view */}
        {deal?.ok ? (
          <View style={{ gap: 4 }}>
            {RULES.map((r) => (
              <Text key={r} variant="caption" tone="secondary">
                {`•  ${t(r)}`}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    </Card>
  );
}
