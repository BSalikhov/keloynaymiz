import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Button, Field } from '@/shared/ui';

import { codeIn, linkTo, shown, type GuestLine, type HostLine } from './online';

type Line = HostLine | GuestLine;
type GameId = 'durak' | 'checkers' | 'chess';

/** What the line to the server is waiting for. */
export function LineState({ line }: { line: Line }) {
  const t = useText();
  const trouble = line.trouble();
  return (
    <Body testID="line-state">
      {t(trouble === 'offline' ? 'noInternet' : trouble === 'server' ? 'noServer' : line.open ? 'hostAway' : 'connecting')}
    </Body>
  );
}

/** The code of the game and a way to send it. `again` is for a friend who has been in it already. */
export function Invite({ gameId, code, quiet, again }: { gameId: string; code: string; quiet?: boolean; again?: boolean }) {
  const t = useText();
  const { colors, display } = useTheme();
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const link = linkTo(gameId, code);
  const send = () => {
    const text = t('inviteText').replace('{game}', t(gameId as GameId)).replace('{link}', link).replace('{code}', shown(code));
    if (navigator.share) return void navigator.share({ text }).catch(() => {}); // closing the list of apps is no error
    const copy = navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard'));
    copy.then(
      () => setCopied('yes'),
      () => setCopied('no'),
    );
  };
  return (
    <>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Body muted>{t('gameCode')}</Body>
        <Body testID="room-code" style={[styles.code, { fontFamily: display }]}>
          {shown(code)}
        </Body>
      </View>
      {copied === 'no' ? (
        <Field testID="room-link" label={t('copyLink')} value={link} tall />
      ) : (
        <Button testID="send-link" quiet={quiet} label={t(copied ? 'linkCopied' : 'sendLink')} onPress={send} />
      )}
      {!again && <Body muted>{t('codeHint')}</Body>}
    </>
  );
}

export function EnterCode({ onCode, onCancel }: { onCode(code: string): void; onCancel(): void }) {
  const t = useText();
  const [text, setText] = useState('');
  const code = codeIn(text);
  return (
    <>
      <Field testID="room-code" label={t('enterCode')} value={text} onChange={setText} digits />
      <Button testID="use-room-code" label={t('joinGame')} disabled={!code} onPress={() => code && onCode(code)} />
      <Button quiet testID="cancel-join" label={t('back')} onPress={onCancel} />
    </>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16, padding: 16, alignItems: 'center', gap: 4 },
  code: { fontSize: 24, lineHeight: 36 },
});
