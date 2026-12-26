import type { RoomSettings } from '@tarneeba/protocol';
import { Choice, Toggle } from '../components/ui';
import { useT } from '../lib/i18n';
import { RulesForm } from './RulesForm';

export function RoomRules({ value, onChange, disabled }: { value: RoomSettings; onChange: (s: RoomSettings) => void; disabled?: boolean }) {
  const { t } = useT();
  return (
    <div className="grid gap-6">
      <RulesForm config={value.config} level={value.botLevel} disabled={disabled} onConfig={(config) => onChange({ ...value, config })} onLevel={(botLevel) => onChange({ ...value, botLevel })} />
      <Choice label={t('turnTime')} value={value.turnSeconds} disabled={disabled} onChange={(turnSeconds) => onChange({ ...value, turnSeconds })} options={([15, 20, 30, 60] as const).map((n) => ({ value: n, label: t('seconds', { n }) }))} />
      <Toggle label={t('allowReactions')} value={value.reactions} disabled={disabled} onChange={(reactions) => onChange({ ...value, reactions })} />
    </div>
  );
}
