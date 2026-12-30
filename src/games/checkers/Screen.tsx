import { HelpButton } from '@/shared/HelpButton';
import { useText } from '@/shared/i18n';
import { Page } from '@/shared/ui';

import { GAME_ID } from './save';

export function Screen() {
  const t = useText();
  return (
    <Page title={t('checkers')} right={<HelpButton gameId={GAME_ID} />}>
      {null}
    </Page>
  );
}
