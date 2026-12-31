import { useEffect, type ComponentType, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useText, type TextKey } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Button, IconButton } from '@/shared/ui';

import type { AnyGame, Names, Votes } from './party';
import { useInvited, useSetInvited } from './useInvited';

/** A game that a group can play, as the screens need it. */
export type GroupGame = { title: TextKey; Icon: ComponentType; party: AnyGame };

/** Shows the title and the help of a game in the header. */
export type Frame = (props: { game?: GroupGame; children: ReactNode }) => ReactNode;

export function useNameOf(names: Names) {
  const t = useText();
  const short = names.length > 4; // five names leave little room
  return (seat: number) => names[seat] ?? (short ? `🤖 ${seat}` : `${t('computer')} ${seat}`);
}

/** Keeps the code in the page's address while the group is there. */
export function useAddress(code: string | undefined) {
  const invited = useInvited();
  const setInvited = useSetInvited();
  useEffect(() => {
    if (code && code !== invited) setInvited(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
}

export const Scroll = ({ children }: { children: ReactNode }) => (
  <ScrollView contentContainerStyle={styles.scroll}>{children}</ScrollView>
);

export function Heading({ children }: { children: ReactNode }) {
  const { colors, display } = useTheme();
  return (
    <Text role="heading" style={[styles.heading, { color: colors.text, fontFamily: display }]}>
      {children}
    </Text>
  );
}

/** Everyone who is connected. */
export function People({ names, away = [], onRemove }: { names: Names; away?: number[]; onRemove?(index: number): void }) {
  const t = useText();
  const { colors } = useTheme();
  return (
    <View testID="people" style={styles.people}>
      <Body muted>{t('connected')}</Body>
      {names.map((name, i) => (
        <View key={i} style={[styles.person, { backgroundColor: colors.surface }]}>
          <View style={styles.name}>
            <Body testID={`person-${i}`}>{name}</Body>
            {away.includes(i) && (
              <Body muted testID={`away-${i}`}>
                {t('away')}
              </Body>
            )}
          </View>
          {onRemove && i > 0 && (
            <IconButton testID={`remove-${i}`} label={`${t('removePlayer')}: ${name}`} symbol="×" onPress={() => onRemove(i)} />
          )}
        </View>
      ))}
    </View>
  );
}

export function CallBack({ onAllow }: { onAllow(): void }) {
  const t = useText();
  return (
    <>
      <Body muted>{t('callBackWhy')}</Body>
      <Button quiet testID="call-back" label={t('callBackAllow')} onPress={onAllow} />
    </>
  );
}

/** Who plays, for those who do not. */
export function NowPlaying({ names }: { names: Names }) {
  const t = useText();
  const nameOf = useNameOf(names);
  return <Body testID="now-playing">{t('nowPlaying').replace('{names}', names.map((_, seat) => nameOf(seat)).join(', '))}</Body>;
}

/** Who wants another game: before a yes, those who are ready; after it, those still to answer. */
export function votesText(t: ReturnType<typeof useText>, votes: Votes | null) {
  const names = (votes?.asked ? votes.waiting : votes?.ready) ?? [];
  return {
    asked: !!votes?.asked,
    status: names.length ? t(votes?.asked ? 'waitingFor' : 'readyAgain').replace('{name}', names.join(', ')) : null,
  };
}

/** Covers a game that cannot go on. */
export function Pause({ children }: { children: ReactNode }) {
  const { colors, dark } = useTheme();
  return (
    <ScrollView
      style={[styles.pause, { backgroundColor: dark ? 'rgba(15,24,20,0.94)' : 'rgba(233,239,232,0.94)' }]}
      contentContainerStyle={styles.pauseBody}
    >
      <View style={[styles.pauseCard, { borderColor: colors.accent, backgroundColor: colors.background }]}>{children}</View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: 12, paddingBottom: 24 },
  heading: { fontSize: 16, lineHeight: 24 },
  people: { gap: 8 },
  person: {
    minHeight: 52,
    borderRadius: 16,
    paddingLeft: 16,
    paddingRight: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  name: { flexShrink: 1, paddingVertical: 6 },
  pause: { flex: 1, borderRadius: 16 },
  pauseBody: { flexGrow: 1, justifyContent: 'center' },
  pauseCard: { gap: 12, padding: 16, borderWidth: 2, borderRadius: 20 },
});
