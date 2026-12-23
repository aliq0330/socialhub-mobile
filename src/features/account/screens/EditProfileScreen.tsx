import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { ROUTES } from '@/core/config';
import { useT } from '@/core/i18n';
import { Avatar, Button, EmptyState, ErrorState, Icon, LoadingState, Notice, Screen, Sheet, TextField, type TextFieldHandle } from '@/shared/components';

import { PhotoEditor } from '../components/PhotoEditor';
import { useMyProfile, useUpdateProfile } from '../hooks/useAccountData';
import { useAuthState } from '../hooks/useAuth';
import { useUsernameAvailability } from '../hooks/useUsernameAvailability';
import type { ProfileUpdate } from '../types';
import { BIO_MAX, normalizeUsername, validateBio, validateDisplayName, validateUsername } from '../validation';

const CITY_MAX = 60;

/** The profile keeps one display name; the form shows it as first name and surname (the last word). */
function splitName(name: string): [string, string] {
  const parts = name.trim().split(/\s+/);
  return parts.length < 2 ? [parts[0] ?? '', ''] : [parts.slice(0, -1).join(' '), parts[parts.length - 1]!];
}

export function EditProfileScreen() {
  const t = useT();
  const { status } = useAuthState();
  const query = useMyProfile();
  const update = useUpdateProfile();
  const profile = query.data;

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const lastRef = useRef<TextFieldHandle>(null);
  const usernameRef = useRef<TextFieldHandle>(null);
  const bioRef = useRef<TextFieldHandle>(null);
  const loadedFor = useRef<string | null>(null);

  // Fill the form once per profile; later refetches must not overwrite what the user is typing.
  useEffect(() => {
    if (!profile || loadedFor.current === profile.id) return;
    loadedFor.current = profile.id;
    const [first, last] = splitName(profile.displayName ?? '');
    setFirstName(first);
    setLastName(last);
    setUsername(profile.username);
    setBio(profile.bio ?? '');
    setCity(profile.city ?? '');
  }, [profile]);

  const availability = useUsernameAvailability(username, profile?.username);

  if (query.isPending) return <Screen scroll={false}><LoadingState layout="list" count={2} /></Screen>;
  if (query.isError) return <Screen scroll={false}><ErrorState message={query.error.message} onRetry={() => void query.refetch()} /></Screen>;
  if (!profile) return <Screen scroll={false}><EmptyState icon="person-outline" title={t('common.shared.profileFound')} description={t('profile.editProfileScreen.signAgainLoadProfile')} /></Screen>;

  const displayName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
  const name = profile.displayName ?? profile.username;
  const nameError = submitted ? validateDisplayName(displayName) : null;
  const usernameError = submitted ? validateUsername(username) : null;
  const usernameProblem = usernameError ?? (availability.state === 'taken' ? t('common.shared.usernameAlreadyTaken') : availability.state === 'invalid' ? availability.message : null);
  const usernameFine = !usernameProblem && (normalizeUsername(username) === profile.username || availability.state === 'available');

  const save = async () => {
    setSubmitted(true);
    setError(null);
    if (validateDisplayName(displayName) || validateUsername(username) || validateBio(bio)) return;
    const next: ProfileUpdate = {};
    if (displayName !== (profile.displayName ?? '')) next.displayName = displayName;
    if (normalizeUsername(username) !== profile.username) next.username = normalizeUsername(username);
    if (bio.trim() !== (profile.bio ?? '')) next.bio = bio.trim() || null;
    if (city.trim() !== (profile.city ?? '')) next.city = city.trim() || null;
    if (next.username && availability.state === 'taken') return;
    try {
      if (Object.keys(next).length > 0) await update.mutateAsync(next);
      if (router.canGoBack()) router.back();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('profile.editProfileScreen.profileCouldSaved'));
    }
  };

  return (
    <Screen gap={12} footer={<Button label={t('profile.editProfileScreen.save')} fullWidth loading={update.isPending} onPress={() => void save()} />}>
      {status === 'demo' ? <Notice tone="warning" title={t('common.shared.demoMode')} message={t('profile.editProfileScreen.changesKeptMemorySessionOnly')} /> : null}
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('profile.editProfileScreen.photo')} onPress={() => setPhoto(true)}>
          <Avatar name={name} uri={preview ?? profile.avatarUrl} userId={profile.id} size={100} ring />
        </Pressable>
        <Button label={t('profile.profileSection.changeLook')} variant="secondary" compact onPress={() => router.push(ROUTES.avatarCreator)} />
      </View>
      {error ? <Notice tone="error" message={error} /> : null}
      <TextField
        label={t('profile.editProfileScreen.firstName')}
        value={firstName}
        onChangeText={setFirstName}
        autoComplete="given-name"
        maxLength={40}
        error={nameError}
        returnKeyType="next"
        onSubmitEditing={() => lastRef.current?.focus()}
      />
      <TextField
        label={t('profile.editProfileScreen.lastName')}
        inputRef={lastRef}
        value={lastName}
        onChangeText={setLastName}
        autoComplete="family-name"
        maxLength={40}
        returnKeyType="next"
        onSubmitEditing={() => usernameRef.current?.focus()}
      />
      <TextField
        label={t('common.shared.username')}
        inputRef={usernameRef}
        value={`@${username}`}
        onChangeText={(v) => setUsername(v.replace(/^@+/, ''))}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={21}
        returnKeyType="next"
        onSubmitEditing={() => bioRef.current?.focus()}
        error={usernameProblem}
        trailing={usernameFine ? <Icon name="check" size={18} tone="success" /> : undefined}
      />
      <TextField
        label={t('profile.editProfileScreen.bio')}
        inputRef={bioRef}
        value={bio}
        onChangeText={setBio}
        multiline
        maxLength={BIO_MAX}
        error={validateBio(bio)}
      />
      <TextField label={t('profile.editProfileScreen.city')} icon="pin" value={city} onChangeText={setCity} autoComplete="address-line2" maxLength={CITY_MAX} />

      <Sheet scroll visible={photo} title={t('profile.editProfileScreen.photo')} onClose={() => setPhoto(false)}>
        <PhotoEditor kind="avatar" profile={profile} onPreview={setPreview} />
      </Sheet>
    </Screen>
  );
}
