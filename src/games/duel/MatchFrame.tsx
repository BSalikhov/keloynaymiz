import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Again, BoardProps } from '@/shared/friends/party';
import { useText, type TextKey } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

import type { Side } from './mode';

/** What a board game needs to show one player's view. With `shared`, two people use this phone. */
export type MatchProps<Update, Move> = Omit<BoardProps<Update, Move>, 'nameOf' | 'again' | 'dealt'> & {
  /** Without it, there is only one button at the end. */
  again?: Again;
  shared?: boolean;
  /** Shown while the other side is to move. */
  waitText: string;
};

/** `mine` is null when both players look at this phone. */
export function resultText(end: Side | 'draw', mine: Side | null): TextKey {
  if (end === 'draw') return 'draw';
  if (mine === null) return end === 'w' ? 'whiteWon' : 'blackWon';
  return end === mine ? 'youWon' : 'youLost';
}

/** The board in the middle, what goes on above it, and the buttons below. */
export function MatchFrame(
  props: Pick<MatchProps<unknown, unknown>, 'quit' | 'again' | 'exit' | 'pause'> & {
    status: string;
    /** How the game ended, once it has. */
    ended: { text: string; why?: string } | null;
    /** `asking`: a question is open below the board, so nobody moves. */
    board(asking: boolean): ReactNode;
  },
) {
  const { quit, again, exit, pause, status, ended, board } = props;
  const t = useText();
  const { colors, display } = useTheme();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <View style={styles.game}>
        <View style={styles.above}>
          {!ended ? (
            <Body testID="status">{status}</Body>
          ) : (
            <View role="alert" style={styles.ended}>
              <Text testID="result" style={[styles.result, { color: colors.text, fontFamily: display }]}>
                {ended.text}
              </Text>
              {ended.why && <Body testID="why">{ended.why}</Body>}
            </View>
          )}
        </View>
        {board(asking)}
        <View style={styles.below}>
          {asking && !ended ? (
            <>
              <Body testID="quit-question">{quit.question}</Body>
              <View style={styles.row}>
                <Button quiet testID="cancel-new" label={t('keepPlaying')} onPress={() => setAsking(false)} style={styles.share} />
                <Button testID="confirm-new" label={quit.confirm} onPress={quit.run} style={styles.share} />
              </View>
            </>
          ) : (
            <>
              {ended && again?.status && (
                <Body muted testID="again-status" style={styles.wait}>
                  {again.status}
                </Body>
              )}
              <View style={styles.row}>
                <Button
                  quiet={!ended || again !== undefined}
                  testID="new-game"
                  label={ended ? exit.label : quit.label}
                  onPress={() => (ended ? exit.run() : setAsking(true))}
                  style={styles.half}
                />
                {ended && again && !again.asked && (
                  <Button testID="play-again" label={t('playAgain')} onPress={again.ask} style={styles.half} />
                )}
                {ended && again?.asked && again.now && (
                  <Button testID="start-now" label={t('startNow')} onPress={again.now} style={styles.half} />
                )}
              </View>
            </>
          )}
        </View>
      </View>
      {pause && !ended && <View style={styles.pause}>{pause}</View>}
    </>
  );
}

/** How far the board reaches into the page's side margins of 16. */
const WIDER = 12;

const styles = StyleSheet.create({
  game: { flex: 1, marginHorizontal: -WIDER },
  // The board sits between two equal parts. Their least heights hold the most they ever show, so it never moves.
  above: { flex: 1, minHeight: 40, paddingHorizontal: WIDER, paddingBottom: 8, alignItems: 'center', justifyContent: 'flex-end' },
  below: { flex: 1, minHeight: 120, paddingHorizontal: WIDER, paddingTop: 12, gap: 12, justifyContent: 'flex-end' },
  ended: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  result: { fontSize: 22, lineHeight: 32 },
  row: { flexDirection: 'row', gap: 12 },
  wait: { textAlign: 'center' },
  pause: { position: 'absolute', inset: 0, zIndex: 100 },
  half: { flex: 1, paddingHorizontal: 8 },
  // The longer label gets more room, so that both stay on one line on a small phone.
  share: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: 6 },
});
