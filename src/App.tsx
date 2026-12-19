import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Box,
  Compass,
  FileText,
  History,
  Home,
  LayoutDashboard,
  Layers,
  Loader2,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { BindingSitesPage } from './components/BindingSitesPage';
import { ComparePage } from './components/ComparePage';
import { ConfidencePage } from './components/ConfidencePage';
import { HistoryPage, SettingsPage } from './components/HistorySettingsPages';
import { LandingPage } from './components/LandingPage';
import { OverviewPage } from './components/OverviewPage';
import { ProteinSearchPage } from './components/ProteinSearchPage';
import { ProteinViewer3D, ProteinViewerHandle } from './components/ProteinViewer3D';
import { ReportsPage } from './components/ReportsPage';
import { ResidueAnalysisPage } from './components/ResidueAnalysisPage';
import { api } from './services/api';
import {
  ActiveAnalysisBundle,
  ActivePage,
  AiStructuralInsights,
  AnalysisHistoryEntry,
  AppSettings,
  BindingPocket,
  NearbyResidueAnalysis,
  ReportRecord,
  ResidueRecord,
} from './types/protein';

const DEFAULT_SETTINGS: AppSettings = {
  defaultCutoffA: 8.5,
  pocketGridSpacingA: 2.5,
  defaultViewerStyle: 'cartoon',
  defaultColorMode: 'plddt',
  preferAlphaFold: true,
  allowDemoFallback: true,
};

const NAV_ITEMS: Array<{ id: ActivePage; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'search', label: 'Protein Search', icon: Search },
  { id: 'viewer', label: 'Structure Viewer', icon: Box },
  { id: 'confidence', label: 'Confidence Analysis', icon: Activity },
  { id: 'pockets', label: 'Binding-Site Detection', icon: Compass },
  { id: 'residues', label: 'Residue Analysis', icon: Layers },
  { id: 'compare', label: 'Protein Comparison', icon: ArrowRightLeft },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'history', label: 'Analysis History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [showLanding, setShowLanding] = useState<boolean>(true);
  const [activePage, setActivePage] = useState<ActivePage>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [bundle, setBundle] = useState<ActiveAnalysisBundle | null>(null);
  const [history, setHistory] = useState<AnalysisHistoryEntry[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('proteinfold-settings');
      if (saved) return { ...DEFAULT_SETTINGS, ...JSON.parse(saved) };
    } catch {
      // ignore storage errors
    }
    return DEFAULT_SETTINGS;
  });

  const [selectedPocketId, setSelectedPocketId] = useState<string | null>(null);
  const [selectedResidue, setSelectedResidue] = useState<ResidueRecord | null>(null);

  const [isRunningPipeline, setIsRunningPipeline] = useState(false);
  const [pipelineStage, setPipelineStage] = useState('');
  const [pipelineError, setPipelineError] = useState<string | null>(null);

  const viewerRef = useRef<ProteinViewerHandle | null>(null);

  const refreshArchive = useCallback(async () => {
    try {
      const [hData, rData] = await Promise.all([api.getHistory(), api.getReports()]);
      setHistory(hData.history);
      setSearchHistory(hData.searchHistory);
      setReports(rData.reports);
    } catch {
      // Silently ignore initial fetch glitches
    }
  }, []);

  useEffect(() => {
    refreshArchive();
  }, [refreshArchive]);

  useEffect(() => {
    try {
      localStorage.setItem('proteinfold-settings', JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  const runAnalysis = useCallback(
    async (id: string, redirectTo?: ActivePage) => {
      setShowLanding(false);
      setIsRunningPipeline(true);
      setPipelineError(null);
      setPipelineStage(`Retrieving UniProt metadata and AlphaFold structure for ${id}...`);
      try {
        const result = await api.runAnalysis(id, {
          preferAlphaFold: settings.preferAlphaFold,
          gridSpacingA: settings.pocketGridSpacingA,
          cutoffA: settings.defaultCutoffA,
        });
        setBundle(result);
        setSelectedPocketId(result.pockets.pockets[0]?.id ?? null);
        setSelectedResidue(null);
        await refreshArchive();
        if (redirectTo) setActivePage(redirectTo);
      } catch (err) {
        setPipelineError(err instanceof Error ? err.message : 'Unable to complete protein analysis.');
        setActivePage('search');
      } finally {
        setIsRunningPipeline(false);
        setPipelineStage('');
      }
    },
    [refreshArchive, settings.defaultCutoffA, settings.pocketGridSpacingA, settings.preferAlphaFold]
  );

  const handleUploadFile = async (file: File) => {
    if (file.size > 9_500_000) {
      setPipelineError('File exceeds maximum allowed size (9.5 MB).');
      return;
    }
    setIsRunningPipeline(true);
    setPipelineError(null);
    setPipelineStage(`Parsing uploaded structure ${file.name} and running cavity scan...`);
    try {
      const content = await file.text();
      const result = await api.analyzeUploadedStructure({
        content,
        filename: file.name,
        gridSpacingA: settings.pocketGridSpacingA,
        cutoffA: settings.defaultCutoffA,
      });
      setBundle(result);
      setSelectedPocketId(result.pockets.pockets[0]?.id ?? null);
      setSelectedResidue(null);
      await refreshArchive();
      setActivePage('viewer');
    } catch (err) {
      setPipelineError(err instanceof Error ? err.message : 'Unable to parse uploaded structure file.');
    } finally {
      setIsRunningPipeline(false);
      setPipelineStage('');
    }
  };

  const handleSelectPocket = async (pocket: BindingPocket) => {
    setSelectedPocketId(pocket.id);
    if (!bundle) return;
    try {
      const updated = await api.analyzeResidues(
        bundle.structure,
        pocket,
        bundle.residues?.cutoffA ?? settings.defaultCutoffA
      );
      setBundle((prev) => (prev ? { ...prev, residues: updated } : prev));
    } catch {
      // ignore transient error
    }
  };

  const handleFocusPocketIn3D = (pocket: BindingPocket) => {
    handleSelectPocket(pocket);
    setActivePage('viewer');
    setTimeout(() => {
      viewerRef.current?.focusPoint(pocket.center);
    }, 120);
  };

  const handleRerunPockets = async (gridSpacingA: number) => {
    if (!bundle) return;
    const pockets = await api.rerunPockets({
      content: bundle.rawText,
      source: bundle.metadata.source,
      id: bundle.metadata.uniprotId,
      gridSpacingA,
    });
    const first = pockets.pockets[0] ?? null;
    const residues = first
      ? await api.analyzeResidues(bundle.structure, first, settings.defaultCutoffA)
      : null;
    setSelectedPocketId(first?.id ?? null);
    setBundle((prev) => (prev ? { ...prev, pockets, residues } : prev));
  };

  const handleCutoffChange = async (cutoffA: number) => {
    if (!bundle) return;
    const pocket =
      bundle.pockets.pockets.find((p) => p.id === selectedPocketId) ??
      bundle.pockets.pockets[0];
    if (!pocket) return;
    const updated = await api.analyzeResidues(bundle.structure, pocket, cutoffA);
    setBundle((prev) => (prev ? { ...prev, residues: updated } : prev));
  };

  const handleHighlightResidue = (res: NearbyResidueAnalysis) => {
    if (!bundle) return;
    const match = bundle.structure.residues.find((r) => r.id === res.id);
    if (match) {
      setSelectedResidue(match);
      setActivePage('viewer');
      setTimeout(() => viewerRef.current?.focusPoint([match.x, match.y, match.z]), 120);
    }
  };

  const handleInspectFromConfidence = (chainId: string, resSeq: number) => {
    if (!bundle) return;
    const match =
      bundle.structure.residues.find((r) => r.chainId === chainId && r.resSeq === resSeq) ??
      bundle.structure.residues.find((r) => r.chainId === chainId);
    if (match) {
      setSelectedResidue(match);
      setActivePage('viewer');
      setTimeout(() => viewerRef.current?.focusPoint([match.x, match.y, match.z]), 120);
    }
  };

  const handleLaunchWorkspace = (page: ActivePage = 'overview') => {
    setShowLanding(false);
    setActivePage(page);
    if (!bundle && !isRunningPipeline && page !== 'search' && page !== 'compare') {
      runAnalysis('P00533');
    }
  };

  const selectedPocket =
    bundle?.pockets.pockets.find((p) => p.id === selectedPocketId) ??
    bundle?.pockets.pockets[0] ??
    null;

  if (showLanding) {
    return (
      <LandingPage
        onLaunchWorkspace={handleLaunchWorkspace}
        onQuickAnalyzeEgfr={() => runAnalysis('P00533', 'viewer')}
      />
    );
  }

  const requiresBundle =
    activePage === 'viewer' ||
    activePage === 'confidence' ||
    activePage === 'pockets' ||
    activePage === 'residues' ||
    activePage === 'reports';

  return (
    <div className="flex min-h-screen bg-[#070B14] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-[#1A253D] bg-[#0A101D]">
        <div className="flex items-center justify-between border-b border-[#1A253D] px-5 py-4">
          <button
            type="button"
            onClick={() => setShowLanding(true)}
            className="text-left text-base font-bold tracking-tight text-white hover:text-cyan-200 transition-colors"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            ProteinFold
          </button>
          <button
            type="button"
            onClick={() => setShowLanding(true)}
            title="Return to homepage"
            className="text-slate-500 hover:text-slate-200"
          >
            <Home className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200'
                    : 'text-slate-400 hover:bg-[#111B30] hover:text-slate-100'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {bundle && (
          <div className="border-t border-[#1A253D] px-5 py-4 text-xs">
            <p className="text-[11px] text-slate-500">Active Target</p>
            <p className="mt-1 font-data font-semibold text-cyan-300">{bundle.metadata.uniprotId}</p>
            <p className="truncate text-slate-300">{bundle.metadata.geneName}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              {bundle.metadata.isDemoData ? 'Demo fallback data' : `${bundle.metadata.source.toUpperCase()} live`}
            </p>
          </div>
        )}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-[#1A253D] bg-[#0A101D]">
            <div className="flex items-center justify-between border-b border-[#1A253D] px-5 py-4">
              <span className="text-base font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                ProteinFold
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-0.5 px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-xs font-medium ${
                      active ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-400'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Workspace Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#1A253D] bg-[#080D18] px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-slate-300 hover:bg-[#111B30] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-400 min-w-0">
              <span className="truncate font-medium text-slate-200">
                {NAV_ITEMS.find((n) => n.id === activePage)?.label}
              </span>
              {bundle && (
                <>
                  <span aria-hidden="true">/</span>
                  <span className="font-data text-cyan-300 shrink-0">{bundle.metadata.uniprotId}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isRunningPipeline && (
              <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-cyan-300 whitespace-nowrap">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Analyzing...
              </span>
            )}
            <button
              type="button"
              onClick={() => setActivePage('search')}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2B3B5E] bg-[#0D1424] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/60 hover:text-white whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              Search Target
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl space-y-5">
            {/* Explicit Demo / Warning Banner if applicable */}
            {bundle?.metadata.warning && (
              <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-950/25 px-4 py-3 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <p>{bundle.metadata.warning}</p>
              </div>
            )}

            {/* Loading Gate when module needs an active structure */}
            {requiresBundle && !bundle ? (
              <div className="flex h-80 flex-col items-center justify-center rounded-lg border border-[#1E2B45] bg-[#0D1424] px-6 text-center">
                {isRunningPipeline ? (
                  <>
                    <Loader2 className="h-7 w-7 animate-spin text-cyan-300" />
                    <p className="mt-4 text-sm font-medium text-white">Running analysis pipeline</p>
                    <p className="mt-1 max-w-md text-xs text-slate-400">{pipelineStage}</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-white">No active protein structure loaded</p>
                    <p className="mt-1 max-w-md text-xs text-slate-400">
                      Search UniProt, upload a PDB/mmCIF file, or launch the EGFR (P00533) reference analysis.
                    </p>
                    <div className="mt-5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => runAnalysis('P00533')}
                        className="rounded-md bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#06101F] hover:bg-cyan-300"
                      >
                        Load EGFR (P00533)
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePage('search')}
                        className="rounded-md border border-[#2B3B5E] px-4 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/60"
                      >
                        Search Proteins
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                {activePage === 'overview' && (
                  <OverviewPage
                    bundle={bundle}
                    history={history}
                    reports={reports}
                    onNavigate={setActivePage}
                    onLoadProtein={(id) => runAnalysis(id, 'overview')}
                  />
                )}

                {activePage === 'search' && (
                  <ProteinSearchPage
                    searchHistory={searchHistory}
                    isRunningPipeline={isRunningPipeline}
                    pipelineStage={pipelineStage}
                    pipelineError={pipelineError}
                    onRunAnalysis={(id) => runAnalysis(id, 'viewer')}
                    onUploadFile={handleUploadFile}
                  />
                )}

                {activePage === 'viewer' && bundle && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <h1 className="text-2xl font-bold tracking-tight text-white">
                          3D Protein Structure Viewer
                        </h1>
                        <p className="mt-1 text-sm text-slate-400">
                          {bundle.metadata.proteinName} · Drag to orbit, scroll to zoom, click any residue to inspect properties.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {bundle.pockets.pockets.slice(0, 4).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              handleSelectPocket(p);
                              viewerRef.current?.focusPoint(p.center);
                            }}
                            className={`rounded-md border px-2.5 py-1.5 font-data transition-colors whitespace-nowrap shrink-0 ${
                              selectedPocket?.id === p.id
                                ? 'border-teal-400/60 bg-teal-500/20 text-teal-200'
                                : 'border-[#1E2B45] bg-[#0D1424] text-slate-300 hover:border-teal-500/40'
                            }`}
                          >
                            {p.id} ({p.volumeA3.toFixed(0)} Å³)
                          </button>
                        ))}
                      </div>
                    </div>

                    <ProteinViewer3D
                      ref={viewerRef}
                      structure={bundle.structure}
                      pockets={bundle.pockets.pockets}
                      selectedPocketId={selectedPocket?.id ?? null}
                      selectedResidueId={selectedResidue?.id ?? null}
                      highlightNearbyIds={bundle.residues?.residues.map((r) => r.id) ?? []}
                      onSelectResidue={(res) => setSelectedResidue(res)}
                      initialStyle={settings.defaultViewerStyle}
                      initialColorMode={settings.defaultColorMode}
                    />

                    {/* Residue Inspector Strip */}
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4 lg:col-span-7">
                        <h2 className="text-xs font-semibold text-white">Selected Residue Inspector</h2>
                        {selectedResidue ? (
                          <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                            <div>
                              <dt className="text-slate-500">Residue</dt>
                              <dd className="mt-0.5 font-data font-semibold text-cyan-300">
                                {selectedResidue.resName} {selectedResidue.resSeq}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-slate-500">Chain / Structure</dt>
                              <dd className="mt-0.5 font-data text-slate-200 capitalize">
                                {selectedResidue.chainId} · {selectedResidue.secondaryStructure}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-slate-500">
                                {bundle.confidence.isPlddtScale ? 'pLDDT' : 'B-factor'}
                              </dt>
                              <dd className="mt-0.5 font-data text-white">
                                {selectedResidue.plddt.toFixed(2)}
                              </dd>
                            </div>
                            <div>
                              <dt className="text-slate-500">Polarity / Charge</dt>
                              <dd className="mt-0.5 capitalize text-slate-200">
                                {selectedResidue.polarity} · {selectedResidue.charge}
                              </dd>
                            </div>
                            <div className="col-span-2 sm:col-span-4 text-[11px] text-slate-400 font-data">
                              Cα Coordinates (Å): X {selectedResidue.x} · Y {selectedResidue.y} · Z {selectedResidue.z} · KD Hydrophobicity {selectedResidue.hydrophobicity}
                            </div>
                          </dl>
                        ) : (
                          <p className="mt-2 text-xs text-slate-500">
                            Click directly on any amino acid along the 3D backbone to inspect coordinates, confidence score, and physicochemical properties.
                          </p>
                        )}
                      </div>

                      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-4 lg:col-span-5">
                        <h2 className="text-xs font-semibold text-white">Chain &amp; Geometry Summary</h2>
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-300">
                          <span>MW: <strong className="font-data text-white">{bundle.structure.molecularWeightKDa} kDa</strong></span>
                          <span>Rg: <strong className="font-data text-white">{bundle.structure.radiusOfGyration} Å</strong></span>
                          <span>Chains: <strong className="font-data text-white">{bundle.structure.chainIds.join(', ')}</strong></span>
                          <span>Format: <strong className="font-data text-white">{bundle.structure.format.toUpperCase()}</strong></span>
                        </div>
                        <p className="mt-2 text-[11px] text-slate-500">
                          Helix: {bundle.structure.secondaryCounts.helix} · Sheet: {bundle.structure.secondaryCounts.sheet} · Coil: {bundle.structure.secondaryCounts.coil} residues.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {activePage === 'confidence' && bundle && (
                  <ConfidencePage
                    bundle={bundle}
                    onInspectResidue={handleInspectFromConfidence}
                  />
                )}

                {activePage === 'pockets' && bundle && (
                  <BindingSitesPage
                    bundle={bundle}
                    selectedPocketId={selectedPocket?.id ?? null}
                    onSelectPocket={handleSelectPocket}
                    onFocusPocketIn3D={handleFocusPocketIn3D}
                    onRerunPockets={handleRerunPockets}
                  />
                )}

                {activePage === 'residues' && bundle && (
                  <ResidueAnalysisPage
                    bundle={bundle}
                    selectedPocket={selectedPocket}
                    onSelectPocket={handleSelectPocket}
                    onCutoffChange={handleCutoffChange}
                    onHighlightResidueIn3D={handleHighlightResidue}
                  />
                )}

                {activePage === 'compare' && (
                  <ComparePage defaultProteinA={bundle?.metadata.uniprotId || 'P00533'} />
                )}

                {activePage === 'reports' && bundle && (
                  <ReportsPage
                    bundle={bundle}
                    reports={reports}
                    onInsightsUpdated={(insights: AiStructuralInsights) =>
                      setBundle((prev) => (prev ? { ...prev, insights } : prev))
                    }
                    onReportSaved={(report: ReportRecord) => {
                      setReports((prev) => [report, ...prev]);
                    }}
                    onCapture3D={() => viewerRef.current?.captureSnapshot() ?? null}
                  />
                )}

                {activePage === 'history' && (
                  <HistoryPage
                    history={history}
                    onLoadProtein={(id) => runAnalysis(id, 'viewer')}
                    onDeleteEntry={async (id) => {
                      await api.deleteHistory(id);
                      refreshArchive();
                    }}
                  />
                )}

                {activePage === 'settings' && (
                  <SettingsPage
                    settings={settings}
                    onUpdateSettings={setSettings}
                    onHistoryCleared={refreshArchive}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
