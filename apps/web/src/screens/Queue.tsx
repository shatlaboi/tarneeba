import { motion } from 'framer-motion';
import { CardBack } from '../components/Card';
import { Button } from '../components/ui';
import { useT } from '../lib/i18n';
import { leaveQueue, queueWithBots, useOnline } from '../state/online';

export function Queue() {
  const { t, dir } = useT();
  const { waiting, status } = useOnline();
  return (
    <div dir={dir} className="felt flex h-full flex-col items-center justify-center gap-6 px-6 text-center">
      <div dir="ltr" className="relative h-36 w-64" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <motion.div key={i} className="absolute left-1/2 top-0 w-24" animate={{ x: `${-50 + (i - 1.5) * 42}%`, y: i < waiting ? 0 : 14, rotate: (i - 1.5) * 8, opacity: i < waiting ? 1 : 0.3 }}>
            <CardBack className="w-full" />
          </motion.div>
        ))}
      </div>
      <div role="status">
        <h1 className="font-display text-4xl text-gold-light">{t(status === 'on' ? 'findingTable' : 'connecting')}</h1>
        <p className="mt-2 text-ivory/80">{t('waitingCount', { n: Math.max(1, waiting) })}</p>
      </div>
      <div className="grid w-full max-w-sm gap-2.5">
        <Button disabled={status !== 'on'} onClick={() => void queueWithBots()}>{t('startWithBots')}</Button>
        <Button tone="dark" onClick={leaveQueue}>{t('cancel')}</Button>
      </div>
    </div>
  );
}
