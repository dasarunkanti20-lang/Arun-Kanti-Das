import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Search,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import { ProteinSearchResult } from '../types/protein';

interface ProteinSearchPageProps {
  searchHistory: string[];
  isRunningPipeline: boolean;
  pipelineStage: string;
  pipelineError: string | null;
  onRunAnalysis: (id: string) => void;
  onUploadFile: (file: File) => void;
}

const SUGGESTED_TARGETS = [
  { id: 'P00533', label: 'EGFR', note: 'Receptor tyrosine kinase' },
  { id: 'P04637', label: 'TP53', note: 'Tumor antigen p53' },
  { id: 'P15056', label: 'BRAF', note: 'Serine/threonine kinase' },
  { id: 'P01116', label: 'KRAS', note: 'GTPase molecular switch' },
  { id: '1M17', label: 'PDB: 1M17', note: 'EGFR kinase crystal' },
];

export const ProteinSearchPage: React.FC<ProteinSearchPageProps> = ({
  searchHistory,
  isRunningPipeline,
  pipelineStage,
  pipelineError,
  onRunAnalysis,
  onUploadFile,
}) => {
  const [query, setQuery] = useState('P00533');
  const [results, setResults] = useState<ProteinSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [isDemoResults, setIsDemoResults] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const executeSearch = async (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setSearching(true);
    setError(null);
    setWarning(null);
    try {
      const data = await api.searchProteins(clean);
      setResults(data.results);
      setIsDemoResults(data.isDemoData);
      if (data.warning) setWarning(data.warning);
      if (data.results.length === 0) {
        setError(`No UniProt or RCSB PDB entries matched "${clean}". Try an accession ID like P00533 or gene name like BRAF.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Protein search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(query);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onUploadFile(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Protein Search &amp; Retrieval</h1>
        <p className="mt-1 text-sm text-slate-400">
          Search UniProt by accession ID, protein name, gene symbol, PDB ID, or amino acid sequence motif — or upload a local PDB/mmCIF structure file.
        </p>
      </div>

      {/* Search Bar & Upload */}
      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter UniProt ID (e.g. P00533), protein name, PDB ID (1M17), or AA sequence..."
              className="w-full rounded-md border border-[#243454] bg-[#070B14] py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-cyan-400 px-5 py-2.5 text-sm font-semibold text-[#06101F] transition-colors hover:bg-cyan-300 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Search
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 rounded-md border border-[#2B3B5E] bg-[#111B30] px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-400/50 hover:text-white whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" />
            Upload PDB/mmCIF
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdb,.cif,.mmcif,.ent"
            onChange={handleFileChange}
            className="hidden"
          />
        </form>

        {/* Suggested Targets & Search History */}
        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <span className="text-slate-500">Quick targets:</span>
          {SUGGESTED_TARGETS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setQuery(t.id);
                executeSearch(t.id);
              }}
              className="text-slate-300 transition-colors hover:text-cyan-300"
            >
              <span className="font-data font-medium text-cyan-300">{t.id}</span>{' '}
              <span className="text-slate-500">{t.label}</span>
            </button>
          ))}
        </div>

        {searchHistory.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#1A253D] pt-3 text-[11px] text-slate-500">
            <span>Recent searches:</span>
            {searchHistory.slice(0, 8).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setQuery(term);
                  executeSearch(term);
                }}
                className="font-data text-slate-400 hover:text-cyan-300"
              >
                {term}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Live Pipeline Status */}
      {(isRunningPipeline || pipelineError) && (
        <div
          className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-xs ${
            pipelineError
              ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
              : 'border-cyan-500/40 bg-cyan-950/25 text-cyan-100'
          }`}
        >
          {pipelineError ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-cyan-300" />
          )}
          <div>
            <p className="font-medium">
              {pipelineError ? 'Pipeline Error' : 'Running Structural Analysis Pipeline'}
            </p>
            <p className="mt-0.5 text-slate-300">
              {pipelineError || pipelineStage}
            </p>
          </div>
        </div>
      )}

      {warning && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-950/25 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <p>{warning}</p>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/25 px-4 py-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Results List */}
      <div className="space-y-3">
        {isDemoResults && results.length > 0 && (
          <p className="text-xs text-amber-300">
            Showing offline reference catalog entries (live UniProt endpoint unreachable).
          </p>
        )}

        {results.map((item) => (
          <div
            key={`${item.uniprotId}-${item.entryName}`}
            className="flex flex-col justify-between gap-4 rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5 transition-colors hover:border-[#2C3E61] lg:flex-row lg:items-center"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                <span className="font-data text-sm font-semibold text-cyan-300">{item.uniprotId}</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-200">{item.geneName}</span>
                <span aria-hidden="true">·</span>
                <span>{item.organism}</span>
                {item.sequenceLength > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-data">{item.sequenceLength} aa</span>
                  </>
                )}
              </div>
              <h3 className="mt-1.5 text-base font-semibold text-white">{item.proteinName}</h3>
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-400">
                {item.functionSummary}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2
                    className={`h-3.5 w-3.5 ${item.hasAlphaFold ? 'text-teal-400' : 'text-slate-600'}`}
                  />
                  {item.hasAlphaFold ? 'AlphaFold DB available' : 'No AlphaFold xref listed'}
                </span>
                {item.pdbIds.length > 0 && (
                  <span className="font-data text-slate-500">
                    RCSB PDB: {item.pdbIds.slice(0, 5).join(', ')}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isRunningPipeline}
                onClick={() => onRunAnalysis(item.uniprotId)}
                className="inline-flex items-center gap-2 rounded-md bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#06101F] transition-colors hover:bg-cyan-300 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Launch Analysis
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
