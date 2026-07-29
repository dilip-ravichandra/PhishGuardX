import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  ScanSearch,
  History,
  Globe2,
  Bot,
  FlaskConical,
  FileBarChart,
  Settings,
  UserCircle
} from 'lucide-react';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  /** Milestone this nav destination becomes a real feature in, per the Implementation Blueprint. */
  milestone?: number;
  /** True once the destination is a working page rather than a stub. */
  implemented: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard, implemented: true },
  { label: 'Analysis Center', path: '/dashboard/analysis-center', icon: ScanSearch, milestone: 3, implemented: true },
  { label: 'Scan History', path: '/dashboard/scan-history', icon: History, milestone: 3, implemented: true },
  { label: 'Threat Intelligence', path: '/dashboard/threat-intelligence', icon: Globe2, milestone: 5, implemented: false },
  { label: 'AI Assistant', path: '/dashboard/ai-assistant', icon: Bot, implemented: false },
  { label: 'Phishing Simulator', path: '/dashboard/phishing-simulator', icon: FlaskConical, implemented: false },
  { label: 'Reports', path: '/dashboard/reports', icon: FileBarChart, milestone: 6, implemented: false },
  { label: 'Settings', path: '/dashboard/settings', icon: Settings, milestone: 9, implemented: false },
  { label: 'Profile', path: '/dashboard/profile', icon: UserCircle, implemented: true }
];
