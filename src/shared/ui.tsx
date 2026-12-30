import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useText } from './i18n';
import { useTheme } from './theme';

const MAX_WIDTH = 480;

export function useGoBack() {
  const router = useRouter();
  return () => (router.canGoBack() ? router.back() : router.replace('/'));
}

/** The app's name in its own colors. White needs something dark behind it. */
export function AppName() {
  const theme = useTheme();
  return (
    <Text testID="app-name" style={[styles.appName, !theme.dark && styles.appNamePlate]}>
      Zerik<Text style={styles.appNameEnd}>ma</Text>
    </Text>
  );
}

/** A page: header with an optional back button, then content. `scroll` off for games. */
export function Page(props: { title: ReactNode; right?: ReactNode; back?: boolean; scroll?: boolean; children: ReactNode }) {
  const { title, right, back = true, scroll = true, children } = props;
  const theme = useTheme();
  const t = useText();
  const insets = useSafeAreaInsets();
  const goBack = useGoBack();
  const body = <View style={[styles.body, !scroll && styles.fill]}>{children}</View>;
  return (
    <View
      testID="screen"
      style={[styles.fill, { backgroundColor: theme.colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        {back && <IconButton testID="go-back" label={t('back')} symbol="‹" onPress={goBack} />}
        <Text
          role="heading"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.title, { color: theme.colors.text, fontFamily: theme.display }, !back && styles.titleLarge]}>
          {title}
        </Text>
        {right}
      </View>
      {scroll ? <ScrollView contentContainerStyle={styles.scroll}>{body}</ScrollView> : body}
    </View>
  );
}

export function IconButton(props: { testID: string; label: string; symbol: string; onPress(): void }) {
  const theme = useTheme();
  return (
    <Pressable
      testID={props.testID}
      role="button"
      aria-label={props.label}
      onPress={props.onPress}
      style={({ pressed }) => [styles.icon, { backgroundColor: theme.colors.surface, opacity: pressed ? 0.6 : 1 }]}>
      <Text aria-hidden style={[styles.iconText, { color: theme.colors.text }]}>
        {props.symbol}
      </Text>
    </Pressable>
  );
}

export function Button(props: { testID: string; label: string; onPress(): void; quiet?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={props.testID}
      role="button"
      disabled={props.disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: props.quiet ? colors.surface : colors.accent, opacity: props.disabled ? 0.4 : pressed ? 0.7 : 1 },
        props.style,
      ]}>
      <Text style={[styles.buttonText, { color: props.quiet ? colors.text : colors.onAccent }]}>{props.label}</Text>
    </Pressable>
  );
}

export function Body(props: { children: ReactNode; muted?: boolean; style?: StyleProp<TextStyle>; testID?: string; lines?: number }) {
  const { children, muted, style, testID, lines } = props;
  const { colors } = useTheme();
  return (
    <Text testID={testID} numberOfLines={lines} style={[styles.text, { color: muted ? colors.muted : colors.text }, style]}>
      {children}
    </Text>
  );
}

export function Field(props: { testID: string; label: string; value: string; onChange?(value: string): void; maxLength?: number; tall?: boolean; digits?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.group}>
      <Body muted>{props.label}</Body>
      <TextInput
        testID={props.testID}
        aria-label={props.label}
        value={props.value}
        onChangeText={props.onChange}
        readOnly={!props.onChange}
        maxLength={props.maxLength}
        multiline={props.tall}
        inputMode={props.digits ? 'numeric' : undefined}
        autoCorrect={false}
        style={[styles.field, props.tall && styles.fieldTall, { color: colors.text, backgroundColor: colors.surface }]}
      />
    </View>
  );
}

/** Pick one of a few values. Test ids are `<name>-<value>`. */
export function Choice<T extends string>(props: {
  name: string;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange(value: T): void;
}) {
  const { colors } = useTheme();
  const inPairs = props.options.length > 3 && props.options.some((o) => o.label.length > 2);
  return (
    <View style={styles.group}>
      <Body muted>{props.label}</Body>
      <View role="radiogroup" aria-label={props.label} style={[styles.choices, { backgroundColor: colors.surface }]}>
        {props.options.map((o) => {
          const on = o.value === props.value;
          return (
            <Pressable
              key={o.value}
              testID={`${props.name}-${o.value}`}
              role="radio"
              aria-checked={on}
              onPress={() => props.onChange(o.value)}
              style={[styles.choice, inPairs && styles.choiceInPairs, on && { backgroundColor: colors.accent }]}>
              <Text style={[styles.choiceText, { color: on ? colors.onAccent : colors.text }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Toggle(props: { testID: string; label: string; value: boolean; onChange(value: boolean): void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      testID={props.testID}
      role="switch"
      aria-checked={props.value}
      aria-label={props.label}
      onPress={() => props.onChange(!props.value)}
      style={[styles.toggle, { backgroundColor: colors.surface }]}>
      <Body>{props.label}</Body>
      <View style={[styles.track, { backgroundColor: props.value ? colors.accent : colors.muted }]}>
        <View style={[styles.knob, { backgroundColor: colors.surface }, props.value && styles.knobOn]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1 },
  body: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', padding: 16, gap: 16 },
  header: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  title: { flex: 1, fontSize: 20, lineHeight: 28 },
  titleLarge: { fontSize: 28, lineHeight: 40 },
  appName: { color: '#FFFFFF' },
  appNamePlate: { backgroundColor: '#14231C', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 2 },
  appNameEnd: { color: '#5BD08F' },
  icon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 24, lineHeight: 28 },
  button: { minHeight: 48, borderRadius: 16, paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
  text: { fontSize: 16, lineHeight: 24 },
  group: { gap: 8 },
  field: { minHeight: 48, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16 },
  fieldTall: { minHeight: 76, fontSize: 16, textAlignVertical: 'top' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', borderRadius: 16, padding: 4, gap: 4 },
  choice: { flex: 1, minHeight: 44, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  choiceInPairs: { flexBasis: '45%' },
  choiceText: { fontSize: 15, fontWeight: '500', textAlign: 'center' },
  toggle: { minHeight: 56, borderRadius: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  track: { width: 48, height: 28, borderRadius: 14, padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11 },
  knobOn: { marginLeft: 20 },
});
