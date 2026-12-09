import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { useStyles, type Theme } from '@/core/theme';
import { Button, Chip, Notice, Screen, Text, TextField } from '@/shared/components';

import { communityKeys } from '../hooks/communityQueries';
import { communityService } from '../services';
import { CATEGORIES, type CommunityCategory, type CommunityVisibility } from '../types';

const VISIBILITIES: readonly CommunityVisibility[] = ['public', 'private', 'invite_only'];

const createStyles = (t: Theme) => ({
  chips: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: t.spacing.sm },
  group: { gap: t.spacing.sm },
});

/** Creates a community; the server validates name, slug and limits and makes me the owner with a default #general channel. */
export function CommunityCreateScreen() {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const styles = useStyles(createStyles);
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [rules, setRules] = useState('');
  const [category, setCategory] = useState<CommunityCategory>('social');
  const [visibility, setVisibility] = useState<CommunityVisibility>('public');
  const [discoverable, setDiscoverable] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const result = await communityService.create({ name: name.trim(), description: description.trim() || null, rules: rules.trim() || null, category, visibility, discoverable });
    setBusy(false);
    if (!result.ok) return setError(result.error.message);
    void queryClient.invalidateQueries({ queryKey: communityKeys.all });
    router.replace(ROUTES.community(result.value.id));
  };

  return (
    <Screen>
      {error ? <Notice tone="error" message={error} /> : null}
      <TextField label={t('communities.create.name')} helper={t('communities.create.nameHint')} value={name} onChangeText={setName} maxLength={50} />
      <TextField label={t('communities.create.description')} value={description} onChangeText={setDescription} multiline maxLength={500} />
      <View style={styles.group}>
        <Text variant="subheading">{t('communities.create.category')}</Text>
        <View style={styles.chips}>
          {CATEGORIES.map((c) => <Chip key={c} label={td(`communities.categories.${c}`, c)} selected={category === c} onPress={() => setCategory(c)} />)}
        </View>
      </View>
      <View style={styles.group}>
        <Text variant="subheading">{t('communities.create.visibility')}</Text>
        <View style={styles.chips}>
          {VISIBILITIES.map((v) => <Chip key={v} label={td(`communities.visibility.${v}`, v)} selected={visibility === v} onPress={() => setVisibility(v)} />)}
        </View>
        <Text variant="caption" tone="secondary">{td(`communities.visibility.${visibility}Text`, '')}</Text>
      </View>
      {visibility !== 'invite_only' ? <Chip label={t('communities.create.discoverable')} icon={discoverable ? 'checkmark-circle' : 'ellipse-outline'} selected={discoverable} onPress={() => setDiscoverable(!discoverable)} /> : null}
      <TextField label={t('communities.create.rules')} value={rules} onChangeText={setRules} multiline maxLength={2000} />
      <Button label={t('communities.create.submit')} fullWidth loading={busy} disabled={name.trim().length < 2} onPress={() => void submit()} />
    </Screen>
  );
}
