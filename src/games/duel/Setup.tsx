import { useState } from 'react';

import { useText, type TextKey } from '@/shared/i18n';
import { Button, Choice } from '@/shared/ui';

import type { Level, Mode, Side } from './mode';

export function Setup(props: { sideLabel: TextKey; onStart(mode: Mode): void; onFriends: (() => void) | null }) {
  const { sideLabel, onStart, onFriends } = props;
  const t = useText();
  const [kind, setKind] = useState<Mode['kind']>('computer');
  const [level, setLevel] = useState<Level>('easy');
  const [human, setHuman] = useState<Side>('w');
  return (
    <>
      <Choice
        name="mode"
        label={t('opponent')}
        value={kind}
        onChange={(v) => setKind(v)}
        options={[
          { value: 'computer', label: t('computer') },
          { value: 'friend', label: t('friend') },
        ]}
      />
      {kind === 'computer' && (
        <>
          <Choice
            name="level"
            label={t('level')}
            value={level}
            onChange={(v) => setLevel(v)}
            options={[
              { value: 'easy', label: t('easy') },
              { value: 'medium', label: t('medium') },
              { value: 'hard', label: t('hard') },
            ]}
          />
          <Choice
            name="side"
            label={t(sideLabel)}
            value={human}
            onChange={(v) => setHuman(v)}
            options={[
              { value: 'w', label: t('white') },
              { value: 'b', label: t('black') },
            ]}
          />
        </>
      )}
      <Button
        testID="start"
        label={t('start')}
        onPress={() => onStart(kind === 'friend' ? { kind } : { kind, level, human })}
      />
      {onFriends && <Button quiet testID="friends" label={t('friendsPlay')} onPress={onFriends} />}
    </>
  );
}
