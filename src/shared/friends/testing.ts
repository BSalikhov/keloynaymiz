import { Guest } from './guest';
import type { Group } from './group';
import type { AnyRules } from './party';
import type { Wire } from './wire';

/** Two ends of a line that copies messages, as a real one would. `sent` keeps what the first end has said. */
export function pair(comesBack = false) {
  const end = (): Wire => ({ send: () => {}, close: () => {}, onMessage: () => {}, onOnline: () => {}, comesBack });
  const [a, b] = [end(), end()];
  const sent: string[] = [];
  let open = true;
  const join = (from: Wire, to: Wire) => {
    from.send = (m) => {
      if (!open) return;
      if (from === a) sent.push(JSON.stringify(m));
      to.onMessage(JSON.parse(JSON.stringify(m)));
    };
    from.close = () => {
      if (!open) return;
      open = false;
      to.onOnline(false);
    };
  };
  join(a, b);
  join(b, a);
  return { a, b, sent };
}

export const finder =
  (...games: AnyRules[]) =>
  (id: string) =>
    games.find((g) => g.id === id);

/** A friend's phone comes to the group. `theirs` is its end of the line, `wire` the host's. */
export function join(group: Group, games: AnyRules[], id: string, name: string, comesBack = false) {
  const { a, b, sent } = pair(comesBack);
  group.welcome(a);
  return { guest: new Guest(finder(...games), b, { id, name }), wire: a, theirs: b, sent };
}
