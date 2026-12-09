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

export function EditProfileScreen() {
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
  if (!profile) return <Screen scroll={false}><EmptyState icon="person-outline" title="Profile not found" description="Sign in again to load your profile." /></Screen>;

  const nameError = submitted ? validateDisplayName(displayName) : null;
  const usernameError = submitted ? validateUsername(username) : null;
  const bioError = validateBio(bio);

  const usernameFeedback =
    availability.state === 'taken'
      ? { error: 'That username is already taken.' }
      : availability.state === 'invalid'
        ? { error: availability.message }
        : availability.state === 'available' && normalizeUsername(username) !== profile.username
          ? { success: `@${normalizeUsername(username)} is available` }
          : availability.state === 'checking'
            ? { helper: 'Checking availability…' }
            : { helper: '3-20 characters: letters, numbers and underscores.' };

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
      setError(cause instanceof Error ? cause.message : 'The profile could not be saved.');
    }
  };

  return (
    <Screen>
      {status === 'demo' ? <Notice tone="warning" title="Demo mode" message="Changes are kept in memory for this session only. Nothing is saved to an account." /> : null}
      <ProfileCard
        profile={{ ...profile, displayName: displayName.trim() || profile.displayName, bio: bio.trim() || null }}
        avatarPreviewUri={avatarPreview}
        coverPreviewUri={coverPreview}
        badges={dirty ? <Badge label="Unsaved changes" tone="warning" /> : null}
      />

      <View style={{ gap: 12 }}>
        <SectionHeader title="Photos" />
        <PhotoEditor kind="avatar" profile={profile} onPreview={setAvatarPreview} />
        <PhotoEditor kind="cover" profile={profile} onPreview={setCoverPreview} />
      </View>

      <View style={{ gap: 16 }}>
        <SectionHeader title="About you" />
        {error ? <Notice tone="error" message={error} /> : null}
        {saved ? <Notice tone="success" message="Profile saved." /> : null}
        <TextField
          label="Display name"
          value={displayName}
          onChangeText={(v) => { setDisplayName(v); setSaved(false); }}
          autoComplete="name"
          maxLength={60}
          error={nameError}
          returnKeyType="next"
          onSubmitEditing={() => usernameRef.current?.focus()}
        />
        <TextField
          label="Username"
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
          label="Bio"
          inputRef={bioRef}
          value={bio}
          onChangeText={(v) => { setBio(v); setSaved(false); }}
          multiline
          maxLength={BIO_MAX + 20}
          error={bioError}
          helper={`${bio.trim().length}/${BIO_MAX}`}
        />
        <Button label="Save changes" fullWidth loading={update.isPending} disabled={!dirty} onPress={() => void save()} />
        <Text variant="caption" tone="muted">
          Changing your username changes your profile link. Old links stop working.
        </Text>
      </View>
    </Screen>
  );
}
