import { useEffect } from 'react';

/** Keeps the screen on, where the browser allows it; a locked phone drops its friends. */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || typeof navigator === 'undefined' || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null;
    let wanted = true;
    const hold = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock.request('screen').then(
        (held) => {
          if (wanted) lock = held;
          else void held.release();
        },
        () => {},
      );
    };
    hold();
    document.addEventListener('visibilitychange', hold); // the browser lets go when the app is hidden
    return () => {
      wanted = false;
      document.removeEventListener('visibilitychange', hold);
      void lock?.release();
    };
  }, [on]);
}
