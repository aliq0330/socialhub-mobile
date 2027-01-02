import type { ServiceError, ServiceResult } from '@/shared/utils';

/** TanStack Query expects thrown errors; this keeps the stable service error code on them. */
export class ServiceFailure extends Error {
  readonly code: string;
  constructor(error: ServiceError) {
    super(error.message);
    this.name = 'ServiceFailure'; // i18n-ignore: error class name, never shown
    this.code = error.code;
  }
}

export async function unwrap<T>(promise: Promise<ServiceResult<T>>): Promise<T> {
  const result = await promise;
  if (!result.ok) throw new ServiceFailure(result.error);
  return result.value;
}

export const accountKeys = {
  all: ['account'] as const,
  profile: (userId: string) => ['account', 'profile', userId] as const,
  profileByUsername: (username: string) => ['account', 'profile-by-username', username] as const,
  card: (username: string) => ['account', 'card', username] as const,
  settings: (userId: string) => ['account', 'settings', userId] as const,
  privacy: (userId: string) => ['account', 'privacy', userId] as const,
  stats: (userId: string) => ['account', 'stats', userId] as const,
};
