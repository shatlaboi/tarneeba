import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { useT } from '../lib/i18n';
import { sfx } from '../lib/sound';
import { Icon, type IconName } from './Icon';

type Tone = 'gold' | 'dark' | 'plain' | 'danger';
const TONES: Record<Tone, string> = {
  gold: 'gold-face font-semibold',
  dark: 'plate text-ivory font-medium',
  plain: 'text-gold-light font-medium hover:bg-white/5',
  danger: 'bg-garnet text-white font-medium',
};

export function Button({ tone = 'gold', icon, className = '', children, onClick, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; icon?: IconName }) {
  return (
    <button
      type="button"
      {...rest}
      onClick={(e) => {
        sfx.pop();
        onClick?.(e);
      }}
      className={`flex min-h-12 items-center justify-center gap-2.5 rounded-xl px-5 text-[15px] leading-tight transition active:scale-[.97] disabled:opacity-40 disabled:active:scale-100 ${TONES[tone]} ${className}`}
    >
      {icon && <Icon name={icon} size={20} />}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, className = '', size = 22, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; size?: number }) {
  return (
    <button type="button" aria-label={label} title={label} {...rest} className={`grid size-11 shrink-0 place-items-center rounded-full text-gold-light transition active:scale-90 ${className}`}>
      <Icon name={icon} size={size} />
    </button>
  );
}

/** One choice out of a few. */
export function Choice<V extends string | number>({ label, value, options, onChange, disabled }: {
  label: string; value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; disabled?: boolean;
}) {
  const id = useId();
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend id={id} className="mb-2 text-sm text-mist">{label}</legend>
      <div role="radiogroup" aria-labelledby={id} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-black/35 p-1">
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => { sfx.pop(); onChange(o.value); }}
            className={`min-h-11 rounded-lg px-2 text-[15px] transition ${o.value === value ? 'gold-face font-semibold' : 'text-ivory/80'}`}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Toggle({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={value} disabled={disabled} onClick={() => { onChange(!value); sfx.pop(); }} className="flex min-h-13 w-full items-center justify-between gap-4 py-2 text-start disabled:opacity-60">
      <span>
        <span className="block text-[15px]">{label}</span>
        {hint && <span className="block text-[13px] text-mist">{hint}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${value ? 'bg-gold' : 'bg-white/15'}`}>
        <span className={`absolute top-1 size-5 rounded-full bg-ivory shadow transition-all ${value ? 'start-6' : 'start-1'}`} />
      </span>
    </button>
  );
}

/** A panel that rises from the bottom on phones and sits in the middle on larger screens. */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose?: () => void; title?: string; children: ReactNode; wide?: boolean }) {
  const { t, dir } = useT();
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current?.();
      if (e.key !== 'Tab' || !box.current) return;
      const stops = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled), input, a[href]')];
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === edge || !box.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
      }
    };
    addEventListener('keydown', onKey);
    return () => {
      removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div dir={dir} className="fixed inset-0 z-[300] flex items-end justify-center bg-black/65 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onPointerDown={(e) => e.target === e.currentTarget && onClose?.()}>
          <motion.div ref={box} role="dialog" aria-modal aria-label={title} tabIndex={-1}
            className={`plate max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl px-5 pt-4 pb-[max(20px,env(safe-area-inset-bottom))] outline-none sm:rounded-3xl ${wide ? 'sm:max-w-xl' : 'sm:max-w-md'}`}
            initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} transition={{ type: 'spring', damping: 30, stiffness: 380 }}>
            {title && (
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl text-gold-light">{title}</h2>
                {onClose && <IconButton icon="close" label={t('close')} onClick={onClose} className="-me-2" />}
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Standard frame for every screen that is not the table. */
export function Page({ title, onBack, children, footer }: { title: string; onBack: () => void; children: ReactNode; footer?: ReactNode }) {
  const { t, dir } = useT();
  return (
    <div dir={dir} className="flex h-full flex-col bg-coal">
      <header className="safe-x border-b border-gold/20 bg-soot pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-2">
          <IconButton icon="back" label={t('back')} onClick={onBack} className="-ms-2" />
          <h1 className="font-display text-[26px] text-gold-light">{title}</h1>
        </div>
      </header>
      <main className="safe-x min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto max-w-2xl py-6">{children}</div>
      </main>
      {footer && (
        <footer className="safe-x border-t border-gold/20 bg-soot pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto max-w-2xl py-4">{footer}</div>
        </footer>
      )}
    </div>
  );
}
