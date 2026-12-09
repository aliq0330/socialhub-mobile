import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useCurrentUserId } from '@/features/account/public';

import { configsEqual, createDefaultAvatar, setCharacterType } from '../domain/avatarLogic';
import type { AvatarConfig } from '../domain/types';
import { avatarServices } from '../services';
import { useAvatarDraftStore } from '../store/avatarDraftStore';
import { readDraft } from '../store/draftLogic';

import { useMyAvatar, useSaveAvatar } from './avatarQueries';
import { translate } from '@/core/i18n';

type CaptureHost = ComponentRef<typeof View>;

export type SaveOutcome = { ok: true; thumbnailSaved: boolean } | { ok: false; code: string; message: string };

interface EditorValue {
  /** The avatar being edited. */
  config: AvatarConfig;
  /** What is stored on the server (null = no avatar yet). */
  saved: AvatarConfig | null;
  loading: boolean;
  loadError: boolean;
  retryLoad: () => void;
  dirty: boolean;
  /** True when the first-time flow is running (no stored avatar yet). */
  isNew: boolean;
  /** Notes from the last character-type change (e.g. "hair changed"). */
  notes: string[];
  update: (fn: (current: AvatarConfig) => AvatarConfig) => void;
  clearNotes: () => void;
  changeType: (typeId: string) => void;
  /** Replaces the whole avatar, e.g. when applying a saved look. */
  replace: (next: AvatarConfig) => void;
  /** Throws away unsaved changes and the local draft. */
  discard: () => void;
  save: () => Promise<SaveOutcome>;
  saving: boolean;
  /** Attach to the view that wraps the preview, so a thumbnail can be captured on save. */
  captureRef: RefObject<CaptureHost | null>;
  hasDraft: boolean;
}

const EditorContext = createContext<EditorValue | null>(null);

export function useAvatarEditor(): EditorValue {
  const value = useContext(EditorContext);
  if (!value) throw new Error('useAvatarEditor must be used inside <AvatarEditorProvider>.');
  return value;
}

/** Best-effort PNG snapshot of the preview. Never blocks saving the avatar itself. */
async function captureThumbnail(view: RefObject<CaptureHost | null>): Promise<{ uri: string; sizeBytes: number } | null> {
  if (!view.current) return null;
  try {
    const uri = await captureRef(view, { format: 'png', quality: 1, result: 'tmpfile', width: 320 });
    const blob = await (await fetch(uri)).blob();
    return { uri, sizeBytes: blob.size };
  } catch (error) {
    if (__DEV__) console.warn('[avatar] preview capture failed', error);
    return null;
  }
}

export function AvatarEditorProvider({ children }: { children: ReactNode }) {
  const userId = useCurrentUserId();
  const stored = useMyAvatar();
  const saveMutation = useSaveAvatar();
  const draftStore = useAvatarDraftStore();
  const draft = userId ? readDraft(draftStore, userId) : null;

  const [config, setConfig] = useState<AvatarConfig | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  // A draft is only kept once the user actually changed something, so a fresh default never shows up as "Draft found".
  const touched = useRef(false);
  const viewRef = useRef<CaptureHost | null>(null);
  const initialised = useRef(false);

  const savedConfig = stored.data?.config ?? null;

  // Start from the local draft if there is one, else the stored avatar, else a fresh default.
  useEffect(() => {
    if (initialised.current || stored.isPending || userId === null) return;
    if (stored.isError && !draft) return;
    initialised.current = true;
    setConfig(draft?.config ?? savedConfig ?? createDefaultAvatar());
  }, [stored.isPending, stored.isError, userId, draft, savedConfig]);

  // Persist every change locally so closing the app (or being offline) loses nothing.
  const { saveDraft, clearDraft } = draftStore;
  useEffect(() => {
    if (!config || !userId || !initialised.current || !touched.current) return;
    if (savedConfig && configsEqual(config, savedConfig)) clearDraft(userId);
    else saveDraft(userId, config);
  }, [config, savedConfig, userId, saveDraft, clearDraft]);

  const update = useCallback((fn: (current: AvatarConfig) => AvatarConfig) => {
    touched.current = true;
    setNotes([]);
    setConfig((current) => (current ? fn(current) : current));
  }, []);

  const changeType = useCallback((typeId: string) => {
    touched.current = true;
    setConfig((current) => {
      if (!current) return current;
      const result = setCharacterType(current, typeId);
      setNotes(result.notes);
      return result.config;
    });
  }, []);

  const replace = useCallback((next: AvatarConfig) => {
    touched.current = true;
    setNotes([]);
    setConfig(next);
  }, []);

  const clearNotes = useCallback(() => setNotes([]), []);

  const discard = useCallback(() => {
    touched.current = false;
    if (userId) clearDraft(userId);
    setNotes([]);
    setConfig(savedConfig ?? createDefaultAvatar());
  }, [userId, clearDraft, savedConfig]);

  const save = useCallback(async (): Promise<SaveOutcome> => {
    if (!config || !userId) return { ok: false, code: 'not_ready', message: translate('avatar.avatarEditorProvider.avatarReadyYet') };
    setSaving(true);
    try {
      const result = await saveMutation.mutateAsync(config).then(
        (value) => ({ ok: true as const, value }),
        (error: unknown) => ({ ok: false as const, error }),
      );
      if (!result.ok) {
        const e = result.error as { code?: string; message?: string };
        return { ok: false, code: e.code ?? 'unknown', message: e.message ?? translate('avatar.avatarEditorProvider.avatarCouldSaved') };
      }
      clearDraft(userId);
      // The look is safe now. The preview image is a bonus: failure here is silent and non-fatal.
      let thumbnailSaved = false;
      const image = await captureThumbnail(viewRef);
      if (image) {
        const uploaded = await avatarServices.thumbnails.upload({ userId, image });
        if (uploaded.ok) {
          const set = await avatarServices.avatars.setThumbnail({ userId, thumbnailUrl: uploaded.value.publicUrl });
          thumbnailSaved = set.ok;
        }
      }
      void stored.refetch();
      return { ok: true, thumbnailSaved };
    } finally {
      setSaving(false);
    }
  }, [config, userId, saveMutation, clearDraft, stored]);

  const value = useMemo<EditorValue | null>(() => {
    if (!config) return null;
    return {
      config,
      saved: savedConfig,
      loading: false,
      loadError: false,
      retryLoad: () => void stored.refetch(),
      dirty: savedConfig ? !configsEqual(config, savedConfig) : true,
      isNew: savedConfig === null,
      notes,
      update,
      clearNotes,
      changeType,
      replace,
      discard,
      save,
      saving,
      captureRef: viewRef,
      hasDraft: draft !== null,
    };
  }, [config, savedConfig, notes, update, clearNotes, changeType, replace, discard, save, saving, stored, draft]);

  const placeholder = useMemo<EditorValue>(
    () => ({
      config: createDefaultAvatar(),
      saved: null,
      loading: !stored.isError,
      loadError: stored.isError,
      retryLoad: () => void stored.refetch(),
      dirty: false,
      isNew: true,
      notes: [],
      update: () => undefined,
      clearNotes: () => undefined,
      changeType: () => undefined,
      replace: () => undefined,
      discard: () => undefined,
      save: () => Promise.resolve({ ok: false, code: 'not_ready', message: translate('avatar.avatarEditorProvider.avatarReadyYet') } as const),
      saving: false,
      captureRef: viewRef,
      hasDraft: false,
    }),
    [stored],
  );

  return <EditorContext.Provider value={value ?? placeholder}>{children}</EditorContext.Provider>;
}
