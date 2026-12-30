import { canVibrate } from '@/shared/feedback';
import { useText } from '@/shared/i18n';
import { useSettings } from '@/shared/settings';
import { Choice, Page, Toggle } from '@/shared/ui';

export default function SettingsScreen() {
  const t = useText();
  const { settings, update } = useSettings();
  return (
    <Page title={t('settings')}>
      <Choice
        name="theme"
        label={t('theme')}
        value={settings.theme}
        onChange={(theme) => update({ theme })}
        options={[
          { value: 'system', label: t('themeSystem') },
          { value: 'light', label: t('themeLight') },
          { value: 'dark', label: t('themeDark') },
        ]}
      />
      <Choice
        name="language"
        label={t('language')}
        value={settings.language}
        onChange={(language) => update({ language })}
        options={[
          { value: 'system', label: t('languageSystem') },
          { value: 'en', label: 'English' },
          { value: 'ru', label: 'Русский' },
          { value: 'uz', label: 'O‘zbekcha' },
        ]}
      />
      <Toggle testID="toggle-sound" label={t('sound')} value={settings.sound} onChange={(sound) => update({ sound })} />
      {canVibrate && (
        <Toggle
          testID="toggle-vibration"
          label={t('vibration')}
          value={settings.vibration}
          onChange={(vibration) => update({ vibration })}
        />
      )}
    </Page>
  );
}
