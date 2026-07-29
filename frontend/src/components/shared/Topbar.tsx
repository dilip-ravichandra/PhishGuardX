import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Search, Bell, ChevronDown } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

function initialsFor(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function Topbar() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header className="flex h-16 items-center justify-between border-b border-border bg-surface-raised px-6">
      <div className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-slate-500">
        <Search size={16} />
        {/* Not wired to anything yet - Analysis Center / Scan History (Milestone 3) will own search behavior. */}
        <input
          type="text"
          placeholder="Search anything..."
          disabled
          title="Search will be available once Scan History is implemented"
          className="w-56 bg-transparent text-slate-300 placeholder:text-slate-600 outline-none disabled:cursor-not-allowed"
        />
      </div>

      <div className="flex items-center gap-4">
        <button
          type="button"
          title="Notifications are not yet available"
          disabled
          className="relative rounded-full p-2 text-slate-500 disabled:cursor-not-allowed"
        >
          <Bell size={18} />
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-hover"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand/20 text-xs font-semibold text-brand">
              {user ? initialsFor(user.name) : '?'}
            </div>
            <div className="text-left leading-tight">
              <p className="text-sm font-medium text-slate-200">{user?.name}</p>
              <p className="text-[11px] text-slate-500">Free Plan</p>
            </div>
            <ChevronDown size={14} className="text-slate-500" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-2 w-44 overflow-hidden rounded-lg border border-border bg-surface-raised shadow-lg">
              <Link
                to="/dashboard/profile"
                onClick={() => setMenuOpen(false)}
                className="block px-4 py-2 text-sm text-slate-300 hover:bg-surface-hover"
              >
                Profile
              </Link>
              <button
                type="button"
                onClick={() => logout()}
                className="block w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-surface-hover"
              >
                Log out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
