/**
 * Whether a user must make their 3D avatar before using the app. Everyone has one: a signed-in account (demo mode is never
 * onboarded) whose saved 3D look was read successfully and is empty. A failed or unfinished check never sends anyone there, so
 * a network error cannot trap a user in the creator.
 */
export function needsCreatorOnboarding(input: { signedIn: boolean; status: 'pending' | 'error' | 'success'; hasCreator: boolean }): boolean {
  return input.signedIn && input.status === 'success' && !input.hasCreator;
}
