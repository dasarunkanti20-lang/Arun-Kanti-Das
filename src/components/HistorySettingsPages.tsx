import React, { useState } from 'react';
import { BookOpen, Search, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import {
  AnalysisHistoryEntry,
  AppSettings,
  ViewerColorMode,
  ViewerStyle,
} from '../types/protein';

interface HistoryPageProps {
  history: AnalysisHistoryEntry[];
  onLoadProtein: (id: string) => void;
  onDeleteEntry: (id: string) => void;
}

export const HistoryPage: React.FC<HistoryPageProps> = ({
  history,
  onLoadProtein,
  onDeleteEntry,
}) => {
  const [filter, setFilter] = useState('');
  const filtered = history.filter((h) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      h.uniprotId.toLowerCase().includes(q) ||
      h.proteinName.toLowerCase().includes(q) ||
      h.geneName.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Analysis History</h1>
          <p className="mt-1 text-sm text-slate-400">
            Reload previous protein analyses or manage persisted session entries.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search history..."
            className="w-full rounded-md border border-[#1E2B45] bg-[#0D1424] py-2 pl-8 pr-3 text-xs text-slate-200 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E2B45] text-[11px] text-slate-400">
                <th className="px-5 py-3">Accession</th>
                <th className="px-4 py-3">Protein</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3 text-right">Length</th>
                <th className="px-4 py-3 text-right">Avg Score</th>
                <th className="px-4 py-3 text-right">Pockets</th>
                <th className="px-4 py-3 text-right">Analyzed</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#162036]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-10 text-center text-slate-500">
                    No saved analyses match your query.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#111B30]/60">
                    <td className="px-5 py-3 font-data font-semibold text-cyan-300">
                      {item.uniprotId}
                    </td>
                    <td className="max-w-[260px] truncate px-4 py-3 text-slate-200">
                      {item.proteinName}
                    </td>
                    <td className="px-4 py-3 text-slate-400">
                      {item.isDemoData ? 'Demo fallback' : item.source.toUpperCase()}
                    </td>
                    <td className="px-4 py-3 text-right font-data text-slate-300">
                      {item.sequenceLength} aa
                    </td>
                    <td className="px-4 py-3 text-right font-data text-slate-200">
                      {item.avgPlddt.toFixed(1)}
                    </td>
                    <td className="px-4 py-3 text-right font-data text-teal-300">
                      {item.pocketCount}
                    </td>
                    <td className="px-4 py-3 text-right font-data text-slate-400">
                      {new Date(item.analyzedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onLoadProtein(item.uniprotId)}
                          className="font-medium text-cyan-300 hover:text-cyan-200"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(item.id)}
                          aria-label={`Delete ${item.uniprotId}`}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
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

interface SettingsPageProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onHistoryCleared: () => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onUpdateSettings,
  onHistoryCleared,
}) => {
  const [notice, setNotice] = useState<string | null>(null);

  const handleClearCache = async () => {
    await api.clearCache();
    setNotice('In-memory structure cache cleared.');
  };

  const handleResetHistory = async () => {
    await api.resetHistory();
    onHistoryCleared();
    setNotice('Saved analysis history and report archive reset.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Settings &amp; Attribution</h1>
        <p className="mt-1 text-sm text-slate-400">
          Configure default structure retrieval, pocket detection resolution, and 3D viewer preferences.
        </p>
      </div>

      {notice && (
        <div className="rounded-md border border-teal-500/40 bg-teal-950/30 px-4 py-2.5 text-xs text-teal-200">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
          <h2 className="text-sm font-semibold text-white">Analysis Defaults</h2>

          <label className="block text-xs">
            <span className="text-slate-400">Default Residue Distance Cutoff (Å)</span>
            <input
              type="number"
              min={4}
              max={16}
              step={0.5}
              value={settings.defaultCutoffA}
              onChange={(e) =>
                onUpdateSettings({ ...settings, defaultCutoffA: Number(e.target.value) || 8.5 })
              }
              className="mt-1.5 w-full rounded-md border border-[#243454] bg-[#070B14] px-3 py-2 font-data text-slate-200 focus:border-cyan-400 focus:outline-none"
            />
          </label>

          <label className="block text-xs">
            <span className="text-slate-400">Default Pocket Grid Spacing (Å)</span>
            <select
              value={settings.pocketGridSpacingA}
              onChange={(e) =>
                onUpdateSettings({ ...settings, pocketGridSpacingA: Number(e.target.value) })
              }
              className="mt-1.5 w-full rounded-md border border-[#243454] bg-[#070B14] px-3 py-2 font-data text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value={2.0}>2.0 Å (Finer, slower)</option>
              <option value={2.5}>2.5 Å (Balanced default)</option>
              <option value={3.0}>3.0 Å (Faster)</option>
            </select>
          </label>

          <label className="flex items-center justify-between gap-4 border-t border-[#1A253D] pt-4 text-xs">
            <div>
              <p className="font-medium text-slate-200">Prefer AlphaFold DB over RCSB PDB</p>
              <p className="text-slate-500">Fetch predicted full-length models and PAE matrices first.</p>
            </div>
            <input
              type="checkbox"
              checked={settings.preferAlphaFold}
              onChange={(e) =>
                onUpdateSettings({ ...settings, preferAlphaFold: e.target.checked })
              }
              className="h-4 w-4 accent-cyan-400"
            />
          </label>
        </div>

        <div className="space-y-4 rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
          <h2 className="text-sm font-semibold text-white">3D Viewer Preferences</h2>

          <label className="block text-xs">
            <span className="text-slate-400">Default Representation</span>
            <select
              value={settings.defaultViewerStyle}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  defaultViewerStyle: e.target.value as ViewerStyle,
                })
              }
              className="mt-1.5 w-full rounded-md border border-[#243454] bg-[#070B14] px-3 py-2 text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="cartoon">Ribbon / Cartoon</option>
              <option value="ball-stick">Ball &amp; Stick</option>
              <option value="surface">Molecular Surface</option>
              <option value="ca-trace">Cα Trace</option>
            </select>
          </label>

          <label className="block text-xs">
            <span className="text-slate-400">Default Color Scheme</span>
            <select
              value={settings.defaultColorMode}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  defaultColorMode: e.target.value as ViewerColorMode,
                })
              }
              className="mt-1.5 w-full rounded-md border border-[#243454] bg-[#070B14] px-3 py-2 text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              <option value="plddt">AlphaFold pLDDT Confidence</option>
              <option value="chain">Chain ID</option>
              <option value="secondary">Secondary Structure</option>
              <option value="hydrophobicity">Kyte-Doolittle Hydrophobicity</option>
            </select>
          </label>

          <div className="flex flex-wrap gap-3 border-t border-[#1A253D] pt-4">
            <button
              type="button"
              onClick={handleClearCache}
              className="rounded-md border border-[#2B3B5E] bg-[#111B30] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50"
            >
              Clear Structure Cache
            </button>
            <button
              type="button"
              onClick={handleResetHistory}
              className="rounded-md border border-rose-500/40 bg-rose-950/30 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-950/50"
            >
              Reset Saved History
            </button>
          </div>
        </div>
      </div>

      {/* Data Attribution & Scientific References */}
      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <BookOpen className="h-4 w-4 text-cyan-300" />
          Data Sources &amp; Methodology Notes
        </div>
        <ul className="mt-3 space-y-2 text-xs leading-relaxed text-slate-400">
          <li><strong className="text-slate-200">UniProt REST API:</strong> Official protein names, gene symbols, taxonomy, functional summaries, sequences, and cross-references.</li>
          <li><strong className="text-slate-200">AlphaFold Protein Structure Database:</strong> Version-resilient lookup via <code>/api/prediction/:uniprotId</code> retrieving predicted coordinates and PAE JSON when available.</li>
          <li><strong className="text-slate-200">RCSB Protein Data Bank:</strong> Experimental crystal/cryo-EM structures loaded for PDB queries or when AlphaFold models are absent.</li>
          <li><strong className="text-slate-200">Cavity Detection:</strong> Real 3D solvent-accessible 7-axis protein-solvent-protein concavity grid run server-side over parsed heavy-atom coordinates. Scores reflect geometry and hydrophobicity—not binding free energy or affinity.</li>
        </ul>
      </div>
    </div>
  );
};
