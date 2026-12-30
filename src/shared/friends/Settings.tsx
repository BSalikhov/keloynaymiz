import { useText } from '@/shared/i18n';
import { Choice } from '@/shared/ui';

import type { Picked, Setting } from './party';

/** The settings of a match that matter for this many players. */
export function Settings(props: { settings?: Setting[]; players: number; picked: Picked; onPick(picked: Picked): void }) {
  const { settings = [], players, picked, onPick } = props;
  const t = useText();
  return settings
    .filter((s) => players >= (s.from ?? 0))
    .map((s) => (
      <Choice
        key={s.id}
        name={s.id}
        label={t(s.label)}
        value={picked[s.id]}
        onChange={(value) => onPick({ ...picked, [s.id]: value })}
        options={s.options.map((o) => ({ value: o.value, label: t(o.label) }))}
      />
    ));
}
