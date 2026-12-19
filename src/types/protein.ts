export type DataSourceType =
  | 'alphafold'
  | 'rcsb'
  | 'uploaded'
  | 'demo_fallback';

export type ConfidenceCategory =
  | 'very_high'
  | 'good'
  | 'low'
  | 'very_low';

export type SecondaryStructureType = 'helix' | 'sheet' | 'coil';

export type ActivePage =
  | 'overview'
  | 'search'
  | 'viewer'
  | 'confidence'
  | 'pockets'
  | 'residues'
  | 'compare'
  | 'reports'
  | 'history'
  | 'settings';

export type ViewerStyle = 'cartoon' | 'ball-stick' | 'surface' | 'ca-trace';
export type ViewerColorMode = 'plddt' | 'chain' | 'secondary' | 'hydrophobicity';

export interface ProteinSearchResult {
  uniprotId: string;
  entryName: string;
  proteinName: string;
  geneName: string;
  organism: string;
  sequenceLength: number;
  hasAlphaFold: boolean;
  pdbIds: string[];
  functionSummary: string;
  sequence?: string;
}

export interface ProteinMetadata {
  uniprotId: string;
  entryName: string;
  proteinName: string;
  geneName: string;
  organism: string;
  sequenceLength: number;
  sequence: string;
  molecularWeightDa: number;
  functionSummary: string;
  subcellularLocation: string;
  hasAlphaFold: boolean;
  alphaFoldVersion?: string;
  alphaFoldPdbUrl?: string;
  alphaFoldCifUrl?: string;
  alphaFoldPaeUrl?: string;
  globalPlddt?: number;
  pdbIds: string[];
  source: DataSourceType;
  isDemoData: boolean;
  retrievedAt: string;
  warning?: string;
}

export interface AtomRecord {
  serial: number;
  name: string;
  element: string;
  resName: string;
  chainId: string;
  resSeq: number;
  x: number;
  y: number;
  z: number;
  bFactor: number; // pLDDT on AlphaFold models, B-factor on crystal structures
  isHetatm: boolean;
}

export interface ResidueRecord {
  id: string; // e.g. "A:745"
  chainId: string;
  resSeq: number;
  resName: string;
  oneLetter: string;
  x: number; // CA coordinates
  y: number;
  z: number;
  plddt: number; // 0-100 (or normalized B-factor note)
  confidenceCategory: ConfidenceCategory;
  secondaryStructure: SecondaryStructureType;
  hydrophobicity: number; // Kyte-Doolittle
  charge: 'positive' | 'negative' | 'neutral';
  polarity: 'hydrophobic' | 'polar' | 'charged' | 'special';
  hbondDonor: boolean;
  hbondAcceptor: boolean;
  atomCount: number;
}

export interface BondPair {
  a: [number, number, number];
  b: [number, number, number];
  chainId: string;
  resId: string;
  elementA: string;
  elementB: string;
}

export interface ChainSummary {
  chainId: string;
  residueCount: number;
  startRes: number;
  endRes: number;
  missingGaps: Array<{ from: number; to: number }>;
  avgPlddt: number;
}

export interface ParsedStructure {
  format: 'pdb' | 'mmcif';
  id: string;
  title: string;
  source: DataSourceType;
  isDemoData: boolean;
  isConfidenceScalePlddt: boolean;
  chainIds: string[];
  chains: ChainSummary[];
  residueCount: number;
  atomCount: number;
  molecularWeightKDa: number;
  radiusOfGyration: number;
  boundingBox: {
    min: [number, number, number];
    max: [number, number, number];
    center: [number, number, number];
    size: number;
  };
  secondaryCounts: {
    helix: number;
    sheet: number;
    coil: number;
  };
  residues: ResidueRecord[];
  // Compact backbone heavy atoms for ball-and-stick rendering
  displayAtoms: Array<{
    x: number;
    y: number;
    z: number;
    element: string;
    chainId: string;
    resId: string;
    plddt: number;
  }>;
  displayBonds: BondPair[];
  rawPdbSnippet?: string;
  warning?: string;
}

export interface ConfidenceCategoryStats {
  category: ConfidenceCategory;
  label: string;
  range: string;
  count: number;
  percentage: number;
  color: string;
}

export interface ConfidenceRegion {
  chainId: string;
  startRes: number;
  endRes: number;
  length: number;
  category: ConfidenceCategory;
  avgPlddt: number;
}

export interface PaeData {
  available: boolean;
  matrixSize: number; // downsampled dimension e.g. 64
  originalLength: number;
  maxValue: number;
  meanPae: number;
  values: number[]; // flattened row-major matrixSize * matrixSize
  sourceNote: string;
}

export interface ConfidenceAnalysis {
  isPlddtScale: boolean;
  averagePlddt: number;
  medianPlddt: number;
  minPlddt: number;
  maxPlddt: number;
  ptm: number | null;
  categories: ConfidenceCategoryStats[];
  slidingWindow: Array<{ index: number; resSeq: number; chainId: string; plddt: number; smoothed: number }>;
  regions: ConfidenceRegion[];
  pae: PaeData;
  interpretationNote: string;
}

export interface BindingPocket {
  id: string; // e.g. "P1"
  rank: number;
  predictionScore: number; // 0-1 geometric druggability/cavity score
  volumeA3: number;
  enclosureRatio: number; // 0-1 how buried/concave the cavity is
  hydrophobicRatio: number; // 0-1 fraction of hydrophobic lining residues
  polarRatio: number;
  chargedRatio: number;
  meanPlddt: number;
  nearbyResidueCount: number;
  center: [number, number, number];
  radiusA: number;
  nearbyResidueIds: string[];
  composition: Record<string, number>;
  // Sampled cavity grid points relative to structure coordinates for 3D rendering
  cavityPoints: Array<[number, number, number]>;
  method: 'geometric_probe_grid' | 'demo_sample';
}

export interface PocketAnalysisResult {
  methodName: string;
  isDemoData: boolean;
  gridSpacingA: number;
  probeRadiusA: number;
  totalCavitiesScanned: number;
  pockets: BindingPocket[];
  disclaimer: string;
}

export interface NearbyResidueAnalysis {
  id: string;
  chainId: string;
  resSeq: number;
  resName: string;
  oneLetter: string;
  distanceA: number;
  plddt: number;
  confidenceCategory: ConfidenceCategory;
  hydrophobicity: number;
  charge: 'positive' | 'negative' | 'neutral';
  polarity: 'hydrophobic' | 'polar' | 'charged' | 'special';
  hbondDonor: boolean;
  hbondAcceptor: boolean;
  secondaryStructure: SecondaryStructureType;
}

export interface ResidueAnalysisResult {
  pocketId: string;
  cutoffA: number;
  center: [number, number, number];
  totalFound: number;
  hydrophobicCount: number;
  polarCount: number;
  chargedCount: number;
  hbondPotentialCount: number;
  residues: NearbyResidueAnalysis[];
  disclaimer: string;
}

export interface AlignmentResult {
  proteinA: {
    id: string;
    name: string;
    length: number;
    avgPlddt: number;
    molecularWeightKDa: number;
    radiusOfGyration: number;
    helixPct: number;
    sheetPct: number;
    coilPct: number;
    topPocketScore: number;
    topPocketVolume: number;
    pocketCount: number;
  };
  proteinB: {
    id: string;
    name: string;
    length: number;
    avgPlddt: number;
    molecularWeightKDa: number;
    radiusOfGyration: number;
    helixPct: number;
    sheetPct: number;
    coilPct: number;
    topPocketScore: number;
    topPocketVolume: number;
    pocketCount: number;
  };
  sequenceIdentityPct: number;
  sequenceSimilarityPct: number;
  coveragePct: number;
  alignmentLength: number;
  gapCount: number;
  plddtDelta: number;
  alignedPreviewA: string;
  alignedMatchLine: string;
  alignedPreviewB: string;
  alignmentNote: string;
  sharedResidueMotifs: string[];
  structuralComparisonNote: string;
}

export interface AiStructuralInsights {
  executiveSummary: string;
  structuralObservations: string[];
  confidenceAssessment: string;
  bindingSiteHypotheses: string[];
  limitationsAndCautions: string[];
  suggestedNextSteps: string[];
  generatedAt: string;
}

export interface AnalysisHistoryEntry {
  id: string;
  uniprotId: string;
  proteinName: string;
  geneName: string;
  organism: string;
  source: DataSourceType;
  isDemoData: boolean;
  sequenceLength: number;
  avgPlddt: number;
  veryHighPct: number;
  goodPct: number;
  lowPct: number;
  veryLowPct: number;
  pocketCount: number;
  topPocketScore: number;
  topPocketVolumeA3: number;
  molecularWeightKDa: number;
  analyzedAt: string;
  hasReport: boolean;
}

export interface ReportRecord {
  id: string;
  uniprotId: string;
  proteinName: string;
  geneName: string;
  organism: string;
  source: DataSourceType;
  isDemoData: boolean;
  generatedAt: string;
  avgPlddt: number;
  pocketCount: number;
  topPocketScore: number;
  summaryText: string;
  insights?: AiStructuralInsights | null;
}

export interface ActiveAnalysisBundle {
  metadata: ProteinMetadata;
  structure: ParsedStructure;
  confidence: ConfidenceAnalysis;
  pockets: PocketAnalysisResult;
  residues: ResidueAnalysisResult | null;
  insights: AiStructuralInsights | null;
  rawText: string;
}

export interface AppSettings {
  defaultCutoffA: number;
  pocketGridSpacingA: number;
  defaultViewerStyle: ViewerStyle;
  defaultColorMode: ViewerColorMode;
  preferAlphaFold: boolean;
  allowDemoFallback: boolean;
}
