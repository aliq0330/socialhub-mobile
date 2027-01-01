import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { useT } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Chip, EmptyState, LoadingState, Notice, Sheet, Text, TextField } from '@/shared/components';
import { preparePhoto } from '@/shared/media/photos';
import { newId } from '@/shared/utils/id';

import type { Mark } from '../engine/marks';
import { MOST_NOTE, type BugInfo, type BugReason } from '../engine/types';
import { useSendBug } from '../hooks/useBugs';
import type { Shot } from '../services/moment';
import { Facts } from './Facts';
import { useFacts } from './useFacts';
import { MarkPage } from './MarkPage';
import { MarkedPicture } from './Marks';

/** Longest side of the picture that is sent. */
const LONG = 1280;

/** The page that opens with the picture just taken: what happened, a note if one likes, marks on the picture, and everything that goes with it. */
export function BugSheet({ shot, route, info, onClose }: { shot: Shot | null; route: string; info: Promise<BugInfo>; onClose(): void }) {
  const t = useT();
  const { colors, radius } = useTheme();
  const { reasons, page } = useFacts();
  const send = useSendBug();
  const [id] = useState(newId);
  const [open, setOpen] = useState(true);
  const [view, setView] = useState<'form' | 'facts' | 'marks'>('form');
  const [reason, setReason] = useState<BugReason | null>(null);
  const [note, setNote] = useState('');
  const [marks, setMarks] = useState<Mark[]>([]);
  const [kept, setKept] = useState(shot !== null);
  const [facts, setFacts] = useState<BugInfo | null>(null);
  useEffect(() => {
    let there = true;
    void info.then((i) => there && setFacts(i));
    return () => { there = false; };
  }, [info]);
  // the sheet slides down first, then it is taken away
  const closing = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (closing.current) clearTimeout(closing.current); }, []);
  const close = () => {
    setOpen(false);
    closing.current ??= setTimeout(onClose, 280);
  };
  const submit = () => {
    if (!reason || send.isPending) return;
    send.mutate(async () => {
      const ready = shot && kept ? await preparePhoto({ uri: shot.uri, mime: 'image/jpeg', width: 0, height: 0, size: 0 }, LONG) : null;
      return { id, reason, note, marks: kept ? marks : [], picture: ready ? { uri: ready.uri, mime: ready.mime } : null, info: await info };
    });
  };
  const ratio = shot ? shot.height / shot.width : 2;
  const words = (label: string, onPress: () => void) => (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={10}><Text variant="caption" style={{ color: colors.primaryInk, fontWeight: '700' }}>{label}</Text></Pressable>
  );

  return (
    <Sheet visible={open} title={send.isSuccess ? undefined : view === 'facts' ? t('bugs.sheet.facts') : t('bugs.sheet.title')} onClose={view === 'facts' ? () => setView('form') : close}>
      <ScrollView style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: 12 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      {send.isSuccess ? (
        <EmptyState icon="check" title={t('bugs.sheet.thanks')} description={t('bugs.sheet.thanksBody')} actionLabel={t('bugs.sheet.ok')} onAction={close} />
      ) : view === 'facts' ? (
        <>
          <Text variant="caption" tone="secondary">{t('bugs.sheet.factsHint')}</Text>
          {facts ? <Facts info={facts} /> : <LoadingState layout="list" count={3} />}
          <Button label={t('common.shared.back')} variant="secondary" fullWidth onPress={() => setView('form')} />
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface }}>
            {shot && kept ? <MarkedPicture uri={shot.uri} marks={marks} width={ratio > 1 ? 72 : 110} ratio={ratio} round={10} label={t('bugs.mark.picture')} /> : null}
            <View style={{ flex: 1, gap: 8, minWidth: 0 }}>
              <Text variant="bodyStrong" numberOfLines={2}>{page(route)}</Text>
              <Text variant="caption" tone="secondary">{!shot ? t('bugs.sheet.noPicture') : !kept ? t('bugs.sheet.without') : marks.length > 0 ? t('bugs.sheet.withMarks') : t('bugs.sheet.withPicture')}</Text>
              {shot ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {kept ? <Button compact variant="secondary" icon="pen" label={t('bugs.sheet.mark')} onPress={() => setView('marks')} /> : null}
                  <Button compact variant="outline" label={kept ? t('bugs.sheet.takeOut') : t('bugs.sheet.putIn')} onPress={() => setKept(!kept)} />
                </View>
              ) : null}
            </View>
          </View>
          <Text variant="bodyStrong">{t('bugs.sheet.what')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {reasons.map((r) => <Chip key={r.value} label={r.label} selected={reason === r.value} onPress={() => setReason(r.value)} />)}
          </View>
          <TextField label={t('bugs.sheet.note')} placeholder={t('bugs.sheet.notePlaceholder')} value={note} onChangeText={setNote} multiline maxLength={MOST_NOTE} boxHeight={84} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 }}>
            <Text variant="caption" tone="secondary" style={{ flexShrink: 1 }}>{t('bugs.sheet.alsoFacts')}</Text>
            {words(t('bugs.sheet.see'), () => setView('facts'))}
          </View>
        </>
      )}
      </ScrollView>
      {send.isSuccess || view === 'facts' ? null : (
        <>
          {send.isError ? <Notice tone="error" message={send.error.message} /> : null}
          <Button label={t('bugs.sheet.send')} fullWidth disabled={!reason} loading={send.isPending} onPress={submit} />
        </>
      )}
      {view === 'marks' && shot ? <MarkPage shot={shot} marks={marks} onClose={() => setView('form')} onDone={(m) => { setMarks(m); setView('form'); }} /> : null}
    </Sheet>
  );
}
