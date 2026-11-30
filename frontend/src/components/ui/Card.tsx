import type { HTMLAttributes } from 'react';
import { motion } from 'framer-motion';

export function Card({ className = '', children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      whileHover={{ y: -2 }}
      className={`rounded-xl border border-border bg-surface-raised p-4 shadow-sm shadow-black/20 transition-colors hover:border-slate-700/80 ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.div>
  );
}
