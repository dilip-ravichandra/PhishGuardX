import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Bell, ChevronDown, ShieldAlert, Settings, LogOut, UserCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useScanHistory } from '../../features/scanning/api';
import { usePreferences } from '../../features/platform/api';
import { RiskBadge } from '../ui/RiskBadge';

function initialsFor(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

const SEEN_KEY = 'phishguardx:alerts-seen-at';

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onOutside: () => void) {
  useEffect(() => {
    function handle(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) onOutside();
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [ref, onOutside]);
}

export function Topbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const prefs = usePreferences();
  const [menuOpen, setMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [seenAt, setSeenAt] = useState(() => Number(localStorage.getItem(SEEN_KEY) ?? 0));
  const menuRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  useClickOutside(menuRef, () => setMenuOpen(false));
  useClickOutside(bellRef, () => setBellOpen(false));

  const recent = useScanHistory(1, 30);
  const threshold = prefs?.highRiskThreshold ?? 70;
  const alertsEnabled = prefs?.emailAlerts ?? true;
  const alerts = alertsEnabled ? (recent.data?.scans ?? []).filter((s) => s.riskScore >= threshold).slice(0, 8) : [];
  const unread = alerts.filter((a) => new Date(a.createdAt).getTime() > seenAt).length;

  function openBell() {
    setBellOpen((open) => !open);
    const now = Date.now();
    localStorage.setItem(SEEN_KEY, String(now));
    setTimeout(() => setSeenAt(now), 1500);
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    navigate(`/dashboard/scan-history${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`);
  }

  return (
    <header className="flex h-16 items-center justify-between border-b border-border bg-surface-raised px-6">
      <form onSubmit={submitSearch} className="flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-slate-500 transition-colors focus-within:border-brand/50">
        <Search size={16} />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search scans by subject or sender..."
          className="w-64 bg-transparent text-slate-300 placeholder:text-slate-600 outline-none"
        />
        <kbd className="hidden rounded border border-border px-1.5 text-[10px] text-slate-600 md:inline">Enter</kbd>
      </form>

      <div className="flex items-center gap-4">
        <div className="relative" ref={bellRef}>
          <button type="button" onClick={openBell} title="High-risk alerts" className="relative rounded-full p-2 text-slate-400 transition hover:bg-surface-hover hover:text-slate-200">
            <Bell size={18} />
            {unread > 0 && (
              <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
                {unread}
              </motion.span>
            )}
          </button>
          <AnimatePresence>
            {bellOpen && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-lg border border-border bg-surface-raised shadow-2xl">
                <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
                  <p className="text-sm font-medium text-slate-200">High-risk alerts</p>
                  <span className="text-[11px] text-slate-500">risk ≥ {threshold}</span>
                </div>
                {!alertsEnabled ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">Alerts are turned off in Settings.</p>
                ) : alerts.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-slate-500">No high-risk emails detected. 🎉</p>
                ) : (
                  <ul className="max-h-80 overflow-y-auto">
                    {alerts.map((a) => (
                      <li key={a.scanId}>
                        <button
                          type="button"
                          onClick={() => { setBellOpen(false); navigate(`/dashboard/scan-history?scan=${a.scanId}`); }}
                          className="flex w-full items-start gap-3 px-4 py-2.5 text-left transition hover:bg-surface-hover"
                        >
                          <ShieldAlert size={16} className="mt-0.5 flex-shrink-0 text-red-400" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-slate-200">{a.emailMetadata.subject || '(No subject)'}</p>
                            <p className="truncate text-[11px] text-slate-500">{a.emailMetadata.sender || 'Unknown'} · {new Date(a.createdAt).toLocaleString()}</p>
                          </div>
                          <RiskBadge verdict={a.prediction} />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <Link to="/dashboard/settings" onClick={() => setBellOpen(false)} className="block border-t border-border px-4 py-2 text-center text-xs text-brand hover:bg-surface-hover">
                  Alert settings
                </Link>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="relative" ref={menuRef}>
          <button type="button" onClick={() => setMenuOpen((open) => !open)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-surface-hover">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand/20 text-xs font-semibold text-brand">{user ? initialsFor(user.name) : '?'}</div>
            <div className="text-left leading-tight">
              <p className="text-sm font-medium text-slate-200">{user?.name}</p>
              <p className="text-[11px] capitalize text-slate-500">{user?.role === 'admin' ? 'Administrator' : 'Free Plan'}</p>
            </div>
            <ChevronDown size={14} className={`text-slate-500 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence>
            {menuOpen && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="absolute right-0 top-full z-50 mt-2 w-48 overflow-hidden rounded-lg border border-border bg-surface-raised shadow-lg">
                <Link to="/dashboard/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-surface-hover"><UserCircle size={15} /> Profile</Link>
                <Link to="/dashboard/settings" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm text-slate-300 hover:bg-surface-hover"><Settings size={15} /> Settings</Link>
                <button type="button" onClick={() => logout()} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-red-400 hover:bg-surface-hover"><LogOut size={15} /> Log out</button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
