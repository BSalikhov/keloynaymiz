import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useText, type TextKey } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';

import { Board, type Slide } from '../duel/Board';
import { boardColors } from '../duel/look';
import { squareName } from '../duel/mode';
import { PieceView } from './PieceView';
import { PROMOTIONS, type Kind, type Piece, type Promotion, type Side } from './rules';

const NAMES: Record<Kind, TextKey> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export function BoardView(props: {
  pieces: Piece[];
  flipped: boolean;
  slides: Slide[];
  selected: number | null;
  targets: number[];
  last: number[];
  faded: number[];
  /** Where a king stands in check. */
  checked: number | null;
  /** A pawn of this side has reached the end, and the player picks what it becomes. */
  promoting: Side | null;
  onTap(cell: number): void;
  onPromote(kind: Promotion | null): void;
}) {
  const { pieces, flipped, slides, selected, targets, last, faded, checked, promoting, onTap, onPromote } = props;
  const t = useText();
  const { colors } = useTheme();
  const list = (side: string) =>
    pieces
      .filter((p) => p.side === side)
      .map((p) => (p.kind === 'p' ? '' : p.kind.toUpperCase()) + squareName(p.cell))
      .sort()
      .join(',');

  return (
    <Board
      label={`w:${list('w')} b:${list('b')}`}
      pieces={pieces}
      draw={(p) => <PieceView side={p.side} kind={p.kind} />}
      flipped={flipped}
      slides={slides}
      faded={faded}
      onTap={onTap}
      square={(cell, name, piece) => {
        const ink = { color: ((cell >> 3) + cell) % 2 ? boardColors.light : boardColors.dark };
        return {
          label: [name, piece && t(piece.side === 'w' ? 'white' : 'black'), piece && t(NAMES[piece.kind])].filter(Boolean).join(', '),
          marks: (
            <>
              {(last.includes(cell) || cell === selected) && <View style={[styles.tint, { opacity: cell === selected ? 0.6 : 0.35 }]} />}
              {cell === checked && <View testID={`check-${name}`} style={styles.check} />}
              {cell >> 3 === (flipped ? 0 : 7) && (
                <Text aria-hidden style={[styles.file, ink]}>
                  {name[0]}
                </Text>
              )}
              {cell % 8 === (flipped ? 7 : 0) && (
                <Text aria-hidden style={[styles.rank, ink]}>
                  {name[1]}
                </Text>
              )}
              {targets.includes(cell) && <View testID={`target-${name}`} style={piece ? styles.take : styles.target} />}
            </>
          ),
        };
      }}>
      {promoting && (
        <Pressable testID="promote-cancel" aria-label={t('close')} onPress={() => onPromote(null)} style={styles.cover}>
          <View role="dialog" aria-label={t('promoteTo')} style={[styles.dialog, { backgroundColor: colors.surface }]}>
            <Text style={[styles.question, { color: colors.text }]}>{t('promoteTo')}</Text>
            <View style={styles.choices}>
              {PROMOTIONS.map((kind) => (
                <Pressable
                  key={kind}
                  testID={`promote-${kind}`}
                  role="button"
                  aria-label={t(NAMES[kind])}
                  onPress={() => onPromote(kind)}
                  style={({ pressed }) => [styles.choice, { opacity: pressed ? 0.7 : 1 }]}>
                  <PieceView side={promoting} kind={kind} />
                </Pressable>
              ))}
            </View>
          </View>
        </Pressable>
      )}
    </Board>
  );
}

const styles = StyleSheet.create({
  tint: { position: 'absolute', inset: 0, backgroundColor: boardColors.mark },
  check: { position: 'absolute', inset: 0, backgroundColor: '#E5484D' },
  target: { position: 'absolute', inset: '34%', borderRadius: 999, backgroundColor: boardColors.mark, borderWidth: 1, borderColor: boardColors.frame },
  take: { position: 'absolute', inset: 1, borderWidth: 4, borderRadius: 999, borderColor: boardColors.mark },
  file: { position: 'absolute', right: 2, bottom: 0, fontSize: 9, lineHeight: 11, fontWeight: '700', opacity: 0.8 },
  rank: { position: 'absolute', left: 2, top: 1, fontSize: 9, lineHeight: 11, fontWeight: '700', opacity: 0.8 },
  cover: { position: 'absolute', inset: 0, borderRadius: 12, backgroundColor: 'rgba(15, 24, 20, 0.6)', alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '92%', borderRadius: 16, padding: 12, gap: 12 },
  question: { fontSize: 16, lineHeight: 24, textAlign: 'center' },
  choices: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1, aspectRatio: 1, borderRadius: 12, backgroundColor: boardColors.dark },
});
