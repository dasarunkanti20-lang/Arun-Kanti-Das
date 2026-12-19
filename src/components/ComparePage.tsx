import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRightLeft, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import { AlignmentResult } from '../types/protein';

interface ComparePageProps {
  defaultProteinA?: string;
}

export const ComparePage: React.FC<ComparePageProps> = ({ defaultProteinA = 'P00533' }) => {
  const [idA, setIdA] = useState(defaultProteinA);
  const [idB, setIdB] = useState('P15056');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    comparison: AlignmentResult;
    profileA: Array<{ index: number; resSeq: number; smoothed: number }>;
    profileB: Array<{ index: number; resSeq: number; smoothed: number }>;
    isDemoData: boolean;
  } | null>(null);

  const runCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idA.trim() || !idB.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.compareProteins(idA.trim(), idB.trim());
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Protein comparison failed.');
    } finally {
      setLoading(false);
    }
  };

  const overlayData = useMemo(() => {
    if (!result) return [];
    const maxPts = 120;
    const sample = (arr: Array<{ smoothed: number }>) => {
      const out: number[] = [];
      for (let i = 0; i < maxPts; i++) {
        const idx = Math.min(arr.length - 1, Math.floor((i / maxPts) * arr.length));
        out.push(arr[idx]?.smoothed ?? 0);
      }
      return out;
    };
    const sA = sample(result.profileA);
    const sB = sample(result.profileB);
    return Array.from({ length: maxPts }, (_, i) => ({
      pct: Math.round((i / (maxPts - 1)) * 100),
      a: sA[i],
      b: sB[i],
    }));
  }, [result]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Protein Comparison</h1>
        <p className="mt-1 text-sm text-slate-400">
          Run pairwise Needleman-Wunsch sequence alignment and compare structural compactness, secondary structure, pLDDT confidence, and pocket metrics.
        </p>
      </div>

      <form
        onSubmit={runCompare}
        className="flex flex-col gap-3 rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5 sm:flex-row sm:items-end"
      >
        <div className="flex-1">
          <label className="block text-xs text-slate-400">Protein A (UniProt or PDB ID)</label>
          <input
            type="text"
            value={idA}
            onChange={(e) => setIdA(e.target.value.toUpperCase())}
            placeholder="e.g. P00533"
            className="mt-1 w-full rounded-md border border-[#243454] bg-[#070B14] px-3 py-2 font-data text-sm text-white focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <ArrowRightLeft className="hidden h-5 w-5 shrink-0 text-slate-500 sm:mb-2.5 sm:block" />
        <div className="flex-1">
          <label className="block text-xs text-slate-400">Protein B (UniProt or PDB ID)</label>
          <input
            type="text"
            value={idB}
            onChange={(e) => setIdB(e.target.value.toUpperCase())}
            placeholder="e.g. P15056"
            className="mt-1 w-full rounded-md border border-[#243454] bg-[#070B14] px-3 py-2 font-data text-sm text-white focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-cyan-400 px-5 py-2.5 text-xs font-semibold text-[#06101F] hover:bg-cyan-300 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />}
          Compare Structures
        </button>
      </form>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/25 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-6">
          {result.isDemoData && (
            <p className="text-xs text-amber-300">
              One or both proteins used offline demonstration fallback coordinates because live external APIs were unreachable.
            </p>
          )}

          {/* Alignment Metrics */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4">
              <p className="text-xs text-slate-400">Sequence Identity</p>
              <p className="mt-1 font-data text-2xl font-semibold text-cyan-300">
                {result.comparison.sequenceIdentityPct}%
              </p>
            </div>
            <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4">
              <p className="text-xs text-slate-400">Conservative Similarity</p>
              <p className="mt-1 font-data text-2xl font-semibold text-teal-300">
                {result.comparison.sequenceSimilarityPct}%
              </p>
            </div>
            <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4">
              <p className="text-xs text-slate-400">Alignment Gaps</p>
              <p className="mt-1 font-data text-2xl font-semibold text-white">
                {result.comparison.gapCount}
              </p>
            </div>
            <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4">
              <p className="text-xs text-slate-400">Mean pLDDT Delta (A − B)</p>
              <p className="mt-1 font-data text-2xl font-semibold text-white">
                {result.comparison.plddtDelta > 0 ? `+${result.comparison.plddtDelta}` : result.comparison.plddtDelta}
              </p>
            </div>
          </div>

          {/* Normalized Confidence Profile Overlay */}
          <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
            <h2 className="text-sm font-semibold text-white">Normalized Confidence Profile Comparison</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">Smoothed confidence across normalized sequence position (0–100%)</p>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={overlayData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1A263D" />
                  <XAxis dataKey="pct" stroke="#64748B" fontSize={11} unit="%" />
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
                  <Line type="monotone" dataKey="a" name={result.comparison.proteinA.id} stroke="#22D3EE" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="b" name={result.comparison.proteinB.id} stroke="#818CF8" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Side-by-side Structural Table */}
          <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424]">
            <div className="border-b border-[#1E2B45] px-5 py-4">
              <h2 className="text-sm font-semibold text-white">Structural &amp; Pocket Metrics</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E2B45] text-[11px] text-slate-400">
                    <th className="px-5 py-3">Metric</th>
                    <th className="px-4 py-3 text-right font-data text-cyan-300">{result.comparison.proteinA.id}</th>
                    <th className="px-4 py-3 text-right font-data text-indigo-300">{result.comparison.proteinB.id}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#162036] font-data">
                  {[
                    ['Sequence Length', `${result.comparison.proteinA.length} aa`, `${result.comparison.proteinB.length} aa`],
                    ['Molecular Weight', `${result.comparison.proteinA.molecularWeightKDa} kDa`, `${result.comparison.proteinB.molecularWeightKDa} kDa`],
                    ['Radius of Gyration', `${result.comparison.proteinA.radiusOfGyration} Å`, `${result.comparison.proteinB.radiusOfGyration} Å`],
                    ['Mean pLDDT / B-factor', result.comparison.proteinA.avgPlddt.toFixed(1), result.comparison.proteinB.avgPlddt.toFixed(1)],
                    ['Helix / Sheet / Coil', `${result.comparison.proteinA.helixPct}% / ${result.comparison.proteinA.sheetPct}% / ${result.comparison.proteinA.coilPct}%`, `${result.comparison.proteinB.helixPct}% / ${result.comparison.proteinB.sheetPct}% / ${result.comparison.proteinB.coilPct}%`],
                    ['Detected Pockets', result.comparison.proteinA.pocketCount, result.comparison.proteinB.pocketCount],
                    ['Top Pocket Score', result.comparison.proteinA.topPocketScore.toFixed(3), result.comparison.proteinB.topPocketScore.toFixed(3)],
                    ['Top Pocket Volume', `${result.comparison.proteinA.topPocketVolume.toFixed(0)} Å³`, `${result.comparison.proteinB.topPocketVolume.toFixed(0)} Å³`],
                  ].map(([label, aVal, bVal]) => (
                    <tr key={String(label)} className="hover:bg-[#111B30]/60">
                      <td className="px-5 py-2.5 font-sans text-slate-300">{label}</td>
                      <td className="px-4 py-2.5 text-right text-slate-100">{aVal}</td>
                      <td className="px-4 py-2.5 text-right text-slate-100">{bVal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Alignment Preview */}
          <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
            <h2 className="text-sm font-semibold text-white">Pairwise Alignment Excerpt</h2>
            <p className="mt-1 text-xs text-slate-400">{result.comparison.alignmentNote}</p>
            <div className="mt-3 overflow-x-auto rounded-md border border-[#1A253D] bg-[#070B14] p-4 font-data text-[11px] leading-relaxed">
              <div className="whitespace-pre text-cyan-300">A  {result.comparison.alignedPreviewA.slice(0, 90)}</div>
              <div className="whitespace-pre text-slate-500">   {result.comparison.alignedMatchLine.slice(0, 90)}</div>
              <div className="whitespace-pre text-indigo-300">B  {result.comparison.alignedPreviewB.slice(0, 90)}</div>
            </div>
            {result.comparison.sharedResidueMotifs.length > 0 && (
              <p className="mt-3 text-xs text-slate-400">
                Shared 4-mer motifs:{' '}
                <span className="font-data text-slate-200">
                  {result.comparison.sharedResidueMotifs.join(' · ')}
                </span>
              </p>
            )}
            <p className="mt-2 text-[11px] text-slate-500">{result.comparison.structuralComparisonNote}</p>
          </div>
        </div>
      )}
    </div>
  );
};
