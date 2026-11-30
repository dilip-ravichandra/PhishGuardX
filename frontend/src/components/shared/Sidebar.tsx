import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';
import { NAV_ITEMS } from '../../routes/nav-config';

export function Sidebar() {
  return (
    <aside className="flex h-screen w-60 flex-shrink-0 flex-col border-r border-border bg-surface-raised">
      <div className="flex items-center gap-2 px-5 py-5">
        <motion.div
          animate={{ rotate: [0, 0, 8, -8, 0] }}
          transition={{ duration: 2.5, repeat: Infinity, repeatDelay: 4 }}
        >
          <ShieldCheck className="text-brand" size={24} strokeWidth={2} />
        </motion.div>
        <span className="font-display text-sm font-bold tracking-wide text-slate-100">PHISHGUARD X</span>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3">
        {NAV_ITEMS.map((item, index) => (
          <motion.div
            key={item.path}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3, delay: index * 0.04 }}
          >
            <NavLink
              to={item.path}
              end={item.path === '/dashboard'}
              className={({ isActive }) =>
                [
                  'group relative flex items-center gap-3 overflow-hidden rounded-lg px-3 py-2 text-sm transition-colors',
                  isActive
                    ? 'bg-brand/15 font-medium text-brand'
                    : 'text-slate-400 hover:bg-surface-hover hover:text-slate-200'
                ].join(' ')
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      className="absolute inset-y-0 left-0 w-0.5 bg-brand"
                      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    />
                  )}
                  <item.icon size={18} strokeWidth={1.75} className="transition-transform group-hover:scale-110" />
                  <span className="flex-1">{item.label}</span>
                  {!item.implemented && (
                    <span className="rounded-full bg-surface-hover px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-500">
                      Soon
                    </span>
                  )}
                </>
              )}
            </NavLink>
          </motion.div>
        ))}
      </nav>
    </aside>
  );
}
