import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useText } from '@/shared/i18n';
import { useTheme } from '@/shared/theme';

import { LEVELS } from './levels';
import { isOpen, type Stars } from './progress';

export function StarRow({ count, size }: { count: number; size: number }) {
  const { dark } = useTheme();
  const [on, off] = dark ? ['#FFC93C', '#46574E'] : ['#D99A00', '#C3CFC6'];
  return (
    <Text aria-hidden style={{ fontSize: size, lineHeight: size * 1.3, letterSpacing: 1 }}>
      {[1, 2, 3].map((n) => (
        <Text key={n} style={{ color: n <= count ? on : off }}>
          ★
        </Text>
      ))}
    </Text>
  );
}

export function LevelList({ stars, onPick }: { stars: Stars; onPick(level: number): void }) {
  const t = useText();
  const { colors, display } = useTheme();
  return (
    <View style={styles.grid}>
      {LEVELS.map((_, i) => {
        const level = i + 1;
        const open = isOpen(stars, level);
        const won = stars[i] ?? 0;
        return (
          <View key={level} style={styles.slot}>
            <Pressable
              testID={`level-${level}`}
              role="button"
              aria-label={`${t('stage')} ${level}${won ? `, ${won} ★` : ''}`}
              disabled={!open}
              onPress={() => onPick(level)}
              style={({ pressed }) => [styles.level, { backgroundColor: colors.surface, opacity: open ? (pressed ? 0.7 : 1) : 0.45 }]}>
              <Text style={[styles.number, { color: colors.text, fontFamily: display }]}>{level}</Text>
              <StarRow count={won} size={11} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', margin: -4 },
  slot: { width: '20%', padding: 4 },
  level: { minHeight: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 17, lineHeight: 24 },
});
