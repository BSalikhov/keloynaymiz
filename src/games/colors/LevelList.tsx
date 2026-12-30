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
  const { colors, dark, display } = useTheme();
  const edge = (next: boolean) => (next ? (dark ? '#B4465C' : '#6E0F25') : dark ? '#0A120E' : '#C2CFC5');
  return (
    <View style={styles.grid}>
      {LEVELS.map((_, i) => {
        const level = i + 1;
        const open = isOpen(stars, level);
        const won = stars[i] ?? 0;
        const next = open && won === 0; // the one to play now
        return (
          <View key={level} style={styles.slot}>
            <Pressable
              testID={`level-${level}`}
              role="button"
              aria-label={`${t('stage')} ${level}${won ? `, ${won} ★` : ''}`}
              disabled={!open}
              onPress={() => onPick(level)}
              style={({ pressed }) => [
                styles.level,
                {
                  backgroundColor: next ? colors.accent : colors.surface,
                  opacity: open ? 1 : 0.45,
                  transform: [{ translateY: pressed ? 3 : 0 }],
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,${dark ? 0.14 : 0.8}), 0 ${pressed ? 1 : 4}px 0 ${edge(next)}`,
                },
              ]}>
              <Text style={[styles.number, { color: next ? colors.onAccent : colors.text, fontFamily: display }]}>{level}</Text>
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
  slot: { width: '20%', padding: 4, paddingBottom: 8 },
  level: { minHeight: 60, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  number: { fontSize: 17, lineHeight: 24 },
});
