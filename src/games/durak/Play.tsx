import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useFeedback } from '@/shared/feedback';
import { useText } from '@/shared/i18n';
import { recordStats, remove, save } from '@/shared/storage';
import { useTheme } from '@/shared/theme';
import { Body, Button } from '@/shared/ui';

import { saveKey } from '../types';
import { chooseAction } from './ai';
import { CardBack } from './CardView';
import { Hand } from './Hand';
import { act, legalActions, outcome, suitOf, viewOf, type Action, type Card, type State, type View as Seen } from './rules';
import { GAME_ID, ME, SAVE_VERSION, type Save } from './save';
import { Table } from './Table';

const KEY = saveKey(GAME_ID);
const THINK_MS = 750;
const FAST_MS = 350; // once the person is out
const WRONG_MS = 1500;
const ROUND_MS = 1300; // how long a finished round stays on the table

/** What was on the table when a round ended, before the hands were filled up again. */
type Closing = { view: Seen; taken: boolean; defender: number };

export function Play({ initial, onNewGame }: { initial: Save; onNewGame(): void }) {
  const { level } = initial;
  const t = useText();
  const { colors, display, radius } = useTheme();
  const feedback = useFeedback();

  const [state, setState] = useState(initial.state);
  const [closing, setClosing] = useState<Closing | null>(null);
  const [mine, setMine] = useState(false); // whether the newest card on the table is the person's
  const [asking, setAsking] = useState(false);
  const [either, setEither] = useState<Card | null>(null); // a trump that could beat or be passed on
  const [wrong, setWrong] = useState(0); // counts wrong cards; back to 0 once the message has been read
  // The game itself: taps can come faster than React draws.
  const live = useRef<{ state: State; closing: boolean }>({ state: initial.state, closing: false });

  const play = (action: Action) => {
    const before = live.current.state;
    const next = act(before, action);
    const ended = next.last !== before.last ? next.last : null;
    live.current = { state: next, closing: ended !== null };
    setState(next);
    setMine(before.turn === ME);
    setEither(null);
    setWrong(0);
    if (ended) {
      const seen = viewOf(before, ME);
      const played = 'card' in action ? action.card : null;
      setClosing({
        view: {
          ...seen,
          table: ended.table,
          hand: seen.hand.filter((c) => c !== played),
          counts: seen.counts.map((n, seat) => (played !== null && seat === before.turn ? n - 1 : n)),
        },
        taken: ended.taken,
        defender: ended.defender,
      });
    }

    const end = outcome(next);
    if (end === null) {
      void save(KEY, SAVE_VERSION, { state: next, level });
    } else {
      void remove(KEY);
      void recordStats(GAME_ID, { played: 1, won: end !== ME && end !== 'draw' ? 1 : 0 });
    }
    if (ended) feedback('capture');
    else if ('card' in action) feedback('move');
  };

  const end = closing ? null : outcome(state);
  const over = outcome(state) !== null;
  const myTurn = !closing && !over && state.turn === ME;
  const meOut = !closing && state.deck.length === 0 && state.hands[ME].length === 0 && state.table.length === 0;

  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(() => {
      live.current.closing = false;
      setClosing(null);
      const result = outcome(live.current.state);
      if (result !== null && result !== 'draw') feedback(result === ME ? 'lose' : 'win');
    }, ROUND_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  useEffect(() => {
    if (closing || over || state.turn === ME) return;
    const timer = setTimeout(
      () => play(chooseAction(viewOf(state, state.turn), level, Math.random)),
      meOut ? FAST_MS : THINK_MS,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, closing]);

  useEffect(() => {
    if (!wrong) return;
    const timer = setTimeout(() => setWrong(0), WRONG_MS);
    return () => clearTimeout(timer);
  }, [wrong]);

  const person = (action: Action) => {
    const { state: now, closing: showing } = live.current;
    if (showing || asking || now.turn !== ME) return;
    const wanted = JSON.stringify(action);
    if (legalActions(viewOf(now, ME)).some((a) => JSON.stringify(a) === wanted)) play(action);
  };

  const view = closing?.view ?? viewOf(state, ME);
  const legal = myTurn ? legalActions(view) : [];
  const defending = view.defender === ME;
  // A defender works out alone what fits, so then every card looks the same and can be tapped.
  const playable = myTurn && !defending ? new Set(legal.flatMap((a) => ('card' in a ? [a.card] : []))) : null;

  const tapCard = (card: Card) => {
    if (!myTurn || asking) return;
    const fitting = legal.filter((a) => 'card' in a && a.card === card);
    setEither(fitting.length > 1 ? card : null);
    if (fitting.length === 1) person(fitting[0]);
    else if (!fitting.length) setWrong((n) => n + 1);
  };
  const nameOf = (seat: number) => `${t('computer')} ${seat}`;

  const status = closing
    ? closing.taken
      ? closing.defender === ME
        ? t('youTake')
        : `${nameOf(closing.defender)} ${t('takes')}`
      : t('beaten')
    : meOut
      ? t('youOut')
      : !myTurn
        ? `${nameOf(state.turn)} ${t(state.turn === state.defender ? 'defends' : 'attacks')}…`
        : defending
          ? t(wrong ? 'wrongCard' : 'yourTurn')
          : view.table.length === 0
            ? t('youAttack')
            : t(view.taking ? 'youAdd' : 'youThrow');

  return (
    <View style={styles.area}>
      <View style={styles.row}>
        {view.counts.map((count, seat) => {
          if (seat === ME) return null;
          const gone = view.deckCount === 0 && count === 0 && view.table.length === 0;
          const role = end !== null ? ' ' : gone ? t('outNow') : seat === view.defender ? t('defends') : seat === view.attacker ? t('attacks') : ' ';
          return (
            <View
              key={seat}
              testID={`seat-${seat}`}
              style={[
                styles.seat,
                { backgroundColor: colors.surface, borderRadius: radius, borderColor: !closing && !over && state.turn === seat ? colors.accent : colors.surface },
              ]}>
              <View style={styles.seatCards}>
                <CardBack width={18} />
                <Text testID={`count-${seat}`} style={[styles.count, { color: colors.text, fontFamily: display }]}>
                  {count}
                </Text>
              </View>
              <Body style={styles.name}>{nameOf(seat)}</Body>
              <Body muted style={styles.name}>
                {role}
              </Body>
            </View>
          );
        })}
      </View>

      <Table table={view.table} trumpCard={view.trumpCard} deckCount={view.deckCount} myMove={mine} />

      {end === null ? (
        <Body testID="status" style={styles.status}>
          {status}
        </Body>
      ) : (
        <Text testID="result" role="alert" style={[styles.result, { color: colors.text, fontFamily: display }]}>
          {t(end === 'draw' ? 'draw' : end === ME ? 'youDurak' : 'youWon')}
        </Text>
      )}

      <Hand
        hand={view.hand}
        trump={suitOf(view.trumpCard)}
        playable={playable}
        onPlay={tapCard}
      />

      {asking && !over ? (
        <View style={styles.ask}>
          <Body>{t('newGameAsk')}</Body>
          <View style={styles.row}>
            <Button quiet testID="cancel-new" label={t('keepPlaying')} onPress={() => setAsking(false)} style={styles.half} />
            <Button testID="confirm-new" label={t('startOver')} onPress={onNewGame} style={styles.half} />
          </View>
        </View>
      ) : either !== null && myTurn ? (
        <View style={styles.row}>
          <Button testID="beat-it" label={t('beatIt')} onPress={() => person({ type: 'beat', card: either })} style={styles.half} />
          <Button testID="pass-on" label={t('passOn')} onPress={() => person({ type: 'passOn', card: either })} style={styles.half} />
        </View>
      ) : (
        <View style={styles.row}>
          <Button
            quiet={end === null}
            testID="new-game"
            label={t('newGame')}
            onPress={() => (over ? onNewGame() : setAsking(true))}
            style={styles.half}
          />
          {!over && (
            <Button
              testID={defending ? 'take' : 'done'}
              label={t(defending ? 'take' : 'done')}
              disabled={!legal.some((a) => a.type === 'take' || a.type === 'pass')}
              onPress={() => person({ type: defending ? 'take' : 'pass' })}
              style={styles.half}
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, gap: 10 },
  row: { flexDirection: 'row', gap: 8 },
  half: { flex: 1, paddingHorizontal: 8 },
  seat: { flex: 1, borderWidth: 2, paddingVertical: 6, paddingHorizontal: 2, gap: 2, alignItems: 'center' },
  seatCards: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  count: { fontSize: 16, lineHeight: 24 },
  name: { fontSize: 12, lineHeight: 16, textAlign: 'center' },
  status: { textAlign: 'center', minHeight: 24 },
  result: { fontSize: 22, lineHeight: 32, textAlign: 'center' },
  ask: { gap: 10 },
});
