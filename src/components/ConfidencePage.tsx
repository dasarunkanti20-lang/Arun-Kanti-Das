import React from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Info } from 'lucide-react';
import { ActiveAnalysisBundle } from '../types/protein';
import { PaeHeatmap } from './PaeHeatmap';

interface ConfidencePageProps {
  bundle: ActiveAnalysisBundle;
  onInspectResidue: (chainId: string, resSeq: number) => void;
}

export const ConfidencePage: React.FC<ConfidencePageProps> = ({
  bundle,
  onInspectResidue,
}) => {
  const { confidence, metadata, structure } = bundle;
  const label = confidence.isPlddtScale ? 'pLDDT' : 'B-factor (Å²)';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          AlphaFold Confidence Analysis
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {metadata.uniprotId} · {metadata.geneName} ·{' '}
          {confidence.isPlddtScale
            ? 'Local per-residue structural confidence (pLDDT) and Predicted Aligned Error (PAE).'
            : 'Experimental atomic displacement parameters (B-factors) from the retrieved PDB entry.'}
        </p>
      </div>

      {/* Scientific Clarification */}
      <div className="flex items-start gap-3 rounded-lg border border-[#1E2B45] bg-[#0B1222] px-4 py-3 text-xs text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
        <p>{confidence.interpretationNote}</p>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4">
          <p className="text-xs text-slate-400">Average {label}</p>
          <p className="mt-1.5 font-data text-2xl font-semibold text-white">
            {confidence.averagePlddt.toFixed(1)}
          </p>
        </div>
        <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4">
          <p className="text-xs text-slate-400">Median {label}</p>
          <p className="mt-1.5 font-data text-2xl font-semibold text-white">
            {confidence.medianPlddt.toFixed(1)}
          </p>
        </div>
        <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4">
          <p className="text-xs text-slate-400">Min / Max</p>
          <p className="mt-1.5 font-data text-xl font-semibold text-slate-100">
            {confidence.minPlddt.toFixed(0)}–{confidence.maxPlddt.toFixed(0)}
          </p>
        </div>
        <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4">
          <p className="text-xs text-slate-400">Mean PAE</p>
          <p className="mt-1.5 font-data text-2xl font-semibold text-white">
            {confidence.pae.available ? `${confidence.pae.meanPae.toFixed(1)} Å` : '—'}
          </p>
        </div>
        <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4">
          <p className="text-xs text-slate-400">Modeled pTM</p>
          <p className="mt-1.5 font-data text-2xl font-semibold text-white">
            {confidence.ptm !== null ? confidence.ptm.toFixed(2) : 'N/A'}
          </p>
        </div>
      </div>

      {/* Category Distribution Bar */}
      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">Residue Confidence Tiers</h2>
          <span className="font-data text-xs text-slate-400">
            {structure.residueCount} modeled residues
          </span>
        </div>

        <div className="mt-4 flex h-4 w-full overflow-hidden rounded-md bg-[#070B14]">
          {confidence.categories.map((cat) => (
            <div
              key={cat.category}
              style={{ width: `${cat.percentage}%`, backgroundColor: cat.color }}
              title={`${cat.label} (${cat.range}): ${cat.percentage}%`}
            />
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {confidence.categories.map((cat) => (
            <div key={cat.category} className="border-t border-[#1A253D] pt-3">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-slate-200">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm"
                    style={{ backgroundColor: cat.color }}
                  />
                  {cat.label}
                </span>
                <span className="font-data text-slate-400">{cat.range}</span>
              </div>
              <p className="mt-1.5 font-data text-xl font-semibold text-white">
                {cat.percentage.toFixed(1)}%
              </p>
              <p className="text-[11px] text-slate-500">{cat.count} residues</p>
            </div>
          ))}
        </div>
      </div>

      {/* Residue-Wise Profile + PAE Matrix */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              Residue-wise {label} Profile
            </h2>
            <span className="text-[11px] text-slate-400">
              Smoothed 9-residue window
            </span>
          </div>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={confidence.slidingWindow}>
                <defs>
                  <linearGradient id="plddtFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1A263D" />
                <XAxis
                  dataKey="resSeq"
                  stroke="#64748B"
                  fontSize={11}
                  label={{ value: 'Residue index', position: 'insideBottom', offset: -2, fill: '#64748B', fontSize: 10 }}
                />
                <YAxis
                  stroke="#64748B"
                  fontSize={11}
                  domain={confidence.isPlddtScale ? [0, 100] : ['auto', 'auto']}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1120',
                    border: '1px solid #1E2B45',
                    borderRadius: '6px',
                    fontSize: '12px',
                    color: '#E2E8F0',
                  }}
                />
                {confidence.isPlddtScale && (
                  <>
                    <ReferenceLine y={90} stroke="#387DFF" strokeDasharray="3 3" />
                    <ReferenceLine y={70} stroke="#65CBF3" strokeDasharray="3 3" />
                    <ReferenceLine y={50} stroke="#FFDB13" strokeDasharray="3 3" />
                  </>
                )}
                <Area
                  type="monotone"
                  dataKey="smoothed"
                  name={label}
                  stroke="#38BDF8"
                  fill="url(#plddtFill)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5 lg:col-span-5">
          <h2 className="mb-3 text-sm font-semibold text-white">
            Predicted Aligned Error (PAE) Heatmap
          </h2>
          <PaeHeatmap pae={confidence.pae} />
        </div>
      </div>

      {/* Structural Confidence Regions Table */}
      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424]">
        <div className="border-b border-[#1E2B45] px-5 py-4">
          <h2 className="text-sm font-semibold text-white">Contiguous Structural Regions</h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Segments of at least 8 contiguous residues sharing the same AlphaFold confidence band. Click Inspect to focus in 3D.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E2B45] text-[11px] text-slate-400">
                <th className="px-5 py-3">Chain</th>
                <th className="px-4 py-3">Residue Range</th>
                <th className="px-4 py-3 text-right">Length</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3 text-right">Mean pLDDT</th>
                <th className="px-4 py-3 text-right">3D View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#162036]">
              {confidence.regions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-slate-500">
                    Contiguous AlphaFold pLDDT segments are computed only for predicted pLDDT models.
                  </td>
                </tr>
              ) : (
                confidence.regions.map((r) => (
                  <tr key={`${r.chainId}-${r.startRes}-${r.endRes}`} className="hover:bg-[#111B30]/70">
                    <td className="px-5 py-2.5 font-data text-slate-300">{r.chainId}</td>
                    <td className="px-4 py-2.5 font-data text-white">
                      {r.startRes}–{r.endRes}
                    </td>
                    <td className="px-4 py-2.5 text-right font-data text-slate-300">{r.length} aa</td>
                    <td className="px-4 py-2.5 text-slate-200 capitalize">
                      {r.category.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-2.5 text-right font-data text-cyan-300">
                      {r.avgPlddt.toFixed(1)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onInspectResidue(r.chainId, Math.round((r.startRes + r.endRes) / 2))}
                        className="font-medium text-cyan-300 hover:text-cyan-200"
                      >
                        Focus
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
