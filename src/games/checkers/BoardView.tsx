import { StyleSheet, View } from 'react-native';

import { useText } from '@/shared/i18n';

import { Board, type Slide } from '../duel/Board';
import { boardColors } from '../duel/look';
import { squareName } from '../duel/mode';
import { PieceView } from './PieceView';
import type { Piece } from './rules';

export function BoardView(props: {
  pieces: Piece[];
  flipped: boolean;
  slide: Slide | null;
  selected: number | null;
  targets: number[];
  must: number[];
  last: number[];
  faded: number[];
  onTap(cell: number): void;
}) {
  const { pieces, flipped, slide, selected, targets, must, last, faded, onTap } = props;
  const t = useText();
  const list = (side: string) =>
    pieces
      .filter((p) => p.side === side)
      .map((p) => (p.king ? 'K' : '') + squareName(p.cell))
      .join(',');

  return (
    <Board
      label={`w:${list('w')} b:${list('b')}`}
      pieces={pieces}
      draw={(p) => <PieceView side={p.side} king={p.king} />}
      flipped={flipped}
      slides={slide ? [slide] : []}
      faded={faded}
      onTap={onTap}
      square={(cell, name, piece) =>
        ((cell >> 3) + cell) % 2 === 0
          ? null
          : {
              label: piece ? `${name}, ${t(piece.side === 'w' ? 'white' : 'black')}` : name,
              marks: (
                <>
                  {(last.includes(cell) || cell === selected) && (
                    <View style={[styles.tint, { opacity: cell === selected ? 0.55 : 0.22 }]} />
                  )}
                  {must.includes(cell) && <View testID={`must-${name}`} style={styles.must} />}
                  {targets.includes(cell) && <View testID={`target-${name}`} style={styles.target} />}
                </>
              ),
            }
      }
    />
  );
}

const styles = StyleSheet.create({
  tint: { position: 'absolute', inset: 0, backgroundColor: boardColors.mark },
  must: { position: 'absolute', inset: 1, borderWidth: 3, borderRadius: 999, borderColor: boardColors.mark },
  target: { position: 'absolute', inset: '35%', borderRadius: 999, backgroundColor: boardColors.mark },
});
