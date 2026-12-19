import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Eye, Info, Loader2, RefreshCw } from 'lucide-react';
import { ActiveAnalysisBundle, BindingPocket } from '../types/protein';
import { exportPocketsCsv } from '../utils/exportUtils';

interface BindingSitesPageProps {
  bundle: ActiveAnalysisBundle;
  selectedPocketId: string | null;
  onSelectPocket: (pocket: BindingPocket) => void;
  onFocusPocketIn3D: (pocket: BindingPocket) => void;
  onRerunPockets: (gridSpacingA: number) => Promise<void>;
}

export const BindingSitesPage: React.FC<BindingSitesPageProps> = ({
  bundle,
  selectedPocketId,
  onSelectPocket,
  onFocusPocketIn3D,
  onRerunPockets,
}) => {
  const { pockets, metadata } = bundle;
  const [gridSpacing, setGridSpacing] = useState(pockets.gridSpacingA || 2.5);
  const [running, setRunning] = useState(false);

  const selected =
    pockets.pockets.find((p) => p.id === selectedPocketId) ?? pockets.pockets[0] ?? null;

  const chartData = pockets.pockets.map((p) => ({
    id: p.id,
    score: Number((p.predictionScore * 100).toFixed(1)),
    hydrophobic: Number((p.hydrophobicRatio * 100).toFixed(1)),
    volume: p.volumeA3,
  }));

  const handleRerun = async () => {
    setRunning(true);
    try {
      await onRerunPockets(gridSpacing);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Binding-Site Detection</h1>
          <p className="mt-1 text-sm text-slate-400">
            {metadata.uniprotId} · {pockets.methodName} · {pockets.totalCavitiesScanned} raw cavities scanned.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-md border border-[#1E2B45] bg-[#0D1424] px-3 py-1.5 text-xs text-slate-300">
            <span>Grid Å</span>
            <select
              value={gridSpacing}
              onChange={(e) => setGridSpacing(Number(e.target.value))}
              className="bg-transparent font-data text-cyan-300 focus:outline-none"
            >
              <option value={2.0} className="bg-[#0D1424]">2.0</option>
              <option value={2.5} className="bg-[#0D1424]">2.5</option>
              <option value={3.0} className="bg-[#0D1424]">3.0</option>
              <option value={3.5} className="bg-[#0D1424]">3.5</option>
            </select>
          </label>
          <button
            type="button"
            disabled={running}
            onClick={handleRerun}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#2B3B5E] bg-[#0D1424] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/60 hover:text-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Re-run Scan
          </button>
          <button
            type="button"
            onClick={() => exportPocketsCsv(metadata.uniprotId, pockets.pockets)}
            disabled={pockets.pockets.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-[#06101F] hover:bg-cyan-300 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-[#1E2B45] bg-[#0B1222] px-4 py-3 text-xs text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
        <p>{pockets.disclaimer}</p>
      </div>

      {pockets.pockets.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#1E2B45] bg-[#0D1424] p-10 text-center">
          <p className="text-sm font-medium text-slate-200">No enclosed pockets met concavity thresholds</p>
          <p className="mt-1 text-xs text-slate-400">
            Try tightening the grid spacing (e.g. 2.0 Å) and re-running the scan. Extended disordered proteins may lack concave cavities.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5 lg:col-span-7">
              <h2 className="text-sm font-semibold text-white">Candidate Pocket Comparison</h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Composite geometric score vs. hydrophobic lining fraction (%)
              </p>
              <div className="mt-4 h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1A263D" />
                    <XAxis dataKey="id" stroke="#64748B" fontSize={11} />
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
                    <Bar dataKey="score" name="Cavity Score (%)" fill="#14B8A6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="hydrophobic" name="Hydrophobic Lining (%)" fill="#818CF8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {selected && (
              <div className="flex flex-col justify-between rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5 lg:col-span-5">
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-white">
                      Selected Cavity: {selected.id}
                    </h2>
                    <span className="font-data text-xs text-teal-300">
                      Rank #{selected.rank}
                    </span>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-4 text-xs">
                    <div>
                      <dt className="text-slate-400">Prediction Score</dt>
                      <dd className="mt-0.5 font-data text-lg font-semibold text-white">
                        {selected.predictionScore.toFixed(3)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Estimated Volume</dt>
                      <dd className="mt-0.5 font-data text-lg font-semibold text-white">
                        {selected.volumeA3.toFixed(0)} Å³
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Enclosure Ratio</dt>
                      <dd className="mt-0.5 font-data text-sm text-slate-200">
                        {(selected.enclosureRatio * 100).toFixed(1)}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Mean Lining pLDDT</dt>
                      <dd className="mt-0.5 font-data text-sm text-cyan-300">
                        {selected.meanPlddt.toFixed(1)}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-slate-400">Centroid Coordinates (Å)</dt>
                      <dd className="mt-0.5 font-data text-sm text-slate-200">
                        X {selected.center[0]} · Y {selected.center[1]} · Z {selected.center[2]}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4 border-t border-[#1A253D] pt-3">
                    <p className="text-[11px] text-slate-400">Top Residue Composition</p>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-data text-xs text-slate-200">
                      {Object.entries(selected.composition)
                        .sort((a, b) => b[1] - a[1])
                        .slice(0, 7)
                        .map(([res, cnt]) => (
                          <span key={res}>
                            {res} <span className="text-slate-500">×{cnt}</span>
                          </span>
                        ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onFocusPocketIn3D(selected)}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-md bg-teal-500/20 py-2 text-xs font-semibold text-teal-200 border border-teal-500/40 hover:bg-teal-500/30"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Highlight {selected.id} in 3D Viewer
                </button>
              </div>
            )}
          </div>

          {/* Ranked Pocket Table */}
          <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424]">
            <div className="border-b border-[#1E2B45] px-5 py-4">
              <h2 className="text-sm font-semibold text-white">Detected Candidate Pockets</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E2B45] text-[11px] text-slate-400">
                    <th className="px-5 py-3">Pocket ID</th>
                    <th className="px-4 py-3 text-right">Score</th>
                    <th className="px-4 py-3 text-right">Volume (Å³)</th>
                    <th className="px-4 py-3 text-right">Nearby Res.</th>
                    <th className="px-4 py-3">Dominant Composition</th>
                    <th className="px-4 py-3">Centroid (X, Y, Z)</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#162036]">
                  {pockets.pockets.map((p) => {
                    const active = selected?.id === p.id;
                    const topComp = Object.entries(p.composition)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 4)
                      .map(([k, v]) => `${k}:${v}`)
                      .join(' · ');
                    return (
                      <tr
                        key={p.id}
                        onClick={() => onSelectPocket(p)}
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-teal-500/10' : 'hover:bg-[#111B30]/70'
                        }`}
                      >
                        <td className="px-5 py-3 font-data font-semibold text-teal-300">
                          {p.id}
                          {p.method === 'demo_sample' && (
                            <span className="ml-2 text-[10px] font-sans font-normal text-amber-300">
                              Demo
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-data text-white">
                          {p.predictionScore.toFixed(3)}
                        </td>
                        <td className="px-4 py-3 text-right font-data text-slate-200">
                          {p.volumeA3.toFixed(1)}
                        </td>
                        <td className="px-4 py-3 text-right font-data text-slate-300">
                          {p.nearbyResidueCount}
                        </td>
                        <td className="px-4 py-3 font-data text-slate-400">{topComp}</td>
                        <td className="px-4 py-3 font-data text-slate-300">
                          {p.center[0]}, {p.center[1]}, {p.center[2]}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onFocusPocketIn3D(p);
                            }}
                            className="font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
                          >
                            View 3D
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
