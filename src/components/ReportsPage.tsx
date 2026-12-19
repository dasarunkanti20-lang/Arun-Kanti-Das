import React, { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Download,
  FileDown,
  FileText,
  Loader2,
} from 'lucide-react';
import { api } from '../services/api';
import {
  ActiveAnalysisBundle,
  AiStructuralInsights,
  ReportRecord,
} from '../types/protein';
import {
  exportPocketsCsv,
  exportResiduesCsv,
  exportStructurePdb,
  generatePdfReport,
} from '../utils/exportUtils';

interface ReportsPageProps {
  bundle: ActiveAnalysisBundle;
  reports: ReportRecord[];
  onInsightsUpdated: (insights: AiStructuralInsights) => void;
  onReportSaved: (report: ReportRecord) => void;
  onCapture3D?: () => string | null;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({
  bundle,
  reports,
  onInsightsUpdated,
  onReportSaved,
  onCapture3D,
}) => {
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [savingPdf, setSavingPdf] = useState(false);

  const handleGenerateInsights = async () => {
    setGeneratingAi(true);
    setAiError(null);
    try {
      const insights = await api.generateInsights(bundle);
      onInsightsUpdated(insights);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Unable to generate AI structural observations right now.'
      );
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleDownloadPdf = async () => {
    setSavingPdf(true);
    try {
      const snapshot = onCapture3D ? onCapture3D() : null;
      generatePdfReport(bundle, snapshot);
      const saved = await api.saveReport({
        uniprotId: bundle.metadata.uniprotId,
        proteinName: bundle.metadata.proteinName,
        geneName: bundle.metadata.geneName,
        organism: bundle.metadata.organism,
        source: bundle.metadata.source,
        isDemoData: bundle.metadata.isDemoData,
        avgPlddt: bundle.confidence.averagePlddt,
        pocketCount: bundle.pockets.pockets.length,
        topPocketScore: bundle.pockets.pockets[0]?.predictionScore ?? 0,
        summaryText:
          bundle.insights?.executiveSummary ||
          `Confidence avg ${bundle.confidence.averagePlddt.toFixed(1)}, ${bundle.pockets.pockets.length} geometric pockets scanned.`,
        insights: bundle.insights,
      });
      onReportSaved(saved);
    } finally {
      setSavingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Analysis Reports</h1>
          <p className="mt-1 text-sm text-slate-400">
            Generate structured PDF reports, synthesize evidence-grounded observations, and export raw CSV or PDB files for{' '}
            <span className="font-data text-cyan-300">{bundle.metadata.uniprotId}</span>.
          </p>
        </div>

        <button
          type="button"
          disabled={savingPdf}
          onClick={handleDownloadPdf}
          className="inline-flex items-center gap-2 rounded-md bg-cyan-400 px-4 py-2.5 text-xs font-semibold text-[#06101F] hover:bg-cyan-300 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          {savingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
          Download PDF Report
        </button>
      </div>

      {/* Quick Export Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => exportPocketsCsv(bundle.metadata.uniprotId, bundle.pockets.pockets)}
          disabled={bundle.pockets.pockets.length === 0}
          className="flex items-center justify-between rounded-lg border border-[#1E2B45] bg-[#0D1424] px-4 py-3 text-left text-xs transition-colors hover:border-cyan-500/50 disabled:opacity-40"
        >
          <div>
            <p className="font-semibold text-white">Binding Pockets Table</p>
            <p className="mt-0.5 text-slate-400">CSV · {bundle.pockets.pockets.length} candidate cavities</p>
          </div>
          <Download className="h-4 w-4 text-cyan-300" />
        </button>

        <button
          type="button"
          onClick={() =>
            bundle.residues &&
            exportResiduesCsv(bundle.metadata.uniprotId, bundle.residues.pocketId, bundle.residues.residues)
          }
          disabled={!bundle.residues || bundle.residues.residues.length === 0}
          className="flex items-center justify-between rounded-lg border border-[#1E2B45] bg-[#0D1424] px-4 py-3 text-left text-xs transition-colors hover:border-cyan-500/50 disabled:opacity-40"
        >
          <div>
            <p className="font-semibold text-white">Nearby Lining Residues</p>
            <p className="mt-0.5 text-slate-400">
              CSV · {bundle.residues ? `${bundle.residues.totalFound} residues (${bundle.residues.pocketId})` : 'No pocket'}
            </p>
          </div>
          <Download className="h-4 w-4 text-cyan-300" />
        </button>

        <button
          type="button"
          onClick={() => exportStructurePdb(bundle.metadata.uniprotId, bundle.rawText)}
          disabled={!bundle.rawText}
          className="flex items-center justify-between rounded-lg border border-[#1E2B45] bg-[#0D1424] px-4 py-3 text-left text-xs transition-colors hover:border-cyan-500/50 disabled:opacity-40"
        >
          <div>
            <p className="font-semibold text-white">Atomic Structure File</p>
            <p className="mt-0.5 text-slate-400">PyMOL-compatible PDB/mmCIF</p>
          </div>
          <Download className="h-4 w-4 text-cyan-300" />
        </button>
      </div>

      {/* AI Structural Synthesis */}
      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1A253D] pb-4">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-cyan-300" />
            <h2 className="text-sm font-semibold text-white">
              Computational Observations &amp; Synthesis
            </h2>
          </div>
          <button
            type="button"
            disabled={generatingAi}
            onClick={handleGenerateInsights}
            className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {generatingAi ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {bundle.insights ? 'Refresh Synthesis' : 'Generate Observations'}
          </button>
        </div>

        {aiError && (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-950/25 px-3 py-2.5 text-xs text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}

        {bundle.insights ? (
          <div className="mt-4 space-y-5 text-xs leading-relaxed text-slate-300">
            <div>
              <p className="font-semibold text-white">Executive Summary</p>
              <p className="mt-1">{bundle.insights.executiveSummary}</p>
            </div>
            <div>
              <p className="font-semibold text-white">Confidence Assessment</p>
              <p className="mt-1">{bundle.insights.confidenceAssessment}</p>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div>
                <p className="font-semibold text-cyan-300">Structural Observations</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {bundle.insights.structuralObservations.map((o, idx) => (
                    <li key={idx}>{o}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-teal-300">Candidate Binding-Site Hypotheses</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {bundle.insights.bindingSiteHypotheses.map((o, idx) => (
                    <li key={idx}>{o}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-amber-300">Limitations &amp; Cautions</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {bundle.insights.limitationsAndCautions.map((o, idx) => (
                    <li key={idx}>{o}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-indigo-300">Suggested Next Steps</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  {bundle.insights.suggestedNextSteps.map((o, idx) => (
                    <li key={idx}>{o}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-slate-400">
            Click <strong className="text-slate-200">Generate Observations</strong> to synthesize cautious, evidence-grounded findings from this structure’s actual pLDDT, PAE, and geometric pocket metrics before exporting the PDF report.
          </p>
        )}
      </div>

      {/* Report Contents Checklist */}
      <div className="rounded-lg border border-[#1E2B45] bg-[#0D1424] p-5">
        <h2 className="text-sm font-semibold text-white">Generated Report Archive</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#1E2B45] text-[11px] text-slate-400">
                <th className="py-2.5 pr-4">Report ID</th>
                <th className="px-4 py-2.5">Protein</th>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5 text-right">Avg Score</th>
                <th className="px-4 py-2.5 text-right">Pockets</th>
                <th className="px-4 py-2.5 text-right">Generated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#162036]">
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-500">
                    No reports archived yet. Click Download PDF Report above to generate your first saved report.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id} className="hover:bg-[#111B30]/60">
                    <td className="py-2.5 pr-4 font-data text-cyan-300">
                      <FileText className="mr-1.5 inline h-3.5 w-3.5" />
                      {r.id}
                    </td>
                    <td className="px-4 py-2.5 text-slate-200">
                      {r.geneName} · {r.uniprotId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-400">
                      {r.isDemoData ? 'Demo fallback' : r.source.toUpperCase()}
                    </td>
                    <td className="px-4 py-2.5 text-right font-data text-slate-200">
                      {r.avgPlddt.toFixed(1)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-data text-teal-300">{r.pocketCount}</td>
                    <td className="px-4 py-2.5 text-right font-data text-slate-400">
                      {new Date(r.generatedAt).toLocaleDateString()}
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
