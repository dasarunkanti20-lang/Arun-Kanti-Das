import { GoogleGenAI } from '@google/genai';
import {
  AiStructuralInsights,
  BindingPocket,
  ConfidenceAnalysis,
  ProteinMetadata,
} from '../src/types/protein.js';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

export async function generateStructuralInsights(payload: {
  metadata: ProteinMetadata;
  confidence: ConfidenceAnalysis;
  pockets: BindingPocket[];
  secondaryCounts: { helix: number; sheet: number; coil: number };
  residueCount: number;
}): Promise<AiStructuralInsights> {
  const ai = getAiClient();

  const topPocketsSummary = payload.pockets.slice(0, 4).map((p) => ({
    id: p.id,
    score: p.predictionScore,
    volumeA3: p.volumeA3,
    enclosure: p.enclosureRatio,
    hydrophobicRatio: p.hydrophobicRatio,
    meanPlddt: p.meanPlddt,
    nearbyCount: p.nearbyResidueCount,
    sampleResidues: p.nearbyResidueIds.slice(0, 8),
  }));

  const prompt = [
    `Analyze the following real computational structural biology summary for ${payload.metadata.proteinName} (UniProt: ${payload.metadata.uniprotId}, Gene: ${payload.metadata.geneName}, Organism: ${payload.metadata.organism}).`,
    `Data Source: ${payload.metadata.source}${payload.metadata.isDemoData ? ' (DEMO FALLBACK - explicitly acknowledge this limitation)' : ''}.`,
    `Sequence length: ${payload.metadata.sequenceLength} aa; modeled residues: ${payload.residueCount}.`,
    `Secondary structure heuristic counts: Helix=${payload.secondaryCounts.helix}, Sheet=${payload.secondaryCounts.sheet}, Coil=${payload.secondaryCounts.coil}.`,
    `Confidence scale: ${payload.confidence.isPlddtScale ? 'AlphaFold pLDDT (0-100)' : 'Experimental PDB B-factor (Å²)'}.`,
    `Average=${payload.confidence.averagePlddt}, Median=${payload.confidence.medianPlddt}, Min=${payload.confidence.minPlddt}, Max=${payload.confidence.maxPlddt}.`,
    `PAE available: ${payload.confidence.pae.available}${payload.confidence.pae.available ? `, mean PAE=${payload.confidence.pae.meanPae} Å` : ''}.`,
    `Category breakdown: ${payload.confidence.categories.map((c) => `${c.label}: ${c.percentage}%`).join(', ')}.`,
    `Geometric cavity detector top candidates (PSP probe-grid, NOT docking): ${JSON.stringify(topPocketsSummary)}.`,
    `Known UniProt function summary: ${payload.metadata.functionSummary.slice(0, 600)}.`,
    '',
    'Write rigorous, scientifically cautious observations. NEVER fabricate binding affinities (Kd/Ki/IC50), drug docking poses, or unproven molecular interactions. Explicitly distinguish structural confidence (pLDDT) from ligand binding evidence.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are a careful structural bioinformatician writing concise, evidence-grounded observations for a scientific report. Never fabricate experimental affinities, mutations, or binding proof. Keep every bullet crisp and directly tied to the provided numbers.',
    input: prompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          executiveSummary: { type: 'string' },
          structuralObservations: {
            type: 'array',
            items: { type: 'string' },
          },
          confidenceAssessment: { type: 'string' },
          bindingSiteHypotheses: {
            type: 'array',
            items: { type: 'string' },
          },
          limitationsAndCautions: {
            type: 'array',
            items: { type: 'string' },
          },
          suggestedNextSteps: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: [
          'executiveSummary',
          'structuralObservations',
          'confidenceAssessment',
          'bindingSiteHypotheses',
          'limitationsAndCautions',
          'suggestedNextSteps',
        ],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Empty response received from Gemini structural reasoning model.');
  }

  const parsed = JSON.parse(raw) as Omit<AiStructuralInsights, 'generatedAt'>;
  return {
    ...parsed,
    generatedAt: new Date().toISOString(),
  };
}
