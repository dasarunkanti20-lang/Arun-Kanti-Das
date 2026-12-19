import {
  ActiveAnalysisBundle,
  AiStructuralInsights,
  AlignmentResult,
  AnalysisHistoryEntry,
  BindingPocket,
  ParsedStructure,
  PocketAnalysisResult,
  ProteinSearchResult,
  ReportRecord,
  ResidueAnalysisResult,
} from '../types/protein';

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: string }).error)
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  async searchProteins(query: string): Promise<{
    results: ProteinSearchResult[];
    isDemoData: boolean;
    warning?: string;
  }> {
    const res = await fetch('/api/protein/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    return parseJsonOrThrow(res);
  },

  async runAnalysis(
    uniprotId: string,
    options?: { preferAlphaFold?: boolean; gridSpacingA?: number; cutoffA?: number }
  ): Promise<ActiveAnalysisBundle> {
    const res = await fetch('/api/analysis/run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uniprotId, ...options }),
    });
    return parseJsonOrThrow(res);
  },

  async analyzeUploadedStructure(payload: {
    content: string;
    filename: string;
    gridSpacingA?: number;
    cutoffA?: number;
  }): Promise<ActiveAnalysisBundle> {
    const res = await fetch('/api/analysis/structure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  async rerunPockets(payload: {
    content: string;
    source: string;
    id: string;
    gridSpacingA: number;
    maxPockets?: number;
  }): Promise<PocketAnalysisResult> {
    const res = await fetch('/api/analysis/pockets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  async analyzeResidues(
    structure: ParsedStructure,
    pocket: BindingPocket,
    cutoffA: number
  ): Promise<ResidueAnalysisResult> {
    const res = await fetch('/api/analysis/residues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structure, pocket, cutoffA }),
    });
    return parseJsonOrThrow(res);
  },

  async compareProteins(
    idA: string,
    idB: string
  ): Promise<{
    comparison: AlignmentResult;
    profileA: Array<{ index: number; resSeq: number; plddt: number; smoothed: number }>;
    profileB: Array<{ index: number; resSeq: number; plddt: number; smoothed: number }>;
    isDemoData: boolean;
  }> {
    const res = await fetch('/api/analysis/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idA, idB }),
    });
    return parseJsonOrThrow(res);
  },

  async generateInsights(bundle: ActiveAnalysisBundle): Promise<AiStructuralInsights> {
    const res = await fetch('/api/analysis/insights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        metadata: bundle.metadata,
        confidence: bundle.confidence,
        pockets: bundle.pockets.pockets,
        secondaryCounts: bundle.structure.secondaryCounts,
        residueCount: bundle.structure.residueCount,
      }),
    });
    return parseJsonOrThrow(res);
  },

  async getHistory(): Promise<{
    history: AnalysisHistoryEntry[];
    searchHistory: string[];
  }> {
    const res = await fetch('/api/history');
    return parseJsonOrThrow(res);
  },

  async deleteHistory(id: string): Promise<void> {
    const res = await fetch(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await parseJsonOrThrow(res);
  },

  async getReports(): Promise<{ reports: ReportRecord[] }> {
    const res = await fetch('/api/reports');
    return parseJsonOrThrow(res);
  },

  async saveReport(payload: {
    uniprotId: string;
    proteinName: string;
    geneName: string;
    organism: string;
    source: string;
    isDemoData: boolean;
    avgPlddt: number;
    pocketCount: number;
    topPocketScore: number;
    summaryText: string;
    insights?: AiStructuralInsights | null;
  }): Promise<ReportRecord> {
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(res);
  },

  async clearCache(): Promise<void> {
    const res = await fetch('/api/settings/clear-cache', { method: 'POST' });
    await parseJsonOrThrow(res);
  },

  async resetHistory(): Promise<void> {
    const res = await fetch('/api/settings/reset-history', { method: 'POST' });
    await parseJsonOrThrow(res);
  },
};
