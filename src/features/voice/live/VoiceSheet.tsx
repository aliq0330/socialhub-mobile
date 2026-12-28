import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { ReportSheet } from '@/features/moderation';
import { Avatar, Button, Icon, IconButton, Notice, Sheet, Text, Toggle } from '@/shared/components';

import type { VoiceState } from './call';
import type { Voice } from './useVoice';
import type { VoiceFace } from './VoiceDock';

const createStyles = (t: Theme) => ({
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: t.spacing.md, minHeight: 56 },
  name: { flex: 1, gap: 2 },
  ring: { borderRadius: 24, padding: 2, borderWidth: 2, borderColor: 'transparent' },
  talking: { borderColor: t.colors.success },
});

/** Who is in the voice chat, who is talking, and what I want to hear. */
export function VoiceSheet({ visible, onClose, voice, state, faces, me, title, action }: { visible: boolean; onClose: () => void; voice: Voice; state: VoiceState; faces: readonly VoiceFace[]; me: string; title?: string; /** A way to where this conversation lives. */ action?: { label: string; onPress(): void } }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [report, setReport] = useState<string | null>(null);
  const face = (id: string) => faces.find((f) => f.id === id);
  const others = state.people.flatMap((p) => { const f = face(p.id); return f ? [{ ...p, f }] : []; });
  const what = (p: (typeof others)[number]): string =>
    state.mutes.includes(p.id) ? t('voice.chat.mutedByMe') : state.speaking.includes(p.id) ? t('voice.chat.talking') : !p.near ? t('voice.chat.notNow') : p.mic ? t('voice.chat.micOpen') : p.deaf ? t('voice.chat.notListening') : t('voice.chat.micClosed');
  return (
    <>
      <Sheet visible={visible && report === null} title={title ?? t('voice.chat.title')} onClose={onClose} scroll>
        {state.restricted ? <Notice tone="warning" message={t('voice.chat.restricted')} /> : state.note ? <Notice tone="info" message={t(`voice.note.${state.note}`)} /> : null}
        {state.problem ? <Notice tone={state.problem === 'idle' ? 'info' : 'warning'} message={t(`voice.problem.${state.problem}`)} /> : null}
        <Button label={state.mic === 'off' ? t('voice.chat.openMic') : t('voice.chat.closeMic')} icon={state.mic === 'off' ? 'mic-outline' : 'mic-off-outline'} variant={state.mic === 'off' ? 'primary' : 'secondary'} loading={state.mic === 'opening'} disabled={state.restricted} onPress={() => voice.setMic(state.mic === 'off')} />
        <View style={styles.row}>
          <Icon name={state.deaf ? 'volume-mute-outline' : 'volume-high-outline'} size={24} />
          <View style={styles.name}>
            <Text variant="bodyStrong">{t('voice.chat.hearOthers')}</Text>
            <Text variant="caption" tone="secondary">{t('voice.chat.hearOthersHint')}</Text>
          </View>
          <Toggle value={!state.deaf} onValueChange={(v) => voice.setDeaf(!v)} accessibilityLabel={t('voice.chat.hearOthers')} />
        </View>
        {others.map((p) => (
          <View key={p.id} style={styles.row}>
            <View style={[styles.ring, state.speaking.includes(p.id) && styles.talking]}>
              <Avatar name={p.f.name} uri={p.f.avatarUrl} userId={p.id} size={40} />
            </View>
            <View style={styles.name}>
              <Text variant="bodyStrong" numberOfLines={1}>{p.f.name}</Text>
              <Text variant="caption" tone="secondary">{what(p)}</Text>
            </View>
            <IconButton icon={state.mutes.includes(p.id) ? 'volume-mute-outline' : 'volume-high-outline'} label={state.mutes.includes(p.id) ? t('voice.chat.unmute', { name: p.f.name }) : t('voice.chat.mute', { name: p.f.name })} onPress={() => voice.mute(p.id, !state.mutes.includes(p.id))} />
            <IconButton icon="flag-outline" label={t('voice.chat.report', { name: p.f.name })} onPress={() => setReport(p.id)} />
          </View>
        ))}
        {others.length === 0 ? <Text variant="body" tone="secondary">{t('voice.chat.alone')}</Text> : null}
        {action ? <Button label={action.label} variant="secondary" onPress={action.onPress} /> : null}
        <Text variant="caption" tone="muted">{t('voice.chat.privacy')}</Text>
      </Sheet>
      {report && report !== me ? <ReportSheet visible onClose={() => setReport(null)} targetKind="user" targetId={report} /> : null}
    </>
  );
}
