import { useRef, useState } from 'react';

import { Button, Notice, TextField, type TextFieldHandle } from '@/shared/components';

import { AuthLayout } from '../components/AuthLayout';
import { authController } from '../services';
import { validatePassword } from '../validation';

/** Reached only while the auth state is `recovery` (after opening a password-reset link). */
export function ResetPasswordScreen() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<TextFieldHandle>(null);

  const passwordError = submitted ? validatePassword(password) : null;
  const confirmError = submitted && confirm !== password ? 'The passwords do not match.' : null;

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
    <AuthLayout title="Choose a new password" subtitle="You are signed in with your reset link. Set a new password to finish." icon="key">
      {error ? <Notice tone="error" message={error} /> : null}
      <TextField
        label="New password"
        value={password}
        onChangeText={setPassword}
        secure
        autoCapitalize="none"
        autoComplete="password-new"
        textContentType="newPassword"
        error={passwordError}
        helper="At least 8 characters with a letter and a number."
        returnKeyType="next"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <TextField
        label="Confirm new password"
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
      <Button label="Save new password" fullWidth loading={busy} onPress={() => void submit()} />
      <Button label="Cancel" variant="ghost" fullWidth onPress={() => void authController.cancelRecovery()} />
    </AuthLayout>
  );
}
