import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';

import { ROUTES } from '@/core/config';
import { useT, useTDynamic } from '@/core/i18n';
import { useTheme } from '@/core/theme';
import { Button, Icon, Notice, Screen, SectionHeader, Segmented, TextField } from '@/shared/components';

import { VISIBILITIES } from '../components/ManageSheets';
import { pickCommunityImage } from '../components/pickImage';
import { communityKeys } from '../hooks/communityQueries';
import { communityService } from '../services';
import type { CommunityImage, CommunityVisibility } from '../types';

/**
 * Creates a community; the server validates name, slug and limits and makes me the owner with a default #general channel.
 * Category, rules, cover and whether it is listed in Discover are changed later, under "Manage".
 */
export function CommunityCreateScreen() {
  const t = useT();
  const td = useTDynamic();
  const router = useRouter();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<CommunityVisibility>('public');
  const [logo, setLogo] = useState<CommunityImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pickLogo = async () => {
    const picked = await pickCommunityImage([1, 1]);
    if (picked === 'invalid') setError(t('communities.create.imageInvalid'));
    else if (picked) setLogo(picked);
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    const result = await communityService.create({ name: name.trim(), description: description.trim() || null, category: 'social', visibility, discoverable: true });
    if (!result.ok) {
      setBusy(false);
      return setError(result.error.message);
    }
    // The community exists from here on: a logo that cannot be stored can be added again under "Manage".
    if (logo) {
      const uploaded = await communityService.uploadImage(result.value.id, logo);
      if (uploaded.ok) await communityService.update(result.value.id, { avatarPath: uploaded.value });
    }
    setBusy(false);
    void queryClient.invalidateQueries({ queryKey: communityKeys.all });
    router.replace(ROUTES.community(result.value.id));
  };

  return (
    <Screen footer={<Button label={t('communities.create.submit')} fullWidth loading={busy} disabled={name.trim().length < 2} onPress={() => void submit()} />}>
      {error ? <Notice tone="error" message={error} /> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('communities.create.logo')}
        onPress={() => void pickLogo()}
        style={{ alignSelf: 'center', width: 96, height: 96, borderRadius: 32, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: logo ? 0 : 1.5, borderStyle: 'dashed', borderColor: colors.border }}
      >
        {logo ? <Image source={{ uri: logo.uri }} accessibilityIgnoresInvertColors style={{ width: 96, height: 96 }} /> : <Icon name="image" size={28} color={colors.textSecondary} />}
      </Pressable>
      <TextField icon="people" label={t('communities.create.name')} value={name} onChangeText={setName} maxLength={50} />
      <TextField label={t('communities.create.description')} value={description} onChangeText={setDescription} multiline maxLength={500} />
      <SectionHeader flush title={t('communities.create.visibility')} />
      <Segmented<CommunityVisibility>
        accessibilityLabel={t('communities.create.visibility')}
        options={VISIBILITIES.map((v) => ({ value: v, label: td(`communities.visibility.${v}`, v) }))}
        value={visibility}
        onChange={setVisibility}
      />
      <Notice tone="info" icon="shield" message={t('communities.create.rulesNote')} />
    </Screen>
  );
}
