import { useRouter } from 'expo-router';

import { useText } from './i18n';
import { IconButton } from './ui';

export function HelpButton({ gameId }: { gameId: string }) {
  const router = useRouter();
  const t = useText();
  return (
    <IconButton
      testID="open-help"
      label={t('help')}
      symbol="?"
      onPress={() => router.navigate({ pathname: '/help/[id]', params: { id: gameId } })}
    />
  );
}
