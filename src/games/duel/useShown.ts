import { useEffect, useRef, useState } from 'react';

import type { Source } from '@/shared/friends/party';

/** What is being shown, and for how long. */
type Showing = { ms: number };

/**
 * Follows a game, one move at a time: a move that comes in while another is being shown waits for its turn.
 * `start` says how to show an update, or null to show it at once; `end` runs when a move has been shown.
 */
export function useShown<Update, Going extends Showing>(
  source: Source<Update, never>,
  on: { start(next: Update, now: Update): Going | null; end(going: Going, next: Update): void },
) {
  const [update, setUpdate] = useState(() => source.current());
  const [going, setGoing] = useState<(Going & { next: Update }) | null>(null);
  const waiting = useRef<Update[]>([]);
  const busy = useRef(false);

  const show = (next: Update) => {
    if (busy.current) {
      waiting.current.push(next);
      return;
    }
    const begun = on.start(next, update);
    if (!begun) return setUpdate(next);
    busy.current = true;
    setGoing({ ...begun, next });
  };
  const latest = useRef(show);
  useEffect(() => {
    latest.current = show;
  });
  useEffect(() => source.listen((next) => latest.current(next)), [source]);

  useEffect(() => {
    if (!going) return;
    const timer = setTimeout(() => {
      setUpdate(going.next);
      setGoing(null);
      on.end(going, going.next);
    }, going.ms);
    return () => clearTimeout(timer);
    // Only a new move starts the clock; the other values are read when it ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [going]);

  // Once a move has been drawn to its end, the next one that has come in is shown.
  useEffect(() => {
    if (going) return;
    busy.current = false;
    const next = waiting.current.shift();
    if (next) latest.current(next);
  }, [going, update]);

  return { update, going };
}
