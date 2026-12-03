/**
 * Horloge figée pour les tests qui dépendent de `Date.now()`
 * (calcul d'`expiresAt` et de `isExpired` dans FilesService).
 *
 * Toujours assorti d'un `afterEach(() => jest.useRealTimers())` dans le spec.
 */
export function useFrozenClock(iso: string): void {
  jest.useFakeTimers({ now: new Date(iso) });
}
