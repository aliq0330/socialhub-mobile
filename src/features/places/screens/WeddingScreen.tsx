import { router } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { formatDate, formatDateTime, useT } from '@/core/i18n';
import { useStyles, useTheme, type Theme } from '@/core/theme';
import { venueCardArt } from '@/core/venueArt';
import { useCurrentUserId } from '@/features/account/public';
import { countdown } from '@/features/world';
import { Avatar, Button, Card, Confetti, EmptyState, ErrorState, Icon, IconBox, ListGroup, ListRow, LoadingState, NavBar, Notice, ProgressBar, Screen, SectionHeader, Sheet, Text } from '@/shared/components';

import { ProposeSheet, PlanSheet } from '../components/WeddingSheets';
import { GiftArt, RingArt } from '../components/WeddingArt';
import { GIFTS, type Person, type RingId, type WeddingCard, type WeddingHome } from '../engine/wedding';
import { useCandidates, useWeddingAction, useWeddingHome } from '../hooks/useWeddingHome';
import { weddings } from '../services/placesService';

const createStyles = (t: Theme) => ({
  hero: { height: 208, borderRadius: 32, overflow: 'hidden' as const, justifyContent: 'flex-end' as const },
  picture: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0, width: '100%' as const, height: '100%' as const },
  plate: { margin: 12, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 24, backgroundColor: t.colors.hud, gap: 2 },
  onHud: { color: t.colors.onHud },
  faint: { color: t.colors.onHud, opacity: 0.8 },
  pair: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 6 },
  center: { alignItems: 'center' as const, gap: 10 },
  text: { textAlign: 'center' as const },
  row: { flexDirection: 'row' as const, gap: 10, alignSelf: 'stretch' as const },
  step: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  number: { width: 30, height: 30, borderRadius: 15, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: t.colors.primary },
  certificate: { borderRadius: 28, padding: 20, gap: 12, alignItems: 'center' as const, backgroundColor: t.colors.surface, borderWidth: 2, borderColor: t.colors.primary },
  gifts: { flexDirection: 'row' as const, justifyContent: 'center' as const, gap: 18 },
  overlay: { position: 'absolute' as const, left: 0, right: 0, top: 0, bottom: 0 },
});
const DAY = 86_400_000;

/** Two faces and the ring between them. */
export function Pair({ a, b, ring, size = 74 }: { a: Person; b: Person; ring: RingId; size?: number }) {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.pair}>
      <Avatar name={a.name} uri={a.avatarUrl} userId={a.id} size={size} ring />
      <RingArt id={ring} size={size * 0.62} />
      <Avatar name={b.name} uri={b.avatarUrl} userId={b.id} size={size} ring />
    </View>
  );
}

/** Marriage (docs/PLACES.md §7): who can be asked, the proposal, the preparations, the certificate, and the invitations of others. */
export function WeddingScreen() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const q = useWeddingHome();
  const action = useWeddingAction();
  const home = q.data;
  const friends = useCandidates(!!home && home.couple?.status !== 'married');
  const [to, setTo] = useState<Person | null>(null);
  const [planning, setPlanning] = useState(false);
  const [ending, setEnding] = useState(false);
  const [cheer, setCheer] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (q.isPending) return <Screen safeTop><NavBar title={t('places.wedding.title')} /><LoadingState /></Screen>;
  if (!home) return <Screen safeTop><NavBar title={t('places.wedding.title')} /><ErrorState message={q.error?.message ?? t('places.errors.missing')} onRetry={() => void q.refetch()} /></Screen>;
  const couple = home.couple;
  const answer = async (id: string, yes: boolean) => {
    const r = await action.run(`answer:${id}`, () => weddings.answer(id, yes));
    if ('value' in r && yes) setCheer(true);
  };
  const shown = to || planning || ending ? null : action.error;

  return (
    <View style={{ flex: 1 }}>
      <Screen safeTop gap={16}>
        <NavBar title={t('places.wedding.title')} />
        <View style={styles.hero}>
          <Image source={venueCardArt('wedding-registry-office')} resizeMode="cover" style={styles.picture} accessibilityIgnoresInvertColors />
          <View style={styles.plate}>
            <Text variant="heading" style={styles.onHud}>{couple ? t(couple.status === 'married' ? 'places.wedding.married' : 'places.wedding.engaged') : t('places.wedding.hall')}</Text>
            <Text variant="caption" style={styles.faint}>{couple ? couple.partner.name : t('places.wedding.openHint')}</Text>
          </View>
        </View>

        {home.askedMe.map((a) => (
          <Card key={a.id}>
            <View style={styles.center}>
              <Avatar name={a.person.name} uri={a.person.avatarUrl} userId={a.person.id} size={84} ring />
              <RingArt id={a.ring} size={72} />
              <Text variant="bodyStrong" style={styles.text}>{t('places.wedding.askedYou', { name: a.person.name })}</Text>
              <Text variant="heading" style={styles.text}>{t('places.wedding.question')}</Text>
              <View style={styles.row}>
                <Button label={t('places.wedding.notNow')} variant="secondary" flex disabled={action.busy !== null} onPress={() => void answer(a.id, false)} />
                <Button label={t('places.wedding.yes')} icon="heart" flex loading={action.busy === `answer:${a.id}`} onPress={() => void answer(a.id, true)} />
              </View>
            </View>
          </Card>
        ))}
        {note ? <Notice tone="success" message={note} /> : null}
        {shown ? <Notice tone="error" message={shown} /> : null}

        {home.asked ? (
          <Card>
            <View style={styles.center}>
              <RingArt id={home.asked.ring} size={72} />
              <Text variant="bodyStrong" style={styles.text}>{t('places.wedding.pending', { name: home.asked.person.name })}</Text>
              <Text variant="caption" tone="secondary" style={styles.text}>{t('places.wedding.pendingHint')}</Text>
              <Button label={t('places.wedding.withdraw')} variant="secondary" compact loading={action.busy === 'withdraw'} onPress={() => { setNote(null); void action.run('withdraw', () => weddings.answer(home.asked!.id, false)); }} />
            </View>
          </Card>
        ) : null}

        {couple?.status === 'married' ? <Certificate home={home} busy={action.busy} onEnter={(id) => void action.enter(id)} /> : null}
        {couple?.status === 'engaged' ? <Preparations home={home} busy={action.busy} onPlan={() => { action.clear(); setPlanning(true); }} onEnter={(id) => void action.enter(id)} /> : null}

        {!couple && !home.asked && !home.askedMe.length ? (
          <>
            <Card>
              <View style={{ gap: 12 }}>
                <Text variant="bodyStrong">{t('places.wedding.how')}</Text>
                {(['bond', 'ring', 'clothes', 'party'] as const).map((id, i) => (
                  <View key={id} style={styles.step}>
                    <View style={styles.number}><Text variant="captionStrong" style={{ color: colors.onPrimary }}>{i + 1}</Text></View>
                    <Text style={{ flex: 1 }}>{t(`places.wedding.steps.${id}`, { points: home.need })}</Text>
                  </View>
                ))}
              </View>
            </Card>
            <SectionHeader flush title={t('places.wedding.who')} />
            {friends.isPending ? <LoadingState layout="list" count={3} /> : null}
            {friends.data?.length === 0 ? <EmptyState icon="people" title={t('places.wedding.noFriends')} description={t('places.wedding.noFriendsHint')} actionLabel={t('places.wedding.findFriends')} onAction={() => router.push(ROUTES.findFriends)} /> : null}
            {friends.data?.length ? (
              <ListGroup>
                {friends.data.slice(0, 20).map((f) => {
                  const ready = !f.taken && f.points >= home.need;
                  return (
                    <ListRow
                      key={f.person.id}
                      leading={<Avatar name={f.person.name} uri={f.person.avatarUrl} userId={f.person.id} size={46} />}
                      title={f.person.name}
                      subtitle={f.taken ? t('places.wedding.taken') : ready ? t('places.wedding.ready') : t('places.wedding.points', { now: f.points, need: home.need })}
                      chevron={false}
                      onPress={ready ? undefined : () => router.push(ROUTES.gamesTogether(f.person.id))}
                      trailing={ready ? <Button label={t('places.wedding.propose')} compact icon="heart" onPress={() => { action.clear(); setNote(null); setTo(f.person); }} /> : f.taken ? undefined : <View style={{ width: 84 }}><ProgressBar value={f.points / home.need} height={7} /></View>}
                    />
                  );
                })}
              </ListGroup>
            ) : null}
          </>
        ) : null}

        {home.invitations.length ? (
          <>
            <SectionHeader flush title={t('places.wedding.invitations')} />
            <ListGroup>
              {home.invitations.map((w) => <Invitation key={w.id} w={w} busy={action.busy === `enter:${w.id}`} onEnter={() => void action.enter(w.id)} />)}
            </ListGroup>
          </>
        ) : null}

        <Text variant="caption" tone="secondary" style={styles.text}>{t('places.wedding.symbolic')}</Text>
        {couple ? <Button label={t(couple.status === 'married' ? 'places.wedding.endMarriage' : 'places.wedding.endEngagement')} variant="ghost" compact onPress={() => { action.clear(); setEnding(true); }} /> : null}
      </Screen>
      {cheer ? <View style={styles.overlay} pointerEvents="none"><Confetti colors={colors.accents} /></View> : null}

      <ProposeSheet to={to} action={action} onClose={() => setTo(null)} onAsked={(p) => { setTo(null); setNote(t('places.wedding.sent', { name: p.name })); }} />
      {planning && friends.data ? <PlanSheet home={home} friends={friends.data} visible action={action} onClose={() => setPlanning(false)} /> : null}
      <Sheet scroll visible={ending} title={t('places.wedding.endTitle')} onClose={() => setEnding(false)}>
        <Text tone="secondary">{t(home.wedding && home.wedding.status !== 'done' ? 'places.wedding.endTextPlanned' : 'places.wedding.endText', { name: couple?.partner.name ?? '' })}</Text>
        {action.error ? <Notice tone="error" message={action.error} /> : null}
        <Button label={t(couple?.status === 'married' ? 'places.wedding.endMarriage' : 'places.wedding.endEngagement')} variant="danger" loading={action.busy === 'leave'} onPress={() => void action.run('leave', () => weddings.leave()).then((r) => { if ('value' in r) setEnding(false); })} />
        <Button label={t('places.wedding.keep')} variant="secondary" onPress={() => setEnding(false)} />
      </Sheet>
    </View>
  );
}

/** Clothes, date, witnesses: what is still missing before the day. */
function Preparations({ home, busy, onPlan, onEnter }: { home: WeddingHome; busy: string | null; onPlan: () => void; onEnter: (id: string) => void }) {
  const t = useT();
  const { colors } = useTheme();
  const { couple, wedding: w } = home;
  if (!couple) return null;
  const done = (yes: boolean) => <IconBox icon={yes ? 'check' : 'shirt'} color={yes ? colors.success : colors.accents[2]} />;
  const wait = w ? w.startsAt - 15 * 60_000 - Date.now() : 0;
  return (
    <>
      <SectionHeader flush title={t('places.wedding.todo')} />
      <ListGroup>
        <ListRow leading={done(home.dressed)} title={t('places.wedding.myClothes')} subtitle={t(home.dressed ? 'places.wedding.clothesReady' : 'places.wedding.clothesMissing')} chevron={false} trailing={home.dressed ? undefined : <Button label={t('places.wedding.choose')} compact onPress={() => router.push(ROUTES.weddingClothes)} />} />
        <ListRow leading={done(couple.partnerDressed)} title={t('places.wedding.partnerClothes', { name: couple.partner.name })} subtitle={t(couple.partnerDressed ? 'places.wedding.clothesReady' : 'places.wedding.clothesMissing')} chevron={false} />
        <ListRow
          leading={<IconBox icon={w ? 'check' : 'calendar'} color={w ? colors.success : colors.accents[3]} />}
          title={t('places.wedding.date')}
          subtitle={w ? t('places.wedding.datePlanned', { date: formatDateTime(new Date(w.startsAt)), first: w.witnesses[0]?.name ?? '?', second: w.witnesses[1]?.name ?? '?' }) : t('places.wedding.dateHint')}
          chevron={false}
          trailing={w?.open ? undefined : <Button label={t(w ? 'places.wedding.change' : 'places.wedding.plan')} compact variant={w ? 'secondary' : 'primary'} onPress={onPlan} />}
        />
      </ListGroup>
      {w ? <Button icon="heart" label={w.open ? t('places.wedding.enterHall') : wait > 0 ? t('places.wedding.opensIn', { time: untilText(wait, t) }) : t('places.wedding.openHall')} disabled={!w.open && wait > 0} loading={busy === `enter:${w.id}`} onPress={() => onEnter(w.id)} /> : null}
    </>
  );
}

/** Days for a day far off, the clock for the last hours. */
const untilText = (ms: number, t: ReturnType<typeof useT>): string => (ms > DAY ? t('places.wedding.dayCount', { count: Math.ceil(ms / DAY) }) : countdown(ms));

function Certificate({ home, busy, onEnter }: { home: WeddingHome; busy: string | null; onEnter: (id: string) => void }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { couple, wedding: w } = home;
  if (!couple) return null;
  const days = Math.floor((Date.now() - couple.since) / DAY);
  return (
    <View style={styles.certificate}>
      <Text variant="captionStrong" tone="accent">{t('places.wedding.certificate')}</Text>
      {w ? <Pair a={w.a} b={w.b} ring={couple.ring} size={82} /> : null}
      <Text variant="heading" style={styles.text}>{w ? t('places.wedding.invitationOf', { a: w.a.name, b: w.b.name }) : couple.partner.name}</Text>
      <Text tone="secondary" style={styles.text}>{t('places.wedding.certificateDate', { date: formatDate(new Date(couple.since)) })}{days > 0 ? ` · ${t('places.wedding.days', { count: days })}` : ''}</Text>
      {w?.witnesses[0] && w.witnesses[1] ? <Text variant="caption" tone="secondary" style={styles.text}>{w.witnesses[0].name} · {w.witnesses[1].name} · {t('places.wedding.came', { count: w.came })}</Text> : null}
      {w && GIFTS.some((g) => w.gifts[g]) ? (
        <View style={styles.gifts}>
          {GIFTS.filter((g) => w.gifts[g]).map((g) => (
            <View key={g} style={{ alignItems: 'center', gap: 2 }}>
              <GiftArt id={g} size={46} />
              <Text variant="captionStrong">×{w.gifts[g]}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {w?.open ? <Button icon="heart" compact label={t('places.wedding.enterHall')} loading={busy === `enter:${w.id}`} onPress={() => onEnter(w.id)} /> : null}
    </View>
  );
}

function Invitation({ w, busy, onEnter }: { w: WeddingCard; busy: boolean; onEnter: () => void }) {
 const t = useT();
  const me = useCurrentUserId();
  const witness = w.witnesses.some((p) => p?.id === me) ? ` · ${t('places.wedding.youWitness')}` : '';
  return (
    <ListRow
      leading={<Icon name="heart" size={26} tone="accent" />}
      title={t('places.wedding.invitationOf', { a: w.a.name, b: w.b.name })}
      subtitle={w.open ? t('places.wedding.liveNow', { count: w.people }) : `${formatDateTime(new Date(w.startsAt))}${witness}`}
      chevron={false}
      trailing={w.open ? <Button label={t('places.wedding.enterHall')} compact loading={busy} onPress={onEnter} /> : undefined}
    />
  );
}
