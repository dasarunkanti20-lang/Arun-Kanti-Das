import React from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Box,
  Compass,
  Database,
  FileText,
  Layers,
  Microscope,
  Search,
  ShieldCheck,
} from 'lucide-react';

interface LandingPageProps {
  onLaunchWorkspace: (page?: 'overview' | 'search' | 'compare') => void;
  onQuickAnalyzeEgfr: () => void;
}

const FEATURES = [
  {
    icon: Box,
    title: 'Interactive 3D Molecular Viewer',
    description:
      'Inspect real AlphaFold DB and RCSB PDB structures in WebGL with ribbon, ball-and-stick, Cα trace, and translucent surface styles colored by pLDDT, chain, or hydrophobicity.',
  },
  {
    icon: BarChart3,
    title: 'Confidence & PAE Diagnostics',
    description:
      'Evaluate residue-wise pLDDT distributions across canonical AlphaFold tiers and explore interactive Predicted Aligned Error heatmaps with exact inter-residue uncertainty.',
  },
  {
    icon: Compass,
    title: 'Geometric Binding-Site Detection',
    description:
      'Identify recessed cavities directly from atomic coordinates using a 7-axis protein-solvent-protein concavity grid, measuring enclosure, volume (Å³), and lining chemistry.',
  },
  {
    icon: Layers,
    title: 'Residue Neighborhood Analysis',
    description:
      'Configure spatial distance cutoffs (3.5–18 Å) around candidate pockets to inspect polarity, Kyte-Doolittle hydrophobicity, charge state, and H-bond donor/acceptor potential.',
  },
  {
    icon: Database,
    title: 'Live UniProt, AlphaFold & RCSB',
    description:
      'Query proteins by accession ID, gene symbol, name, PDB code, or sequence motif, with version-resilient AlphaFold DB fetching and custom PDB/mmCIF upload.',
  },
  {
    icon: FileText,
    title: 'Publication-Ready PDF & CSV Reports',
    description:
      'Export downloadable multi-page PDF reports embedding 3D structure snapshots, confidence tables, cavity rankings, cautious AI synthesis, and full scientific citations.',
  },
];

const WORKFLOW_STEPS = [
  {
    num: '01',
    title: 'Retrieve & Validate',
    text: 'Look up target metadata from UniProt and pull live predicted coordinates from AlphaFold DB or experimental RCSB PDB entries.',
  },
  {
    num: '02',
    title: 'Parse Structure',
    text: 'Extract chains, residue numbering, backbone geometry, missing-residue gaps, secondary structure, and per-atom pLDDT or B-factor values.',
  },
  {
    num: '03',
    title: 'Score Confidence',
    text: 'Categorize local model certainty and render Predicted Aligned Error matrices to flag flexible loops before pocket interpretation.',
  },
  {
    num: '04',
    title: 'Detect Cavities',
    text: 'Scan solvent-accessible voxels with a 7-axis enclosure grid to rank candidate pockets by volume, concavity, and hydrophobicity.',
  },
  {
    num: '05',
    title: 'Inspect & Export',
    text: 'Cross-link nearby residues in the 3D viewer, generate evidence-grounded structural observations, and export PDF or CSV tables.',
  },
];

const APPLICATIONS = [
  {
    title: 'Early-Stage Target Assessment',
    body: 'Assess fold reliability and inter-domain flexibility of novel drug targets before investing in homology modeling or docking campaigns.',
  },
  {
    title: 'Academic Bioinformatics Projects',
    body: 'Explore real protein architecture—starting with EGFR (P00533), p53, BRAF, or KRAS—inside a unified, reproducible analysis workbench.',
  },
  {
    title: 'Comparative Structural Studies',
    body: 'Align homologous protein sequences side by side while comparing secondary structure ratios, compactness, pLDDT profiles, and cavity volumes.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onLaunchWorkspace,
  onQuickAnalyzeEgfr,
}) => {
  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#1A253D] bg-[#070B14]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            ProteinFold
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#platform" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Platform
            </a>
            <a href="#workflow" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Workflow
            </a>
            <a href="#science" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Science
            </a>
            <a href="#references" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              References
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onLaunchWorkspace('overview')}
            className="inline-flex items-center gap-2 rounded-md bg-cyan-400 px-4 py-2 text-xs font-semibold text-[#06101F] transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0"
          >
            Open Workspace
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="relative overflow-hidden border-b border-[#1A253D]">
        <div className="pointer-events-none absolute inset-0">
          <img
            src="/src/assets/images/hero_protein_backdrop_1797652117530.jpg"
            alt="Three-dimensional protein alpha-helix ribbon architecture"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#070B14] via-[#070B14]/82 to-[#070B14]/55" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-transparent to-[#070B14]/45" />
        </div>

        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-6 py-20 lg:grid-cols-12 lg:py-28">
          <div className="lg:col-span-7">
            <p className="text-xs font-medium tracking-wide text-cyan-300">
              AlphaFold DB · UniProt REST · RCSB PDB
            </p>
            <h1 className="mt-4 max-w-2xl text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[56px]">
              Unlock the Hidden Architecture of Proteins
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              AI-powered protein structure intelligence and binding-site discovery, powered by AlphaFold. Retrieve real coordinates, inspect pLDDT and PAE confidence, map concave cavities, and export research-grade reports.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onQuickAnalyzeEgfr}
                className="inline-flex items-center gap-2 rounded-md bg-cyan-400 px-5 py-3 text-sm font-semibold text-[#06101F] transition-colors hover:bg-cyan-300 whitespace-nowrap shrink-0"
              >
                Get Started with EGFR
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => onLaunchWorkspace('overview')}
                className="inline-flex items-center gap-2 rounded-md border border-[#2B3B5E] bg-[#0D1424]/80 px-5 py-3 text-sm font-medium text-slate-100 transition-colors hover:border-cyan-400/60 hover:text-white whitespace-nowrap shrink-0"
              >
                Explore Platform
              </button>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
              <span>Live PDB &amp; mmCIF parsing</span>
              <span aria-hidden="true">·</span>
              <span>7-axis geometric pocket detection</span>
              <span aria-hidden="true">·</span>
              <span>Zero fabricated affinity claims</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-xl border border-[#1E2B45] bg-[#0B1222]/90 p-6">
              <div className="flex items-center justify-between border-b border-[#1A253D] pb-4">
                <div>
                  <p className="text-xs text-slate-400">Reference Target</p>
                  <p className="mt-0.5 text-lg font-semibold text-white">EGFR · P00533</p>
                </div>
                <span className="font-data text-xs text-cyan-300">Homo sapiens</span>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                <div>
                  <dt className="text-xs text-slate-400">Protein Family</dt>
                  <dd className="mt-0.5 font-medium text-slate-100">Receptor Tyrosine Kinase</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Sequence Length</dt>
                  <dd className="mt-0.5 font-data font-medium text-slate-100">1,210 aa</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Structure Sources</dt>
                  <dd className="mt-0.5 font-medium text-slate-100">AlphaFold DB &amp; RCSB</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-400">Crystal References</dt>
                  <dd className="mt-0.5 font-data font-medium text-slate-100">1M17 · 2ITY · 4HJO</dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={onQuickAnalyzeEgfr}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-md border border-cyan-500/40 bg-cyan-500/10 py-2.5 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/20"
              >
                <Search className="h-3.5 w-3.5" />
                Launch Full P00533 Analysis Pipeline
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section id="platform" className="mx-auto max-w-7xl px-6 py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-cyan-300">Core Capabilities</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
            Built for rigorous structural bioinformatics
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Every analytical chart, residue table, and pocket coordinate in ProteinFold Intelligence is computed directly from retrieved or uploaded molecular structures.
          </p>
        </div>

        <div className="mt-12 grid grid-cols-1 gap-x-8 gap-y-10 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="border-t border-[#1E2B45] pt-6">
                <Icon className="h-5 w-5 text-cyan-300" />
                <h3 className="mt-4 text-base font-semibold text-white">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="border-y border-[#1A253D] bg-[#0A101D]">
        <div className="mx-auto max-w-7xl px-6 py-20">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-xl">
              <p className="text-xs font-medium text-cyan-300">End-to-End Pipeline</p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
                How the analysis workflow runs
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onLaunchWorkspace('search')}
              className="inline-flex items-center gap-2 text-sm font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap shrink-0"
            >
              Search any protein
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-5">
            {WORKFLOW_STEPS.map((s) => (
              <div key={s.num} className="flex flex-col border-t border-[#243454] pt-5">
                <span className="font-data text-xs font-semibold text-teal-300">{s.num}</span>
                <h3 className="mt-2 text-sm font-semibold text-white">{s.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Scientific Integrity & Applications */}
      <section id="science" className="mx-auto max-w-7xl px-6 py-20">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-300">
              <ShieldCheck className="h-4 w-4" />
              Scientific Integrity Principles
            </div>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-white">
              Transparent predictions, never overstated claims
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              ProteinFold Intelligence distinguishes computed model confidence from experimental proof. AlphaFold pLDDT evaluates predicted Cα coordinate accuracy—not binding affinity or catalytic efficacy—and candidate pockets represent geometric concavities rather than confirmed ligand binding sites.
            </p>
            <div className="mt-6 space-y-2 border-t border-[#1E2B45] pt-5 text-xs text-slate-300">
              <p><strong className="text-white">Data stack:</strong> UniProt REST API · AlphaFold DB Prediction API · RCSB PDB</p>
              <p><strong className="text-white">Visualization:</strong> Three.js WebGL molecular engine · Recharts analytics · HTML5 PAE Canvas</p>
              <p><strong className="text-white">Synthesis:</strong> Server-side Gemini reasoning grounded strictly in computed metrics</p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 gap-6 sm:grid-cols-3">
            {APPLICATIONS.map((app) => (
              <div
                key={app.title}
                className="flex flex-col rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5"
              >
                <Microscope className="h-4 w-4 text-cyan-300" />
                <h3 className="mt-4 text-sm font-semibold text-white">{app.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-400">{app.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer with References */}
      <footer id="references" className="border-t border-[#1A253D] bg-[#060A12]">
        <div className="mx-auto max-w-7xl px-6 py-12">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="md:col-span-4">
              <p className="text-base font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                ProteinFold Intelligence
              </p>
              <p className="mt-2 max-w-xs text-xs leading-relaxed text-slate-400">
                Structural bioinformatics workspace for AlphaFold confidence analysis, geometric cavity discovery, and reproducible report generation.
              </p>
            </div>

            <div className="md:col-span-8">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                <BookOpen className="h-3.5 w-3.5 text-cyan-300" />
                Primary Scientific References
              </div>
              <ul className="mt-3 space-y-1.5 text-xs leading-relaxed text-slate-400">
                <li>Jumper, J. et al. Highly accurate protein structure prediction with AlphaFold. <em>Nature</em> 596, 583–589 (2021).</li>
                <li>Varadi, M. et al. AlphaFold Protein Structure Database: massively expanding the structural coverage of protein-sequence space. <em>Nucleic Acids Research</em> (2022–2024).</li>
                <li>The UniProt Consortium. UniProt: the Universal Protein Knowledgebase. <em>Nucleic Acids Research</em> (2023).</li>
                <li>Berman, H. M. et al. The Protein Data Bank. <em>Nucleic Acids Research</em> 28, 235–242 (2000).</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#1A253D] pt-6 text-xs text-slate-500">
            <span>ProteinFold Intelligence · Computational structural analysis platform</span>
            <div className="flex items-center gap-5">
              <button type="button" onClick={() => onLaunchWorkspace('overview')} className="hover:text-slate-300">
                Dashboard
              </button>
              <button type="button" onClick={() => onLaunchWorkspace('search')} className="hover:text-slate-300">
                Protein Search
              </button>
              <button type="button" onClick={() => onLaunchWorkspace('compare')} className="hover:text-slate-300">
                Compare
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};
