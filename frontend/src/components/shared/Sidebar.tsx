import { NavLink } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { NAV_ITEMS } from '../../routes/nav-config';

export function Sidebar() {
  return (
    <aside className="flex h-screen w-60 flex-shrink-0 flex-col border-r border-border bg-surface-raised">
      <div className="flex items-center gap-2 px-5 py-5">
        <ShieldCheck className="text-brand" size={24} strokeWidth={2} />
        <span className="text-sm font-bold tracking-wide text-slate-100">PHISHGUARD X</span>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/dashboard'}
            className={({ isActive }) =>
              [
                'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                isActive
                  ? 'bg-brand/15 text-brand font-medium'
                  : 'text-slate-400 hover:bg-surface-hover hover:text-slate-200'
              ].join(' ')
            }
          >
            <item.icon size={18} strokeWidth={1.75} />
            <span className="flex-1">{item.label}</span>
            {!item.implemented && (
              <span className="rounded-full bg-surface-hover px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-500">
                Soon
              </span>
            )}
          </NavLink>
        ))}
      </nav>
    </aside>
  );
}
