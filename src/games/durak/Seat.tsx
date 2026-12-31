import { StyleSheet, Text, View } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';

import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';
import { Body } from '@/shared/ui';

import { CardBack } from './CardView';
import type { Stance } from './rules';
import { useSpots } from './spots';

/** Attack is the red of the cards' backs, defence the blue-green in their pattern. White reads well on both. */
const PARTS = {
  attacks: { sign: '⚔️', fill: '#B3203F' },
  waits: { sign: '⚔️', fill: null },
  done: { sign: '✓', fill: null },
  defends: { sign: '🛡️', fill: '#1B6C76' },
  takes: { sign: '🛡️', fill: '#1B6C76' },
  outNow: { sign: '✅', fill: null },
} as const;
export type Part = Exclude<Stance, null> | 'outNow';

/** The frame around whoever the game is waiting for. */
const PULSE = {
  animationName: { from: { opacity: 1, transform: [{ scale: 1 }] }, to: { opacity: 0.35, transform: [{ scaleX: 1.03 }, { scaleY: 1.1 }] } },
  animationDuration: 750,
  animationIterationCount: 'infinite' as const,
  animationDirection: 'alternate' as const,
  animationTimingFunction: 'ease-in-out' as const,
};
const POP = {
  animationName: { '0%': { transform: [{ scale: 0 }] }, '70%': { transform: [{ scale: 1.15 }] }, '100%': { transform: [{ scale: 1 }] } },
  animationDuration: 260,
};

/** Another player: cards, name, and the part they have in the round. */
export function Seat(props: { seat: number; name: string; count: number; part: Part | null; waitedFor: boolean; players: number }) {
  const { seat, name, count, part, waitedFor, players } = props;
  const t = useText();
  const spots = useSpots();
  const calm = useReducedMotion();
  const { colors, display, radius } = useTheme();
  const packed = players > 5; // five opponents: smaller still, with room for two lines of name
  const tall = players > 3; // three opponents or more: the name goes under the count
  const { sign, fill } = part ? PARTS[part] : { sign: null, fill: null };
  const ink = fill ? '#FFFFFF' : colors.text;
  const mark = sign && (
    <Text style={[styles.sign, { color: ink }, part === 'waits' && styles.later]}>{sign}</Text>
  );
  return (
    <View style={[styles.place, part === 'takes' && styles.above]}>
      <View
        ref={spots.at(`seat-${seat}`)}
        testID={`seat-${seat}`}
        role="group"
        aria-label={`${name}: ${count}${part ? `, ${t(part)}` : ''}`}
        style={[
          styles.seat,
          tall && styles.tall,
          { backgroundColor: fill ?? colors.surface, borderRadius: radius },
          part === 'waits' && { boxShadow: `inset 0 0 0 1.5px ${colors.accent}` },
        ]}
      >
        <View style={[styles.cards, packed && styles.cardsPacked]}>
          <CardBack width={packed ? 10 : 13} />
          <Text testID={`count-${seat}`} style={[styles.count, { color: ink, fontFamily: display }]}>
            {count}
          </Text>
          {tall && mark}
        </View>
        <Body lines={packed ? 2 : 1} style={[styles.name, packed && styles.namePacked, { color: ink }]}>
          {name}
        </Body>
        {!tall && mark}
      </View>
      {waitedFor && (
        <Animated.View
          testID={`waited-${seat}`}
          style={[styles.frame, { borderRadius: radius + 2, borderColor: fill ?? colors.accent }, !calm && PULSE]}
        />
      )}
      {part === 'takes' && (
        <View style={styles.bubbleSpace}>
          <Animated.View style={[styles.bubble, !calm && POP]}>
            <View style={styles.tip} />
            <Text testID="says" numberOfLines={1} style={[styles.says, { fontFamily: display }]}>
              {t('takesSay')}
            </Text>
          </Animated.View>
        </View>
      )}
    </View>
  );
}

/** The message above this player's cards, in the colour of their own part. */
export function Status({ part, children }: { part: Part | null; children: string }) {
  const { colors } = useTheme();
  const { sign, fill } = part ? PARTS[part] : { sign: null, fill: null };
  return (
    <View style={[styles.status, fill && { backgroundColor: fill }]}>
      {sign && (
        <Text testID="my-part" style={[styles.sign, { color: fill ? '#FFFFFF' : colors.text }, part === 'waits' && styles.later]}>
          {sign}
        </Text>
      )}
      <Body testID="status" style={[styles.message, fill && { color: '#FFFFFF' }]}>
        {children}
      </Body>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { flex: 1 },
  above: { zIndex: 5 },
  seat: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, padding: 4, flexGrow: 1 },
  tall: { flexDirection: 'column', gap: 0 },
  cards: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardsPacked: { gap: 3 },
  count: { fontSize: 14, lineHeight: 20 },
  name: { flexShrink: 1, fontSize: 12, lineHeight: 15, textAlign: 'center' },
  namePacked: { fontSize: 10, lineHeight: 12 },
  sign: { fontSize: 11, lineHeight: 16 },
  later: { opacity: 0.75 },
  frame: { position: 'absolute', inset: -3, borderWidth: 2, pointerEvents: 'none' },
  // Wider than the seat, so that the word fits under a narrow one.
  bubbleSpace: { position: 'absolute', top: '100%', left: -14, right: -14, alignItems: 'center', paddingTop: 7, pointerEvents: 'none' },
  bubble: { backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 3, transformOrigin: 'top', boxShadow: '0 3px 8px rgba(0,0,0,0.4)' },
  tip: { position: 'absolute', top: -4, left: '50%', marginLeft: -5, width: 10, height: 10, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
  says: { color: '#0F4B53', fontSize: 12, lineHeight: 17, textAlign: 'center' },
  status: { alignSelf: 'center', maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 10, paddingHorizontal: 9 },
  message: { flexShrink: 1, textAlign: 'center', fontSize: 12, lineHeight: 16 },
});
