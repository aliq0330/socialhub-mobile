import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { useWorldContext } from '@/features/world';
import { Button, Card, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, SectionHeader, Segmented, Text, TextField, Toggle } from '@/shared/components';

import { KnockCard } from '../components/KnockCard';
import { OpenHomeRow } from '../components/OpenHomeRow';
import { SaveState } from '../components/editor/TopBar';
import { TemplateGrid } from '../components/TemplateGrid';
import { VersionsSheet } from '../components/VersionsSheet';
import { TEMPLATES } from '../engine/templates';
import { useHomePhoto } from '../hooks/homePhoto';
import { useEnterHome } from '../hooks/useEnterHome';
import { useHomeSession } from '../hooks/useHomeSession';
import { useOpenHomes } from '../hooks/useOpenHomes';
import { useVisit } from '../hooks/useVisit';
import type { HomeAccess } from '../services';

/** The design behind "start with a ready home". */
const READY_HOME = 'minimal';

/** My home: go in, change it, decide who may come, keep versions, and the homes of others. */
export function MyHomeScreen() {
  const t = useT();
  const { me } = useWorldContext();
  const home = useHomeSession();
  const { service, session, view, ready, error, reload } = home;
  const own = useEnterHome(home);
  const { visit, busy, problem } = useVisit();
  const open = useOpenHomes();
  const photo = useHomePhoto(me.userId);
  const [versions, setVersions] = useState(false);
  const [name, setName] = useState('');
  const [failed, setFailed] = useState<string | null>(null);
  useFocusEffect(useCallback(() => reload(), [reload]));
  const info = view.info;
  useEffect(() => setName(info?.name ?? ''), [info?.name]);
  const doc = view.history?.now ?? null;
  const online = service.kind === 'server';

  const change = async (c: { name?: string; access?: HomeAccess; guestUse?: boolean }) => {
    setFailed(null);
    const r = await service.settings(c);
    if (r.ok) session.patchInfo(r.value);
    else setFailed(r.message);
  };
  const allowKnocks = async (on: boolean) => {
    setFailed(null);
    const r = await service.allowKnocks(on);
    if (r.ok) session.patchInfo({ knock: r.value });
    else setFailed(r.message);
  };
  const enter = () => {
    setFailed(null);
    void own.enter();
  };
  /** One tap to a furnished home, and inside. */
  const beginReady = () => {
    session.start(TEMPLATES.find((x) => x.id === READY_HOME)!.make());
    enter();
  };
  const begin = (id: string) => {
    session.start(TEMPLATES.find((x) => x.id === id)!.make());
    void session.save();
    router.push(ROUTES.homeEditor);
  };

  if (!ready) return <Screen><LoadingState /></Screen>;
  if (error) return <Screen><ErrorState message={error} onRetry={reload} /></Screen>;
  if (!doc) {
    return (
      <Screen gap={16}>
        <Text variant="title">{t('homes.hub.first')}</Text>
        <Text tone="secondary">{t('homes.hub.firstNote')}</Text>
        {online ? null : <Notice tone="info" message={t('homes.hub.phoneOnly')} />}
        <Card>
          <View style={{ gap: 12 }}>
            <Text variant="caption" tone="secondary">{t('homes.hub.readyNote')}</Text>
            <Button icon="home" label={t('homes.hub.ready')} onPress={beginReady} />
          </View>
        </Card>
        <TemplateGrid onPick={begin} />
      </Screen>
    );
  }
  return (
    <Screen gap={18}>
      <KnockCard />
      <Card>
        <View style={{ gap: 12 }}>
          {photo.uri ? <Image source={{ uri: photo.uri }} onError={photo.lost} resizeMode="cover" style={{ height: 240, borderRadius: 18 }} accessibilityIgnoresInvertColors accessibilityLabel={info?.name || t('homes.hub.title')} /> : null}
          <Text variant="title">{info?.name || t('homes.hub.title')}</Text>
          <Text variant="caption" tone="secondary">
            {t('homes.hub.levels', { count: doc.levels.length })} · {t('homes.hub.things', { count: doc.items.length })}
          </Text>
          <View style={{ alignSelf: 'flex-start' }}>
            <SaveState status={view.status} phone={!online} />
          </View>
          <Button icon="login" label={t('homes.hub.enter')} loading={own.busy} onPress={enter} />
          <Button icon="pen" variant="secondary" label={t('homes.hub.edit')} onPress={() => router.push(ROUTES.homeEditor)} />
        </View>
      </Card>
      {failed || own.problem || problem ? <Notice tone="error" message={(failed ?? own.problem ?? problem)!} /> : null}
      {online ? null : <Notice tone="info" message={t('homes.hub.phoneOnly')} />}

      {online && info ? (
        <>
          <SectionHeader flush title={t('homes.hub.settings')} />
          <TextField label={t('homes.hub.name')} value={name} onChangeText={setName} maxLength={40} returnKeyType="done" onEndEditing={() => (name.trim() && name.trim() !== info.name ? void change({ name: name.trim() }) : setName(info.name))} />
          <View style={{ gap: 8 }}>
            <Text variant="captionStrong" tone="secondary">
              {t('homes.hub.who')}
            </Text>
            <Segmented<HomeAccess>
              value={info.access}
              onChange={(access) => void change({ access })}
              accessibilityLabel={t('homes.hub.who')}
              options={[
                { value: 'private', label: t('homes.access.private') },
                { value: 'friends', label: t('homes.access.friends') },
                { value: 'public', label: t('homes.access.public') },
              ]}
            />
            <Text variant="caption" tone="secondary">
              {t(`homes.accessNote.${info.access}`)}
            </Text>
          </View>
          <ListGroup>
            <ListRow icon="bulb" title={t('homes.hub.guestUse')} subtitle={t('homes.hub.guestUseNote')} chevron={false} trailing={<Toggle value={info.guestUse} onValueChange={(guestUse) => void change({ guestUse })} accessibilityLabel={t('homes.hub.guestUse')} />} />
            {info.knock === undefined ? null : (
              <ListRow icon="bell" title={t('homes.knock.allow')} subtitle={t('homes.knock.allowNote')} chevron={false} trailing={<Toggle value={info.knock} onValueChange={(on) => void allowKnocks(on)} accessibilityLabel={t('homes.knock.allow')} />} />
            )}
            <ListRow icon="clock" title={t('homes.versions.title')} subtitle={t('homes.versions.note')} onPress={() => setVersions(true)} />
          </ListGroup>
          <VersionsSheet
            visible={versions}
            service={service}
            session={session}
            onClose={() => setVersions(false)}
            onOpen={(d) => {
              session.change(d, null);
              session.settle();
              void session.save();
            }}
          />
          <SectionHeader flush title={t('homes.hub.openHomes')} />
          {open.data?.length ? (
            <Card>
              {open.data.map((h) => (
                <OpenHomeRow key={h.ownerId} home={h} busy={busy === h.ownerId} onVisit={(id) => void visit(id)} />
              ))}
            </Card>
          ) : open.isError ? (
            <ErrorState message={open.error.message} onRetry={() => void open.refetch()} />
          ) : (
            <EmptyState icon="home" title={t('homes.hub.noHomes')} description={t('homes.hub.noHomesNote')} />
          )}
        </>
      ) : null}
    </Screen>
  );
}
