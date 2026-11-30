import { motion } from 'framer-motion';
import { ShieldCheck, ScanLine, Bot, Lock } from 'lucide-react';
import type { ReactNode } from 'react';
import { AnimatedBackground } from '../components/shared/AnimatedBackground';

interface AuthLayoutProps {
  children: ReactNode;
}

const FEATURES = [
  { icon: ScanLine, text: 'Real-time email & URL scanning' },
  { icon: Bot, text: 'AI-scored phishing verdicts' },
  { icon: Lock, text: 'Your session stays end-to-end synced' }
];

/**
 * Shared split-screen shell for /login and /register: an animated aurora
 * background behind a glass form card on the left, and a brand / feature
 * panel on the right (hidden on small screens). Keeps the two auth pages
 * visually identical so switching between them feels like one flow.
 */
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      <AnimatedBackground />

      <div className="relative flex w-full max-w-5xl items-stretch gap-8">
        {/* Form card */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
          className="glass-panel w-full max-w-sm rounded-2xl border border-border p-7 shadow-2xl shadow-black/40 md:mx-auto lg:mx-0"
        >
          {children}
        </motion.div>

        {/* Brand / feature panel */}
        <motion.div
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.1, ease: 'easeOut' }}
          className="relative hidden flex-1 flex-col justify-between rounded-2xl border border-border bg-surface-raised/60 p-8 lg:flex"
        >
          <div className="flex items-center gap-2">
            <motion.div
              animate={{ scale: [1, 1.06, 1] }}
              transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
            >
              <ShieldCheck className="text-brand" size={28} strokeWidth={2} />
            </motion.div>
            <span className="font-display text-base font-bold tracking-wide text-slate-100">PHISHGUARD X</span>
          </div>

          <div className="flex flex-col gap-4">
            <h2 className="font-display text-2xl font-semibold leading-tight text-slate-100">
              AI-powered protection,
              <br />
              synced to every device.
            </h2>
            <p className="max-w-sm text-sm text-slate-400">
              One account, instantly in sync everywhere — your scans, risk score and history follow you the
              moment you sign back in.
            </p>

            <ul className="mt-2 flex flex-col gap-3">
              {FEATURES.map((feature, i) => (
                <motion.li
                  key={feature.text}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.4, delay: 0.3 + i * 0.12 }}
                  className="flex items-center gap-3 text-sm text-slate-300"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/15 text-brand">
                    <feature.icon size={16} />
                  </span>
                  {feature.text}
                </motion.li>
              ))}
            </ul>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
            </span>
            All systems synced
          </div>
        </motion.div>
      </div>
    </main>
  );
}
