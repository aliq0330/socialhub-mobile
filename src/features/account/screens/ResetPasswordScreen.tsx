import { useRef, useState } from 'react';

import { Button, Notice, TextField, type TextFieldHandle } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { authController } from '../services';
import { validatePassword } from '../validation';
import { useT } from '@/core/i18n';

/** Reached only while the auth state is `recovery` (after opening a password-reset link). */
export function ResetPasswordScreen() {
  const t = useT();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<TextFieldHandle>(null);

  const passwordError = submitted ? validatePassword(password) : null;
  const confirmError = submitted && confirm !== password ? t('auth.resetPasswordScreen.passwordsDoMatch') : null;

  const submit = async () => {
    setSubmitted(true);
    setError(null);
    if (validatePassword(password) || confirm !== password) return;
    setBusy(true);
    const result = await authController.completePasswordRecovery(password);
    setBusy(false);
    if (!result.ok) setError(result.error.message);
    // On success the status becomes `signedIn` and the guard moves to Home.
  };

  return (
    <AuthLayout title={t('auth.resetPasswordScreen.chooseNewPassword')} subtitle={t('auth.resetPasswordScreen.signedResetLinkSetNew')} icon="key">
      {error ? <Notice tone="error" message={error} /> : null}
      <TextField
        label={t('auth.resetPasswordScreen.newPassword')}
        value={password}
        onChangeText={setPassword}
        secure
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={passwordError}
        helper={t('auth.resetPasswordScreen.least8CharactersLetterNumber')}
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <TextField
        label={t('auth.resetPasswordScreen.confirmNewPassword')}
        inputRef={confirmRef}
        value={confirm}
        onChangeText={setConfirm}
        secure
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={confirmError}
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      <Button label={t('auth.resetPasswordScreen.saveNewPassword')} fullWidth loading={busy} onPress={() => void submit()} />
      <Button label={t('common.shared.cancel')} variant="ghost" fullWidth onPress={() => void authController.cancelRecovery()} />
    </AuthLayout>
  );
}
