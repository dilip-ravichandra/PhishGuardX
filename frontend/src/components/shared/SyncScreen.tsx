import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { AnimatedBackground } from './AnimatedBackground';

interface SyncScreenProps {
  /** Primary status line, e.g. "Syncing your session..." */
  title?: string;
  /** Secondary helper line under the title. */
  subtitle?: string;
}

/**
 * Full-screen "syncing" state shown while AuthContext silently restores a
 * session from the httpOnly refresh cookie (see AuthContext.restoreSession)
 * or while login/register is finishing its round trip. Replaces the old
 * plain-text "Checking your session..." placeholder with something that
 * actually communicates "we're syncing your account", matching the rest of
 * the animated UI.
 */
export function SyncScreen({
  title = 'Syncing your session...',
  subtitle = 'Reconnecting securely to PhishGuardX.'
}: SyncScreenProps) {
  return (
    <div className="relative flex min-h-screen items-center justify-center">
      <AnimatedBackground />
      <div className="relative flex flex-col items-center gap-5 text-center">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <span className="absolute inset-0 animate-pulse-ring rounded-full" />
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-0 rounded-full border-2 border-transparent border-t-brand border-r-brand/40"
          />
          <ShieldCheck className="text-brand" size={28} strokeWidth={2} />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <p className="font-display text-sm font-semibold text-slate-100">{title}</p>
          <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
        </motion.div>

        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="h-1.5 w-1.5 rounded-full bg-brand"
              animate={{ opacity: [0.2, 1, 0.2] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
