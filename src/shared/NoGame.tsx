import { useRouter } from 'expo-router';

import { useText } from './i18n';
import { Body, Button, Page } from './ui';

export function NoGame() {
  const router = useRouter();
  const t = useText();
  return (
    <Page title={t('appName')} back={false}>
      <Body>{t('gameNotFound')}</Body>
      <Button testID="go-home" label={t('home')} onPress={() => router.replace('/')} />
    </Page>
  );
}
