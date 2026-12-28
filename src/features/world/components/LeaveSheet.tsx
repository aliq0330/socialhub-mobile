import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Notice, Text } from '@/shared/components';

import type { Leaving } from '../engine/leaving';

import { Sheet } from './Sheet';

const createStyles = (t: Theme) => ({ gap: { gap: t.spacing.md } });

interface Props {
  visible: boolean;
  plan: Leaving;
  /** I opened this room: it is mine again when I come back. */
  mine: boolean;
  nameOf: (userId: string) => string | null;
  onClose: () => void;
  onLeave: () => void;
  /** Closes the room for everybody; the answer is what went wrong. */
  onCloseRoom: () => Promise<string | null>;
}

/** Whoever runs a room and wants to go: leaving and closing, each with what it does to the people inside. */
export function LeaveSheet({ visible, plan, mine, nameOf, onClose, onLeave, onCloseRoom }: Props) {
  const t = useT();
  const styles = useStyles(createStyles);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const after = (): string => {
    if (!plan.ask) return t('multiplayer.leaveSheet.alone');
    if (plan.then === 'waits') return t('multiplayer.leaveSheet.waits');
    if (plan.then === 'stays') return t('multiplayer.leaveSheet.stays');
    if (plan.next === 'longest') return t('multiplayer.leaveSheet.toLongest');
    const name = plan.next === 'helper' ? null : nameOf(plan.next);
    return name ? t('multiplayer.leaveSheet.toPerson', { name }) : t('multiplayer.leaveSheet.toHelper');
  };
  const dismiss = () => {
    if (busy) return;
    setProblem(null);
    onClose();
  };
  const shut = async () => {
    setBusy(true);
    setProblem(null);
    const p = await onCloseRoom();
    // when it worked the room, and this sheet with it, is gone
    if (p === null) return;
    setBusy(false);
    setProblem(p);
  };

  return (
    <Sheet scroll visible={visible} title={t('multiplayer.leaveSheet.title')} onClose={dismiss}>
      <View style={styles.gap}>
        {problem ? <Notice tone="error" title={t('multiplayer.leaveSheet.failed')} message={problem} /> : null}
        <Text tone="secondary">{after()}{plan.ask && plan.then === 'handover' && mine ? ` ${t('multiplayer.leaveSheet.yours')}` : ''}</Text>
        {plan.ask ? <Text tone="secondary">{t('multiplayer.leaveSheet.everyone', { count: plan.people })}</Text> : null}
        <Button label={t('multiplayer.leaveSheet.leave')} icon="exit-outline" disabled={busy} onPress={onLeave} />
        <Button label={busy ? t('multiplayer.leaveSheet.closing') : problem ? t('common.shared.tryAgain') : t('multiplayer.leaveSheet.close')} variant="danger" icon={busy ? undefined : 'trash-outline'} disabled={busy} onPress={() => void shut()} />
        <Button label={t('common.shared.cancel')} variant="ghost" disabled={busy} onPress={dismiss} />
      </View>
    </Sheet>
  );
}
