import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

/** Everyone but the durak has won, so all of them are named. */
export function EndDialog(props: {
  title: string;
  winners: string[];
  loser: string | null;
  /** Null when somebody else decides about another game. */
  onAgain: (() => void) | null;
  exit: { label: string; run(): void };
  onClose(): void;
}) {
  const t = useText();
  const { colors, display, radius } = useTheme();
  return (
    <Modal transparent animationType="fade" visible onRequestClose={props.onClose}>
      <View style={styles.space}>
        <Pressable aria-label={t('close')} testID="close-dialog" style={styles.shade} onPress={props.onClose} />
        <View role="dialog" aria-label={props.title} style={[styles.card, { backgroundColor: colors.background, borderRadius: radius * 1.5 }]}>
          <Text testID="result" role="alert" style={[styles.title, { color: colors.text, fontFamily: display }]}>
            {props.title}
          </Text>
          {props.loser !== null && (
            <View style={[styles.names, { backgroundColor: colors.surface, borderRadius: radius }]}>
              <View style={styles.line}>
                <Body muted>{`🏆 ${t('won')}`}</Body>
                <Body testID="winners" style={styles.name}>
                  {props.winners.join(', ')}
                </Body>
              </View>
              <View style={styles.line}>
                <Body muted>{`🃏 ${t('durak')}`}</Body>
                <Body testID="loser" style={styles.name}>
                  {props.loser}
                </Body>
              </View>
            </View>
          )}
          {props.onAgain ? (
            <Button testID="play-again" label={t('newGame')} onPress={props.onAgain} />
          ) : (
            <Body muted style={styles.wait}>
              {t('waitHost')}
            </Body>
          )}
          <Button quiet testID="change-setup" label={props.exit.label} onPress={props.exit.run} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  space: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  shade: { position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.55)' },
  card: { width: '100%', maxWidth: 360, padding: 20, gap: 12 },
  title: { fontSize: 24, lineHeight: 34, textAlign: 'center' },
  names: { paddingVertical: 10, paddingHorizontal: 14, gap: 6 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  wait: { textAlign: 'center' },
  name: { flexShrink: 1, textAlign: 'right', fontWeight: '600' },
});
