import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { Badge, Button, EmptyState, ErrorState, LoadingState, Notice, Screen, SectionHeader, Text, TextField, type TextFieldHandle } from '@/shared/components';

import { PhotoEditor } from '../components/PhotoEditor';
import { ProfileCard } from '../components/ProfileCard';
import { useMyProfile, useUpdateProfile } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import { useUsernameAvailability } from '../hooks/useUsernameAvailability';
import { BIO_MAX, normalizeUsername, validateBio, validateDisplayName, validateUsername } from '../validation';
import type { ProfileUpdate } from '../types';
import { useT } from '@/core/i18n';

export function EditProfileScreen() {
  const t = useT();
  const { status } = useAuthState();
  const query = useMyProfile();
  const update = useUpdateProfile();
  const profile = query.data;

  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const usernameRef = useRef<TextFieldHandle>(null);
  const bioRef = useRef<TextFieldHandle>(null);
  const loadedFor = useRef<string | null>(null);

  // Fill the form once per profile; later refetches must not overwrite what the user is typing.
  useEffect(() => {
    if (!profile || loadedFor.current === profile.id) return;
    loadedFor.current = profile.id;
    setDisplayName(profile.displayName ?? '');
    setUsername(profile.username);
    setBio(profile.bio ?? '');
  }, [profile]);

  const availability = useUsernameAvailability(username, profile?.username);

  if (query.isPending) return <Screen scroll={false}><LoadingState layout="list" count={2} /></Screen>;
  if (query.isError) return <Screen scroll={false}><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></Screen>;
  if (!profile) return <Screen scroll={false}><EmptyState icon="person-outline" title={t('common.shared.profileFound')} description={t('profile.editProfileScreen.signAgainLoadProfile')} /></Screen>;

  const nameError = submitted ? validateDisplayName(displayName) : null;
  const usernameError = submitted ? validateUsername(username) : null;
  const bioError = validateBio(bio);

  const usernameFeedback =
    availability.state === 'taken'
      ? { error: t('common.shared.usernameAlreadyTaken') }
      : availability.state === 'invalid'
        ? { error: availability.message }
        : availability.state === 'available' && normalizeUsername(username) !== profile.username
          ? { success: t('profile.editProfileScreen.available', { value: normalizeUsername(username) }) }
          : availability.state === 'checking'
            ? { helper: t('common.shared.checkingAvailability') }
            : { helper: t('profile.editProfileScreen.text320CharactersLettersNumbers') };

  const patch = (): ProfileUpdate => {
    const next: ProfileUpdate = {};
    if (displayName.trim() !== (profile.displayName ?? '')) next.displayName = displayName.trim();
    if (normalizeUsername(username) !== profile.username) next.username = normalizeUsername(username);
    if (bio.trim() !== (profile.bio ?? '')) next.bio = bio.trim() || null;
    return next;
  };
  const changes = patch();
  const dirty = Object.keys(changes).length > 0;

  const save = async () => {
    setSubmitted(true);
    setSaved(false);
    setError(null);
    if (validateDisplayName(displayName) || validateUsername(username) || validateBio(bio)) return;
    if (changes.username && availability.state === 'taken') return;
    if (!dirty) return;
    try {
      await update.mutateAsync(changes);
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('profile.editProfileScreen.profileCouldSaved'));
    }
  };

  return (
    <Screen>
      {status === 'demo' ? <Notice tone="warning" title={t('common.shared.demoMode')} message={t('profile.editProfileScreen.changesKeptMemorySessionOnly')} /> : null}
      <ProfileCard
        profile={{ ...profile, displayName: displayName.trim() || profile.displayName, bio: bio.trim() || null }}
        avatarPreviewUri={avatarPreview}
        coverPreviewUri={coverPreview}
        badges={dirty ? <Badge label={t('profile.editProfileScreen.unsavedChanges')} tone="warning" /> : null}
      />

      <View style={{ gap: 12 }}>
        <SectionHeader title={t('profile.editProfileScreen.photos')} />
        <PhotoEditor kind="avatar" profile={profile} onPreview={setAvatarPreview} />
        <PhotoEditor kind="cover" profile={profile} onPreview={setCoverPreview} />
      </View>

      <View style={{ gap: 16 }}>
        <SectionHeader title={t('profile.editProfileScreen.about')} />
        {error ? <Notice tone="error" message={error} /> : null}
        {saved ? <Notice tone="success" message={t('profile.editProfileScreen.profileSaved')} /> : null}
        <TextField
          label={t('profile.editProfileScreen.displayName')}
          value={displayName}
          onChangeText={(v) => { setDisplayName(v); setSaved(false); }}
          autoComplete="name"
          maxLength={60}
          error={nameError}
          returnKeyType="next"
          onSubmitEditing={() => usernameRef.current?.focus()}
        />
        <TextField
          label={t('common.shared.username')}
          inputRef={usernameRef}
          value={username}
          onChangeText={(v) => { setUsername(v); setSaved(false); }}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={21}
          returnKeyType="next"
          onSubmitEditing={() => bioRef.current?.focus()}
          {...(usernameError ? { error: usernameError } : usernameFeedback)}
        />
        <TextField
          label={t('profile.editProfileScreen.bio')}
          inputRef={bioRef}
          value={bio}
          onChangeText={(v) => { setBio(v); setSaved(false); }}
          multiline
          maxLength={BIO_MAX + 20}
          error={bioError}
          helper={`${bio.trim().length}/${BIO_MAX}`}
        />
        <Button label={t('profile.editProfileScreen.saveChanges')} fullWidth loading={update.isPending} disabled={!dirty} onPress={() => void save()} />
        <Text variant="caption" tone="muted">
          {t('profile.editProfileScreen.changingUsernameChangesProfileLink')}</Text>
      </View>
    </Screen>
  );
}
