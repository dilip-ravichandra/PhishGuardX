import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, ScanLine, Bot, History, ArrowRight, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { useBackendHealth } from './api';
import { AnimatedBackground } from '../../components/shared/AnimatedBackground';

const FEATURES = [
  { icon: ScanLine, title: 'Real-time scanning', desc: 'Paste or upload an email and get an instant AI verdict.' },
  { icon: Bot, title: 'AI-scored risk', desc: 'Every scan is weighed into a 0-100 risk score with explanations.' },
  { icon: History, title: 'Full scan history', desc: 'Every result is saved and synced back the moment you sign in.' }
];

export function SystemStatusPage() {
  const { data, isLoading, isError, error } = useBackendHealth();

  return (
    <main className="relative min-h-screen overflow-hidden text-slate-100">
      <AnimatedBackground />

      <div className="relative mx-auto flex max-w-5xl flex-col items-center px-4 py-20 text-center">
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-6 flex items-center gap-2"
        >
          <motion.div animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 3, repeat: Infinity }}>
            <ShieldCheck className="text-brand" size={32} strokeWidth={2} />
          </motion.div>
          <span className="font-display text-lg font-bold tracking-wide">PHISHGUARD X</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="font-display max-w-2xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl"
        >
          Stop phishing before it
          <span className="bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent"> reaches your inbox</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-4 max-w-xl text-base text-slate-400"
        >
          AI-powered enterprise email phishing detection — scan, score and track threats in one synced
          dashboard.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mt-8 flex flex-wrap items-center justify-center gap-3"
        >
          <Link
            to="/register"
            className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 px-5 py-2.5 text-sm font-medium text-white shadow-lg shadow-emerald-900/40 transition hover:from-emerald-500 hover:to-emerald-400"
          >
            Create free account <ArrowRight size={15} />
          </Link>
          <Link
            to="/login"
            className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:text-slate-100"
          >
            Sign in
          </Link>
        </motion.div>

        {/* Backend connectivity status pill */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.4 }}
          className="glass-panel mt-10 flex items-center gap-2 rounded-full border border-border px-4 py-2 text-xs"
        >
          {isLoading && (
            <>
              <Loader2 size={14} className="animate-spin text-slate-400" />
              <span className="text-slate-400">Checking backend connectivity...</span>
            </>
          )}
          {isError && (
            <>
              <XCircle size={14} className="text-red-400" />
              <span className="text-red-400">
                Backend unreachable: {error instanceof Error ? error.message : 'Unknown error'}
              </span>
            </>
          )}
          {data && (
            <>
              <CheckCircle2 size={14} className="text-brand" />
              <span className="text-slate-300">
                All systems operational · checked {new Date(data.timestamp).toLocaleTimeString()}
              </span>
            </>
          )}
        </motion.div>

        {/* Feature grid */}
        <div className="mt-16 grid w-full grid-cols-1 gap-4 sm:grid-cols-3">
          {FEATURES.map((feature, i) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.5 + i * 0.1 }}
              whileHover={{ y: -4 }}
              className="glass-panel rounded-xl border border-border p-5 text-left"
            >
              <span className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg bg-brand/15 text-brand">
                <feature.icon size={18} />
              </span>
              <h3 className="font-display mb-1 text-sm font-semibold text-slate-100">{feature.title}</h3>
              <p className="text-xs text-slate-400">{feature.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </main>
  );
}
