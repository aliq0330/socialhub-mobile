import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { moduleDescription, moduleName, moduleRegistry, type ModuleManifest } from '@/core/modules';
import { Badge, Button, EmptyState, ErrorState, ListGroup, ListRow, LoadingState, Notice, Screen, Segmented, Sheet, Text, TextField, Toggle, type IconName } from '@/shared/components';

import { AdminGate } from '../../components/AdminGate';
import { ALWAYS_ON, GAME_STATES, NOTE_MAX, closedBy, closedGames, gameState } from '../../domain/switches';
import { useSetFeature, useSetGame, useSwitches } from '../../hooks/useSwitches';
import { FEATURE_PARTS_EXTENSION, type FeaturePart, type FeatureParts } from '../../public';
import type { FeatureSwitches, GameSwitchState, StaffRole } from '../../types';

const nameOf = (id: string): string => {
  const m = moduleRegistry.getManifest(id);
  return m ? moduleName(m) : id;
};
const falls = (id: string) => moduleRegistry.getAllDependents(id);
const partsOf = (module: string) => moduleRegistry.getExtensions<FeatureParts>(FEATURE_PARTS_EXTENSION).find((p) => p.module === module);

/** Loads the switches and shows them; the pages below only draw. */
function WithSwitches({ role, children }: { role: StaffRole; children: (s: FeatureSwitches, may: boolean) => ReactNode }) {
  const t = useT();
  const q = useSwitches();
  if (q.isPending) return <Screen><LoadingState layout="list" count={6} /></Screen>;
  if (q.isError) return <Screen><ErrorState message={q.error.message} onRetry={() => void q.refetch()} /></Screen>;
  const may = role === 'admin';
  return (
    <Screen gap={12} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Notice tone="info" message={t(may ? 'moderation.admin.features.forAll' : 'moderation.admin.features.lookOnly')} />
      {children(q.data, may)}
    </Screen>
  );
}

/** What closes with a module, and the words its closed page shows. */
function CloseSheet({ module, note, onClose }: { module: ModuleManifest | null; note: string; onClose: () => void }) {
  const t = useT();
  const set = useSetFeature();
  const [words, setWords] = useState(note);
  const also = module ? falls(module.id) : [];
  const close = () => { set.reset(); onClose(); };
  return (
    <Sheet scroll visible={module !== null} title={module ? t('moderation.admin.features.closeTitle', { name: moduleName(module) }) : ''} onClose={close}>
      {module ? (
        <View style={{ gap: 12, paddingBottom: 8 }}>
          <Text tone="secondary">{t('moderation.admin.features.closeText')}</Text>
          {also.length > 0 ? <Notice tone="warning" title={t('moderation.admin.features.alsoTitle')} message={also.map(nameOf).join(', ')} /> : null}
          <TextField label={t('moderation.admin.features.note')} placeholder={t('moderation.admin.features.notePlaceholder')} value={words} onChangeText={setWords} maxLength={NOTE_MAX} multiline />
          {set.isError ? <Notice tone="error" message={set.error.message} /> : null}
          <Button label={t('moderation.admin.features.close')} variant="danger" loading={set.isPending} onPress={() => set.mutate({ id: module.id, on: false, note: words }, { onSuccess: close })} />
        </View>
      ) : null}
    </Sheet>
  );
}

function Features({ s, may }: { s: FeatureSwitches; may: boolean }) {
  const t = useT();
  const set = useSetFeature();
  const [closing, setClosing] = useState<ModuleManifest | null>(null);
  // a planned module is not in the app yet: nothing to switch
  const modules = moduleRegistry.list().filter((m) => m.status !== 'planned');
  const line = (m: ModuleManifest, off: boolean): string => {
    if (off) return s.notes[m.id] ?? t('moderation.admin.features.closed');
    const by = closedBy(s, m.id, falls);
    if (by) return t('moderation.admin.features.closedBy', { name: nameOf(by) });
    const parts = partsOf(m.id)?.groups().flatMap((g) => g.parts.map((p) => p.id));
    if (!parts) return moduleDescription(m);
    const closed = closedGames(s, parts);
    return closed > 0 ? t('moderation.admin.features.gamesClosed', { count: parts.length, closed }) : t('moderation.admin.features.gamesOpen', { count: parts.length });
  };
  return (
    <>
      {set.isError ? <Notice tone="error" message={set.error.message} /> : null}
      <ListGroup>
        {modules.map((m) => {
          const off = s.disabled.includes(m.id);
          const fixed = ALWAYS_ON.includes(m.id);
          const control = fixed ? <Badge label={t('moderation.admin.features.always')} icon="lock-closed" /> : (
            <Toggle
              value={!off}
              disabled={!may || set.isPending}
              onValueChange={(on) => (on ? set.mutate({ id: m.id, on: true, note: '' }) : setClosing(m))}
              accessibilityLabel={t('moderation.admin.features.switch', { name: moduleName(m) })}
            />
          );
          return partsOf(m.id)
            ? <ListRow key={m.id} icon={m.icon as IconName} title={moduleName(m)} subtitle={line(m, off)} actions={control} onPress={() => router.push(ROUTES.adminGames)} />
            : <ListRow key={m.id} icon={m.icon as IconName} title={moduleName(m)} subtitle={line(m, off)} trailing={control} />;
        })}
      </ListGroup>
      <CloseSheet key={closing?.id ?? 'none'} module={closing} note={closing ? (s.notes[closing.id] ?? '') : ''} onClose={() => setClosing(null)} />
    </>
  );
}

function GameSheet({ game, s, onClose }: { game: FeaturePart | null; s: FeatureSwitches; onClose: () => void }) {
  const t = useT();
  const set = useSetGame();
  const [state, setState] = useState<GameSwitchState>(game ? gameState(s, game.id) : 'on');
  const [words, setWords] = useState(game ? (s.notes[`game:${game.id}`] ?? '') : '');
  const close = () => { set.reset(); onClose(); };
  return (
    <Sheet scroll visible={game !== null} title={game?.name ?? ''} onClose={close}>
      {game ? (
        <View style={{ gap: 12, paddingBottom: 8 }}>
          <Segmented<GameSwitchState> value={state} onChange={setState} accessibilityLabel={game.name} options={GAME_STATES.map((x) => ({ value: x, label: t(`moderation.admin.features.state.${x}`) }))} />
          <Text tone="secondary">{t(`moderation.admin.features.stateText.${state}`)}</Text>
          {state === 'on' ? null : <TextField label={t('moderation.admin.features.note')} placeholder={t('moderation.admin.features.notePlaceholder')} value={words} onChangeText={setWords} maxLength={NOTE_MAX} multiline />}
          {set.isError ? <Notice tone="error" message={set.error.message} /> : null}
          <Button label={t('moderation.admin.features.save')} loading={set.isPending} onPress={() => set.mutate({ id: game.id, state, note: words }, { onSuccess: close })} />
        </View>
      ) : null}
    </Sheet>
  );
}

function Games({ s, may }: { s: FeatureSwitches; may: boolean }) {
  const t = useT();
  const parts = useMemo(() => partsOf('games'), []);
  const [picked, setPicked] = useState<FeaturePart | null>(null);
  if (!parts) return <EmptyState icon="lock-closed-outline" title={t('moderation.admin.features.gamesOff')} />;
  const { Picture, Extra } = parts;
  return (
    <>
      {Extra ? <Extra /> : null}
      {parts.groups().map((g) => (
        <ListGroup key={g.title} title={g.title}>
          {g.parts.map((x) => {
            const state = gameState(s, x.id);
            return (
              <ListRow
                key={x.id}
                leading={<Picture gameId={x.id} size={44} />}
                title={x.name}
                subtitle={s.notes[`game:${x.id}`]}
                trailing={<Badge label={t(`moderation.admin.features.state.${state}`)} tone={state === 'on' ? 'primary' : state === 'staff' ? 'warning' : 'danger'} />}
                onPress={may ? () => setPicked(x) : undefined}
              />
            );
          })}
        </ListGroup>
      ))}
      <GameSheet key={picked?.id ?? 'none'} game={picked} s={s} onClose={() => setPicked(null)} />
    </>
  );
}

/** The switches of the app, for everybody at once (`admin_features`, docs/INFRASTRUCTURE-SEAMS.md §1). Moderators look, admins switch. */
export function AdminFeaturesScreen() {
  return <AdminGate>{(role) => <WithSwitches role={role}>{(s, may) => <Features s={s} may={may} />}</WithSwitches>}</AdminGate>;
}

/** Every game on its own: open, only for the staff to try it, closed. */
export function AdminGamesScreen() {
  return <AdminGate>{(role) => <WithSwitches role={role}>{(s, may) => <Games s={s} may={may} />}</WithSwitches>}</AdminGate>;
}
