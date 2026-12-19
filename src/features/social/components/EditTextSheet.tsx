import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Notice, Sheet, TextField } from '@/shared/components';

interface EditTextSheetProps {
  visible: boolean;
  title: string;
  label: string;
  helper?: string;
  initial: string;
  maxLength: number;
  /** A post with photos may be saved with an empty text. */
  allowEmpty: boolean;
  saveLabel: string;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (text: string) => void;
}

/** The one small editor for the text of a post or a comment, in the shared sheet. */
export function EditTextSheet({ visible, title, label, helper, initial, maxLength, allowEmpty, saveLabel, busy, error, onClose, onSave }: EditTextSheetProps) {
  const [text, setText] = useState(initial);
  useEffect(() => {
    if (visible) setText(initial);
  }, [visible, initial]);
  const trimmed = text.trim();
  const unchanged = trimmed === initial.trim();
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <View style={{ gap: 12 }}>
        <TextField label={label} value={text} onChangeText={setText} multiline maxLength={maxLength} helper={helper} />
        {error ? <Notice tone="error" message={error} /> : null}
        <Button label={saveLabel} fullWidth loading={busy} disabled={unchanged || (!allowEmpty && trimmed === '')} onPress={() => onSave(trimmed)} />
      </View>
    </Sheet>
  );
}
