import React, { useMemo, useState } from 'react';
import { Download, Eye, Info, Loader2 } from 'lucide-react';
import {
  ActiveAnalysisBundle,
  BindingPocket,
  NearbyResidueAnalysis,
} from '../types/protein';
import { exportResiduesCsv } from '../utils/exportUtils';

interface ResidueAnalysisPageProps {
  bundle: ActiveAnalysisBundle;
  selectedPocket: BindingPocket | null;
  onSelectPocket: (pocket: BindingPocket) => void;
  onCutoffChange: (cutoffA: number) => Promise<void>;
  onHighlightResidueIn3D: (residue: NearbyResidueAnalysis) => void;
}

export const ResidueAnalysisPage: React.FC<ResidueAnalysisPageProps> = ({
  bundle,
  selectedPocket,
  onSelectPocket,
  onCutoffChange,
  onHighlightResidueIn3D,
}) => {
  const { pockets, residues, metadata } = bundle;
  const [cutoff, setCutoff] = useState(residues?.cutoffA ?? 8.5);
  const [polarityFilter, setPolarityFilter] = useState<string>('all');
  const [loading, setLoading] = useState(false);

  const filtered = useMemo(() => {
    const list = residues?.residues ?? [];
    if (polarityFilter === 'all') return list;
    if (polarityFilter === 'hbond') return list.filter((r) => r.hbondDonor || r.hbondAcceptor);
    return list.filter((r) => r.polarity === polarityFilter);
  }, [residues, polarityFilter]);

  const applyCutoff = async (val: number) => {
    setCutoff(val);
    setLoading(true);
    try {
      await onCutoffChange(val);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Binding Residue Analysis</h1>
          <p className="mt-1 text-sm text-slate-400">
            Distance-based neighborhood characterization around candidate pocket centroids.
          </p>
        </div>

        <button
          type="button"
          disabled={!residues || residues.residues.length === 0}
          onClick={() =>
            residues && exportResiduesCsv(metadata.uniprotId, residues.pocketId, residues.residues)
          }
          className="inline-flex items-center gap-1.5 rounded-md bg-cyan-400 px-3.5 py-2 text-xs font-semibold text-[#06101F] hover:bg-cyan-300 disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Export Residues CSV
        </button>
      </div>

      <div className="flex items-start gap-3 rounded-lg border border-[#1E2B45] bg-[#0B1222] px-4 py-3 text-xs text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <p>
          Spatial proximity within the chosen radius identifies candidate lining residues. Proximity alone does not prove hydrogen bonding, salt bridges, or direct ligand binding.
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#1E2B45] bg-[#0D1424] px-5 py-4">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <label className="block text-[11px] text-slate-400">Target Pocket</label>
            <select
              value={selectedPocket?.id ?? ''}
              onChange={(e) => {
                const p = pockets.pockets.find((x) => x.id === e.target.value);
                if (p) onSelectPocket(p);
              }}
              className="mt-1 rounded-md border border-[#243454] bg-[#070B14] px-3 py-1.5 font-data text-xs text-teal-300 focus:border-cyan-400 focus:outline-none"
            >
              {pockets.pockets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · Score {p.predictionScore.toFixed(2)} · {p.volumeA3.toFixed(0)} Å³
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[210px]">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Distance Cutoff</span>
              <span className="font-data text-cyan-300">
                {loading && <Loader2 className="mr-1 inline h-3 w-3 animate-spin" />}
                {cutoff.toFixed(1)} Å
              </span>
            </div>
            <input
              type="range"
              min={4}
              max={16}
              step={0.5}
              value={cutoff}
              onChange={(e) => setCutoff(Number(e.target.value))}
              onMouseUp={(e) => applyCutoff(Number((e.target as HTMLInputElement).value))}
              onTouchEnd={(e) => applyCutoff(Number((e.target as HTMLInputElement).value))}
              className="mt-2 w-full accent-cyan-400"
            />
          </div>
        </div>

        {/* Interactive filter bar */}
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#070B14] p-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'hydrophobic', label: 'Hydrophobic' },
            { id: 'polar', label: 'Polar' },
            { id: 'charged', label: 'Charged' },
            { id: 'hbond', label: 'H-Bond Potential' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setPolarityFilter(f.id)}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                polarityFilter === f.id
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Counts */}
      {residues && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] px-4 py-3">
            <p className="text-[11px] text-slate-400">Residues ≤ {residues.cutoffA} Å</p>
            <p className="mt-1 font-data text-2xl font-semibold text-white">{residues.totalFound}</p>
          </div>
          <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] px-4 py-3">
            <p className="text-[11px] text-slate-400">Hydrophobic</p>
            <p className="mt-1 font-data text-2xl font-semibold text-amber-300">{residues.hydrophobicCount}</p>
          </div>
          <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] px-4 py-3">
            <p className="text-[11px] text-slate-400">Charged / Polar</p>
            <p className="mt-1 font-data text-2xl font-semibold text-sky-300">
              {residues.chargedCount} / {residues.polarCount}
            </p>
          </div>
          <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] px-4 py-3">
            <p className="text-[11px] text-slate-400">H-Bond Donors/Acceptors</p>
            <p className="mt-1 font-data text-2xl font-semibold text-teal-300">
              {residues.hbondPotentialCount}
            </p>
          </div>
        </div>
      )}

      {/* Interactive Table */}
      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E2B45] text-[11px] text-slate-400">
                <th className="px-5 py-3">Residue</th>
                <th className="px-4 py-3">Chain</th>
                <th className="px-4 py-3 text-right">Distance (Å)</th>
                <th className="px-4 py-3">Class</th>
                <th className="px-4 py-3 text-right">KD Hydrophob.</th>
                <th className="px-4 py-3">Charge</th>
                <th className="px-4 py-3">H-Bond</th>
                <th className="px-4 py-3 text-right">pLDDT</th>
                <th className="px-4 py-3 text-right">3D</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#162036]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-8 text-center text-slate-500">
                    No residues match the selected pocket and filter criteria.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr key={r.id} className="transition-colors hover:bg-[#111B30]/70">
                    <td className="px-5 py-2.5 font-data font-semibold text-white">
                      {r.resName} {r.resSeq}
                    </td>
                    <td className="px-4 py-2.5 font-data text-slate-300">{r.chainId}</td>
                    <td className="px-4 py-2.5 text-right font-data text-cyan-300">
                      {r.distanceA.toFixed(2)}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-slate-300">{r.polarity}</td>
                    <td className="px-4 py-2.5 text-right font-data text-slate-300">
                      {r.hydrophobicity > 0 ? `+${r.hydrophobicity.toFixed(1)}` : r.hydrophobicity.toFixed(1)}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-slate-300">{r.charge}</td>
                    <td className="px-4 py-2.5 font-data text-slate-400">
                      {r.hbondDonor && r.hbondAcceptor
                        ? 'Donor / Acceptor'
                        : r.hbondDonor
                        ? 'Donor'
                        : r.hbondAcceptor
                        ? 'Acceptor'
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-data text-slate-200">
                      {r.plddt.toFixed(1)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => onHighlightResidueIn3D(r)}
                        className="inline-flex items-center gap-1 font-medium text-cyan-300 hover:text-cyan-200"
                      >
                        <Eye className="h-3.5 w-3.5" />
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
