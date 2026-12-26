import { Button, Page } from '../components/ui';
import { useT } from '../lib/i18n';
import { startLocal } from '../state/local';
import { go } from '../state/nav';
import { useSettings } from '../state/settings';
import { RulesForm } from './RulesForm';

export function BotSetup() {
  const { t } = useT();
  const { botGame, set } = useSettings();
  return (
    <Page title={t('playBots')} onBack={() => go('home')} footer={<Button icon="cards" className="w-full text-[17px]" onClick={() => startLocal(botGame.config, botGame.level)}>{t('deal')}</Button>}>
      <RulesForm config={botGame.config} level={botGame.level} onConfig={(config) => set({ botGame: { ...botGame, config } })} onLevel={(level) => set({ botGame: { ...botGame, level } })} />
    </Page>
  );
}
