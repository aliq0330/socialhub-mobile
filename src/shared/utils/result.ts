/**
 * Result type for service calls. Services return failures as values (with a stable
 * `code` the UI can switch on) instead of throwing, so screens never need try/catch
 * around expected errors such as "wrong password" or "no network".
 */
export interface ServiceError {
  /** Stable machine-readable code, e.g. `invalid_credentials`, `network`. */
  code: string;
  /** Short message that is safe to show to the user. */
  message: string;
}

export type ServiceResult<T> = { ok: true; value: T } | { ok: false; error: ServiceError };

export function ok<T>(value: T): ServiceResult<T> {
  return { ok: true, value };
}

export function fail<T = never>(code: string, message: string): ServiceResult<T> {
  return { ok: false, error: { code, message } };
}
