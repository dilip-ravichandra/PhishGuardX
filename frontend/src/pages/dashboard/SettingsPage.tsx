import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQueryClient } from '@tanstack/react-query';
import { UserCircle, SlidersHorizontal, KeyRound, Puzzle, Database, AlertOctagon, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { settingsApi, useSettings, type Preferences } from '../../features/platform/api';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { TextField } from '../../components/ui/TextField';
import { extractErrorMessage } from '../../utils/error-message';
import { useExtensionStatus } from '../../utils/extension';

function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 flex-shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-brand' : 'bg-slate-700'}`}
    >
      <motion.span layout transition={{ type: 'spring', stiffness: 500, damping: 30 }} className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow ${checked ? 'right-0.5' : 'left-0.5'}`} />
    </button>
  );
}

function Section({ icon: Icon, title, children, danger }: { icon: typeof UserCircle; title: string; children: React.ReactNode; danger?: boolean }) {
  return (
    <Card className={danger ? '!border-red-500/30' : ''}>
      <h2 className={`mb-4 flex items-center gap-2 text-sm font-medium ${danger ? 'text-red-400' : 'text-slate-300'}`}>
        <Icon size={16} className={danger ? 'text-red-400' : 'text-brand'} /> {title}
      </h2>
      {children}
    </Card>
  );
}

const PREF_ROWS: Array<{ key: keyof Omit<Preferences, 'highRiskThreshold'>; label: string; help: string }> = [
  { key: 'emailAlerts', label: 'High-risk alerts', help: 'Show a notification in the bell menu whenever a scan crosses your high-risk threshold.' },
  { key: 'weeklyDigest', label: 'Weekly digest view', help: 'Open the Reports page on the last-7-days view instead of 30 days.' },
  { key: 'extensionAutoScan', label: 'Extension auto-scan', help: 'Let the browser extension scan an email automatically when you open it in Gmail or Outlook.' },
  { key: 'showAiSignals', label: 'Show AI signals', help: 'Include the model\'s top contributing words ("AI signal") in scan results.' }
];

export function SettingsPage() {
  const settings = useSettings();
  const qc = useQueryClient();
  const { updateUser, logout } = useAuth();
  const navigate = useNavigate();
  const extension = useExtensionStatus();

  const [name, setName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [threshold, setThreshold] = useState(70);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [savingPw, setSavingPw] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [busy, setBusy] = useState<'clear' | 'delete' | null>(null);

  const data = settings.data;
  useEffect(() => {
    if (data) {
      setName(data.profile.name);
      setThreshold(data.preferences.highRiskThreshold);
    }
  }, [data]);

  async function saveName() {
    setSavingName(true);
    try {
      const res = await settingsApi.updateProfile(name);
      updateUser({ name: res.profile.name });
      qc.setQueryData(['settings'], (old: object | undefined) => ({ ...old, ...res }));
      toast.success('Profile updated');
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Could not update profile');
    } finally {
      setSavingName(false);
    }
  }

  async function savePref(patch: Partial<Preferences>) {
    try {
      const res = await settingsApi.updatePreferences(patch);
      qc.setQueryData(['settings'], (old: object | undefined) => ({ ...old, ...res }));
      toast.success('Preferences saved');
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Could not save preferences');
    }
  }

  async function changePassword() {
    if (pw.next !== pw.confirm) {
      toast.error('New passwords do not match');
      return;
    }
    setSavingPw(true);
    try {
      await settingsApi.changePassword(pw.current, pw.next);
      setPw({ current: '', next: '', confirm: '' });
      toast.success('Password changed - other devices were signed out');
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Could not change password');
    } finally {
      setSavingPw(false);
    }
  }

  async function clearHistory() {
    if (!window.confirm('Delete ALL your scans and threat lookups? This cannot be undone.')) return;
    setBusy('clear');
    try {
      const res = await settingsApi.clearScans();
      qc.invalidateQueries();
      toast.success(`Deleted ${res.scansDeleted} scans and ${res.lookupsDeleted} lookups`);
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Could not clear history');
    } finally {
      setBusy(null);
    }
  }

  async function deleteAccount() {
    if (!window.confirm('Permanently delete your account and all of its data?')) return;
    setBusy('delete');
    try {
      await settingsApi.deleteAccount(deletePw);
      toast.success('Account deleted');
      await logout().catch(() => undefined);
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(extractErrorMessage(err) ?? 'Could not delete account');
      setBusy(null);
    }
  }

  if (settings.isLoading || !data) {
    return <Card className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400"><Loader2 size={18} className="animate-spin text-brand" /> Loading settings...</Card>;
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="font-display text-xl font-semibold text-slate-100">Settings</h1>
        <p className="text-sm text-slate-500">Manage your profile, security, detection preferences and data.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Section icon={UserCircle} title="Profile">
          <div className="flex flex-col gap-3">
            <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} />
            <TextField label="Email" value={data.profile.email} disabled readOnly />
            <div className="flex flex-wrap gap-4 text-xs text-slate-500">
              <span>Role: <b className="text-slate-300">{data.profile.role}</b></span>
              <span>Member since: <b className="text-slate-300">{new Date(data.profile.createdAt).toLocaleDateString()}</b></span>
              {data.usage && <span>{data.usage.scans} scans · {data.usage.lookups} lookups · {data.usage.quizzes} quizzes</span>}
            </div>
            <Button onClick={saveName} isLoading={savingName} disabled={name.trim() === data.profile.name || name.trim().length < 2} className="self-start">Save profile</Button>
          </div>
        </Section>

        <Section icon={KeyRound} title="Password & sessions">
          <div className="flex flex-col gap-3">
            <TextField label="Current password" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
            <TextField label="New password" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
            <TextField label="Confirm new password" type="password" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            <p className="text-xs text-slate-500">At least 8 characters with a letter and a number. Changing it signs out all other devices.</p>
            <Button onClick={changePassword} isLoading={savingPw} disabled={!pw.current || !pw.next} className="self-start">Change password</Button>
          </div>
        </Section>

        <Section icon={SlidersHorizontal} title="Detection & notifications">
          <div className="flex flex-col gap-4">
            {PREF_ROWS.map((row) => (
              <div key={row.key} className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm text-slate-200">{row.label}</p>
                  <p className="text-xs text-slate-500">{row.help}</p>
                </div>
                <Toggle checked={data.preferences[row.key]} onChange={(v) => savePref({ [row.key]: v })} />
              </div>
            ))}
            <div>
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-200">High-risk alert threshold</p>
                <span className="font-mono text-sm text-brand">{threshold}</span>
              </div>
              <input type="range" min={40} max={95} step={5} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} onMouseUp={() => savePref({ highRiskThreshold: threshold })} onTouchEnd={() => savePref({ highRiskThreshold: threshold })} onKeyUp={() => savePref({ highRiskThreshold: threshold })} className="mt-2 w-full accent-emerald-500" />
              <p className="text-xs text-slate-500">Scans with a risk score at or above this value raise an alert.</p>
            </div>
          </div>
        </Section>

        <Section icon={Puzzle} title="Browser extension">
          <div className="flex items-center gap-2 text-sm">
            <span className={`h-2 w-2 rounded-full ${extension ? 'bg-brand' : 'bg-slate-600'}`} />
            <span className="text-slate-300">{extension ? `Installed (v${extension})` : 'Not detected in this browser'}</span>
          </div>
          <ol className="mt-3 ml-4 list-decimal space-y-1 text-sm text-slate-400 marker:text-brand">
            <li>Open <code className="rounded bg-surface-hover px-1 text-emerald-300">chrome://extensions</code> and enable <b>Developer mode</b>.</li>
            <li>Click <b>Load unpacked</b> and select the project&apos;s <code className="rounded bg-surface-hover px-1 text-emerald-300">extension/</code> folder.</li>
            <li>Open the PhishGuardX popup and sign in with this account.</li>
            <li>Open any email in Gmail or Outlook on the web and click <b>Scan with PhishGuardX</b>.</li>
          </ol>
        </Section>

        <Section icon={Database} title="Your data">
          <p className="text-sm text-slate-400">Remove every scan and threat-intel lookup from your account. Training progress and settings are kept.</p>
          <button type="button" onClick={clearHistory} disabled={busy !== null} className="mt-3 flex items-center gap-2 rounded-md border border-amber-500/40 px-4 py-2 text-sm text-amber-300 transition hover:bg-amber-500/10 disabled:opacity-50">
            {busy === 'clear' && <Loader2 size={14} className="animate-spin" />} Clear scan history
          </button>
        </Section>

        <Section icon={AlertOctagon} title="Delete account" danger>
          <p className="text-sm text-slate-400">Permanently deletes your account, scans, lookups, training history and assistant conversations.</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input type="password" value={deletePw} onChange={(e) => setDeletePw(e.target.value)} placeholder="Confirm with your password" className="flex-1 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-red-500" />
            <button type="button" onClick={deleteAccount} disabled={!deletePw || busy !== null} className="flex items-center justify-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-500 disabled:opacity-50">
              {busy === 'delete' && <Loader2 size={14} className="animate-spin" />} Delete account
            </button>
          </div>
        </Section>
      </div>
    </div>
  );
}
