import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { DashboardStats } from '../../features/scanning/api';

interface RiskDistributionChartProps {
  stats: DashboardStats;
}

const COLORS = { legitimate: '#22c55e', suspicious: '#f59e0b', phishing: '#ef4444' };

export function RiskDistributionChart({ stats }: RiskDistributionChartProps) {
  const data = [
    { name: 'Safe', key: 'legitimate', value: stats.legitimate },
    { name: 'Suspicious', key: 'suspicious', value: stats.suspicious },
    { name: 'Phishing', key: 'phishing', value: stats.phishing }
  ];
  const hasData = stats.total > 0;

  return (
    <div className="relative">
      <ResponsiveContainer width="100%" height={180}>
        <PieChart>
          <Pie
            data={hasData ? data : [{ name: 'No data', key: 'none', value: 1 }]}
            dataKey="value"
            nameKey="name"
            innerRadius={52}
            outerRadius={76}
            paddingAngle={hasData ? 3 : 0}
            stroke="none"
            isAnimationActive
          >
            {hasData
              ? data.map((entry) => <Cell key={entry.key} fill={COLORS[entry.key as keyof typeof COLORS]} />)
              : [<Cell key="none" fill="#1f2622" />]}
          </Pie>
          {hasData && (
            <Tooltip
              contentStyle={{ background: '#121613', border: '1px solid #1f2622', borderRadius: 8, fontSize: 12 }}
              itemStyle={{ color: '#e2e8f0' }}
            />
          )}
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold text-slate-100">{stats.total}</span>
        <span className="text-[10px] text-slate-500">Total Scans</span>
      </div>
    </div>
  );
}
