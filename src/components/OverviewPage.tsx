import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Search } from 'lucide-react';
import {
  ActiveAnalysisBundle,
  ActivePage,
  AnalysisHistoryEntry,
  ReportRecord,
} from '../types/protein';

interface OverviewPageProps {
  bundle: ActiveAnalysisBundle | null;
  history: AnalysisHistoryEntry[];
  reports: ReportRecord[];
  onNavigate: (page: ActivePage) => void;
  onLoadProtein: (uniprotId: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  bundle,
  history,
  reports,
  onNavigate,
  onLoadProtein,
}) => {
  const [tableQuery, setTableQuery] = useState('');

  const stats = useMemo(() => {
    const totalAnalyzed = history.length;
    const totalStructures = history.filter((h) => !h.isDemoData).length;
    const totalPockets = history.reduce((sum, h) => sum + h.pocketCount, 0);
    return {
      totalAnalyzed,
      totalStructures,
      totalPockets,
      totalReports: reports.length,
    };
  }, [history, reports]);

  const confidenceChartData = useMemo(() => {
    if (bundle) {
      return bundle.confidence.categories.map((c) => ({
        name: `${c.label} (${c.range})`,
        value: c.percentage,
        count: c.count,
        color: c.color,
      }));
    }
    return [
      { name: 'Very high (>90)', value: 0, count: 0, color: '#387DFF' },
      { name: 'Good (70–90)', value: 0, count: 0, color: '#65CBF3' },
      { name: 'Low (50–70)', value: 0, count: 0, color: '#FFDB13' },
      { name: 'Very low (<50)', value: 0, count: 0, color: '#FF7D45' },
    ];
  }, [bundle]);

  const pocketDistributionData = useMemo(() => {
    if (bundle && bundle.pockets.pockets.length > 0) {
      return bundle.pockets.pockets.map((p) => ({
        pocket: p.id,
        score: Number((p.predictionScore * 100).toFixed(1)),
        volume: p.volumeA3,
      }));
    }
    return history.slice(0, 6).map((h) => ({
      pocket: h.geneName || h.uniprotId,
      score: Number((h.topPocketScore * 100).toFixed(1)),
      volume: h.topPocketVolumeA3,
    }));
  }, [bundle, history]);

  const qualityTrendData = useMemo(() => {
    return [...history]
      .reverse()
      .slice(-10)
      .map((h, i) => ({
        label: h.geneName !== '—' && h.geneName !== 'UPLOAD' ? h.geneName : h.uniprotId.slice(0, 6),
        avgPlddt: h.avgPlddt,
        pockets: h.pocketCount,
        seq: i + 1,
      }));
  }, [history]);

  const filteredHistory = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) =>
        h.uniprotId.toLowerCase().includes(q) ||
        h.proteinName.toLowerCase().includes(q) ||
        h.geneName.toLowerCase().includes(q) ||
        h.organism.toLowerCase().includes(q)
    );
  }, [history, tableQuery]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Research Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">
            Live structural telemetry, confidence breakdown, and recent binding-site analyses.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="rounded-md bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#06101F] transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0"
          >
            Analyze New Protein
          </button>
          {bundle && (
            <button
              type="button"
              onClick={() => onNavigate('viewer')}
              className="rounded-md border border-[#2B3B5E] bg-[#0D1424] px-4 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white whitespace-nowrap shrink-0"
            >
              Open 3D Viewer
            </button>
          )}
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Total Proteins Analyzed', value: stats.totalAnalyzed, sub: 'Persisted sessions' },
          { label: 'Live Structures Retrieved', value: stats.totalStructures, sub: 'AlphaFold DB / RCSB' },
          { label: 'Binding Pockets Detected', value: stats.totalPockets, sub: 'Geometric PSP cavities' },
          { label: 'Reports Generated', value: stats.totalReports, sub: 'Saved PDF summaries' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border border-[#1E2B45] bg-[#0D1424] px-5 py-4"
          >
            <p className="text-xs font-medium text-slate-400">{kpi.label}</p>
            <p className="mt-2 font-data text-3xl font-semibold text-white">{kpi.value}</p>
            <p className="mt-1 text-[11px] text-slate-500">{kpi.sub}</p>
          </div>
        ))}
      </div>

      {/* Active Protein Summary Strip */}
      {bundle && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#1E2B45] bg-[#0B1222] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-data font-semibold text-cyan-300">{bundle.metadata.uniprotId}</span>
              <span aria-hidden="true">·</span>
              <span>{bundle.metadata.geneName}</span>
              <span aria-hidden="true">·</span>
              <span>{bundle.metadata.organism}</span>
              <span aria-hidden="true">·</span>
              <span>{bundle.metadata.isDemoData ? 'Demo fallback data' : `${bundle.metadata.source.toUpperCase()} live`}</span>
            </div>
            <p className="mt-1 truncate text-sm font-medium text-white">{bundle.metadata.proteinName}</p>
          </div>
          <div className="flex items-center gap-6 text-xs">
            <div>
              <span className="block text-slate-500">Avg {bundle.confidence.isPlddtScale ? 'pLDDT' : 'B-factor'}</span>
              <span className="font-data text-sm font-semibold text-white">{bundle.confidence.averagePlddt.toFixed(1)}</span>
            </div>
            <div>
              <span className="block text-slate-500">Modeled</span>
              <span className="font-data text-sm font-semibold text-white">{bundle.structure.residueCount} aa</span>
            </div>
            <div>
              <span className="block text-slate-500">Pockets</span>
              <span className="font-data text-sm font-semibold text-teal-300">{bundle.pockets.pockets.length}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pockets')}
              className="inline-flex items-center gap-1 rounded-md border border-[#2B3B5E] px-3 py-1.5 font-medium text-cyan-300 hover:border-cyan-400/60 hover:text-cyan-200 whitespace-nowrap shrink-0"
            >
              Inspect
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Confidence Distribution</h2>
            <span className="text-[11px] text-slate-400">
              {bundle ? bundle.metadata.uniprotId : 'Active target'}
            </span>
          </div>
          <div className="mt-4 h-60">
            {bundle ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={confidenceChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {confidenceChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} stroke="#0D1424" />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A1120',
                      border: '1px solid #1E2B45',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#E2E8F0',
                    }}
                    formatter={(val: unknown) => [`${val}%`, 'Residues']}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', color: '#94A3B8' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Analyze a protein to view pLDDT confidence breakdown.
              </div>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Binding Pocket Score Distribution</h2>
            <span className="text-[11px] text-slate-400">Geometric score (0–100)</span>
          </div>
          <div className="mt-4 h-60">
            {pocketDistributionData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pocketDistributionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1A263D" />
                  <XAxis dataKey="pocket" stroke="#64748B" fontSize={11} />
                  <YAxis stroke="#64748B" fontSize={11} domain={[0, 100]} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A1120',
                      border: '1px solid #1E2B45',
                      borderRadius: '6px',
                      fontSize: '12px',
                      color: '#E2E8F0',
                    }}
                    formatter={(val: unknown, name: unknown) => [
                      name === 'score' ? `${val} / 100` : `${val} Å³`,
                      name === 'score' ? 'Cavity Score' : 'Volume',
                    ]}
                  />
                  <Bar dataKey="score" fill="#14B8A6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                Pocket rankings appear after running cavity detection.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Activity & Quality Trend */}
      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Structure Quality Across Recent Analyses</h2>
          <span className="text-[11px] text-slate-400">Mean pLDDT / B-factor and cavity count</span>
        </div>
        <div className="mt-4 h-56">
          {qualityTrendData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={qualityTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1A263D" />
                <XAxis dataKey="label" stroke="#64748B" fontSize={11} />
                <YAxis stroke="#64748B" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1120',
                    border: '1px solid #1E2B45',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#E2E8F0',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="avgPlddt"
                  name="Mean Confidence"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="pockets"
                  name="Detected Pockets"
                  stroke="#818CF8"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              Your structure quality timeline populates as analyses complete.
            </div>
          )}
        </div>
      </div>

      {/* Recent Protein Analyses Table */}
      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2B45] px-5 py-4">
          <h2 className="text-sm font-semibold text-white">Recent Protein Analyses</h2>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={tableQuery}
              onChange={(e) => setTableQuery(e.target.value)}
              placeholder="Filter accession, gene, organism..."
              className="w-full rounded-md border border-[#1E2B45] bg-[#070B14] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E2B45] text-[11px] font-medium text-slate-400">
                <th className="px-5 py-3">Accession</th>
                <th className="px-4 py-3">Protein</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3 text-right">Length</th>
                <th className="px-4 py-3 text-right">Avg Score</th>
                <th className="px-4 py-3 text-right">Pockets</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#162036]">
              {filteredHistory.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No matching analyses yet. Search for a protein such as EGFR (P00533) to populate this table.
                  </td>
                </tr>
              ) : (
                filteredHistory.slice(0, 12).map((row) => (
                  <tr key={row.id} className="transition-colors hover:bg-[#111B30]/70">
                    <td className="px-5 py-3 font-data font-medium text-cyan-300">{row.uniprotId}</td>
                    <td className="max-w-[260px] truncate px-4 py-3 text-slate-200">{row.proteinName}</td>
                    <td className="px-4 py-3 text-slate-400">
                      {row.isDemoData ? 'Demo fallback' : row.source.toUpperCase()}
                    </td>
                    <td className="px-4 py-3 text-right font-data text-slate-300">{row.sequenceLength} aa</td>
                    <td className="px-4 py-3 text-right font-data text-slate-200">{row.avgPlddt.toFixed(1)}</td>
                    <td className="px-4 py-3 text-right font-data text-teal-300">{row.pocketCount}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onLoadProtein(row.uniprotId)}
                        className="font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                      >
                        Load
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
