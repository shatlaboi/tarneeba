import type { Difficulty, GameConfig } from '@tarneeba/engine';
import { Choice, Toggle } from '../components/ui';
import { useT, type Key } from '../lib/i18n';

/** Rules and bot level, shared by bot games and room settings. */
export function RulesForm({ config, level, onConfig, onLevel, disabled }: {
  config: GameConfig; level: Difficulty; onConfig: (c: GameConfig) => void; onLevel: (l: Difficulty) => void; disabled?: boolean;
}) {
  const { t } = useT();
  const house = (patch: Partial<GameConfig['house']>) => onConfig({ ...config, house: { ...config.house, ...patch } });
  return (
    <div className="grid gap-6">
      <div>
        <Choice label={t('rules')} value={config.mode} disabled={disabled} onChange={(mode) => onConfig({ ...config, mode })}
          options={[{ value: 'classic', label: t('classic') }, { value: 'egyptian', label: t('egyptian') }]} />
        <p className="mt-2 text-sm text-mist">{t(config.mode === 'classic' ? 'classicHint' : 'egyptianHint')}</p>
      </div>
      {config.mode === 'egyptian' && (
        <fieldset className="rounded-xl bg-white/5 px-4 py-2">
          <legend className="sr-only">{t('houseRules')}</legend>
          <Toggle label={t('reentry')} value={config.house.reentry} disabled={disabled} onChange={(reentry) => house({ reentry })} />
          <Toggle label={t('kabootBonus')} value={config.house.kabootBonus} disabled={disabled} onChange={(kabootBonus) => house({ kabootBonus })} />
          <Toggle label={t('dealerKeeps')} value={config.house.dealerKeepsOnRedeal} disabled={disabled} onChange={(dealerKeepsOnRedeal) => house({ dealerKeepsOnRedeal })} />
        </fieldset>
      )}
      <Choice label={t('target')} value={config.target} disabled={disabled} onChange={(target) => onConfig({ ...config, target })} options={([31, 41, 61] as const).map((n) => ({ value: n, label: String(n) }))} />
      <div>
        <Choice label={t('botLevel')} value={level} disabled={disabled} onChange={onLevel} options={(['easy', 'medium', 'hard'] as const).map((l) => ({ value: l, label: t(l) }))} />
        <p className="mt-2 text-sm text-mist">{t(`${level}Hint` as Key)}</p>
      </div>
    </div>
  );
}
