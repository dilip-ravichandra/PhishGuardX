import { Construction } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { NAV_ITEMS } from '../../routes/nav-config';

/**
 * Renders for any sidebar destination that isn't built yet. Exists so the
 * full navigation structure from the UI reference is visually in place
 * (Milestone 2's "route tree for all planned feature pages, stubbed")
 * without pretending those features work.
 */
export function ComingSoonPage() {
  const { pathname } = useLocation();
  const navItem = NAV_ITEMS.find((item) => item.path === pathname);

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Card className="flex max-w-md flex-col items-center gap-3 text-center">
        <Construction size={28} className="text-brand" strokeWidth={1.5} />
        <h2 className="text-lg font-semibold text-slate-100">{navItem?.label ?? 'This page'}</h2>
        <p className="text-sm text-slate-400">
          {navItem?.milestone
            ? `This feature is planned for Milestone ${navItem.milestone} and hasn't been built yet.`
            : 'This feature is on the roadmap but not yet scheduled to a specific milestone.'}
        </p>
      </Card>
    </div>
  );
}
