import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  analyzeConfidence,
  analyzeNearbyResidues,
  compareProteins,
  detectBindingPockets,
} from './server/analysisEngine.js';
import {
  fetchProteinMetadata,
  fetchStructureText,
  isValidPdbId,
  isValidUniprotId,
  searchProteinsLive,
} from './server/externalApis.js';
import { generateStructuralInsights } from './server/geminiService.js';
import { parseStructureFile } from './server/pdbParser.js';
import {
  clearPersistedData,
  clearStructureCache,
  deleteHistoryEntry,
  getCachedStructure,
  getHistory,
  getReportById,
  getReports,
  getSearchHistory,
  pushSearchHistory,
  saveReport,
  setCachedStructure,
  upsertHistoryEntry,
} from './server/store.js';
import { ActiveAnalysisBundle, AnalysisHistoryEntry, ProteinMetadata, ReportRecord } from './src/types/protein.js';

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Lightweight per-IP rate limiter (120 requests / minute)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'local';
  const now = Date.now();
  let bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    bucket = { count: 0, resetAt: now + 60_000 };
    rateBuckets.set(key, bucket);
  }
  bucket.count++;
  if (bucket.count > 120) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment and try again.' });
    return;
  }
  next();
}

function validateProteinIdentifier(id: string): boolean {
  const clean = id.trim();
  return isValidUniprotId(clean) || isValidPdbId(clean) || /^UPLOAD-[A-Z0-9-]+$/i.test(clean);
}

async function runFullPipelineForId(
  id: string,
  options?: { preferAlphaFold?: boolean; gridSpacingA?: number; cutoffA?: number }
): Promise<ActiveAnalysisBundle> {
  const clean = id.trim().toUpperCase();
  const metadata = await fetchProteinMetadata(clean);
  const cacheKey = `${clean}:${options?.preferAlphaFold === false ? 'rcsb' : 'af'}`;

  let rawPayload = getCachedStructure(cacheKey);
  let warning = metadata.warning;

  if (!rawPayload) {
    const fetched = await fetchStructureText(clean, metadata, options?.preferAlphaFold !== false);
    if (fetched.warning) warning = fetched.warning;
    rawPayload = {
      content: fetched.content,
      source: fetched.source,
      paeRaw: fetched.paeRaw,
      isDemoData: fetched.isDemoData,
      cachedAt: Date.now(),
    };
    setCachedStructure(cacheKey, rawPayload);
  }

  const finalMeta: ProteinMetadata = {
    ...metadata,
    source: rawPayload.source,
    isDemoData: rawPayload.isDemoData,
    warning,
  };

  const { structure, atoms } = parseStructureFile(rawPayload.content, {
    id: clean,
    source: rawPayload.source,
    isDemoData: rawPayload.isDemoData,
    titleFallback: finalMeta.proteinName,
    warning,
  });

  if (!finalMeta.sequenceLength) {
    finalMeta.sequenceLength = structure.residueCount;
  }
  if (!finalMeta.sequence) {
    finalMeta.sequence = structure.residues.map((r) => r.oneLetter).join('');
  }

  const confidence = analyzeConfidence(structure, rawPayload.paeRaw);
  const pockets = detectBindingPockets(structure, atoms, {
    gridSpacingA: options?.gridSpacingA ?? 2.5,
  });
  const residues = pockets.pockets[0]
    ? analyzeNearbyResidues(structure, pockets.pockets[0], options?.cutoffA ?? 8.5)
    : null;

  // Record in analysis history
  const catMap = Object.fromEntries(confidence.categories.map((c) => [c.category, c.percentage]));
  const historyEntry: AnalysisHistoryEntry = {
    id: `${clean}-${rawPayload.source}`,
    uniprotId: clean,
    proteinName: finalMeta.proteinName,
    geneName: finalMeta.geneName,
    organism: finalMeta.organism,
    source: rawPayload.source,
    isDemoData: rawPayload.isDemoData,
    sequenceLength: finalMeta.sequenceLength,
    avgPlddt: confidence.averagePlddt,
    veryHighPct: catMap.very_high ?? 0,
    goodPct: catMap.good ?? 0,
    lowPct: catMap.low ?? 0,
    veryLowPct: catMap.very_low ?? 0,
    pocketCount: pockets.pockets.length,
    topPocketScore: pockets.pockets[0]?.predictionScore ?? 0,
    topPocketVolumeA3: pockets.pockets[0]?.volumeA3 ?? 0,
    molecularWeightKDa: structure.molecularWeightKDa,
    analyzedAt: new Date().toISOString(),
    hasReport: false,
  };
  upsertHistoryEntry(historyEntry);
  pushSearchHistory(clean);

  // Strip raw content snippet from bundle to keep responses snappy, include truncated downloadable PDB slice?
  // Actually return full content only if <= 2.5 MB for direct download.
  const safeRawText = rawPayload.content.length <= 2_500_000 ? rawPayload.content : rawPayload.content.slice(0, 2_500_000);

  return {
    metadata: finalMeta,
    structure,
    confidence,
    pockets,
    residues,
    insights: null,
    rawText: safeRawText,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));
  app.use('/api', rateLimit);

  // Security headers compatible with iframe embedding
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // 1. POST /api/protein/search
  app.post('/api/protein/search', async (req: Request, res: Response) => {
    try {
      const query = String(req.body?.query || '').trim();
      if (!query || query.length > 2500) {
        res.status(400).json({ error: 'Please provide a valid protein name, UniProt ID, PDB ID, or amino acid sequence (max 2,500 characters).' });
        return;
      }
      const data = await searchProteinsLive(query);
      if (query.length <= 24) pushSearchHistory(query);
      res.json(data);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Search failed.' });
    }
  });

  // 2. GET /api/protein/:uniprotId
  app.get('/api/protein/:uniprotId', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.uniprotId || '').trim().toUpperCase();
      if (!validateProteinIdentifier(id)) {
        res.status(400).json({ error: 'Invalid UniProt accession or PDB ID format.' });
        return;
      }
      const metadata = await fetchProteinMetadata(id);
      res.json(metadata);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Protein not found.' });
    }
  });

  // 3. GET /api/protein/:uniprotId/structure
  app.get('/api/protein/:uniprotId/structure', async (req: Request, res: Response) => {
    try {
      const id = String(req.params.uniprotId || '').trim().toUpperCase();
      if (!validateProteinIdentifier(id)) {
        res.status(400).json({ error: 'Invalid UniProt accession or PDB ID format.' });
        return;
      }
      const preferAlphaFold = req.query.source !== 'rcsb';
      const metadata = await fetchProteinMetadata(id);
      const structure = await fetchStructureText(id, metadata, preferAlphaFold);
      res.json({
        uniprotId: id,
        source: structure.source,
        isDemoData: structure.isDemoData,
        warning: structure.warning,
        hasPae: Boolean(structure.paeRaw),
        content: structure.content,
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Structure retrieval failed.' });
    }
  });

  // Full end-to-end analysis launcher (single round trip for fast UX)
  app.post('/api/analysis/run', async (req: Request, res: Response) => {
    try {
      const id = String(req.body?.uniprotId || '').trim().toUpperCase();
      if (!validateProteinIdentifier(id)) {
        res.status(400).json({ error: 'Please provide a valid UniProt accession (e.g. P00533) or PDB ID (e.g. 1M17).' });
        return;
      }
      const preferAlphaFold = req.body?.preferAlphaFold !== false;
      const gridSpacingA = Number(req.body?.gridSpacingA) || 2.5;
      const cutoffA = Number(req.body?.cutoffA) || 8.5;
      const bundle = await runFullPipelineForId(id, { preferAlphaFold, gridSpacingA, cutoffA });
      res.json(bundle);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Analysis pipeline failed.' });
    }
  });

  // 4. POST /api/analysis/structure (also powers custom PDB / mmCIF file uploads)
  app.post('/api/analysis/structure', async (req: Request, res: Response) => {
    try {
      const content = typeof req.body?.content === 'string' ? req.body.content : '';
      const id = String(req.body?.id || `UPLOAD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`);
      const filename = String(req.body?.filename || id);
      const gridSpacingA = Number(req.body?.gridSpacingA) || 2.5;
      const cutoffA = Number(req.body?.cutoffA) || 8.5;

      if (!content || content.length < 40) {
        res.status(400).json({ error: 'Uploaded structure file is empty or invalid.' });
        return;
      }
      if (content.length > 9_500_000) {
        res.status(413).json({ error: 'Structure file exceeds the 9.5 MB limit.' });
        return;
      }

      const { structure, atoms } = parseStructureFile(content, {
        id,
        source: 'uploaded',
        isDemoData: false,
        titleFallback: filename.replace(/\.(pdb|cif|mmcif)$/i, ''),
      });
      const confidence = analyzeConfidence(structure, null);
      const pockets = detectBindingPockets(structure, atoms, { gridSpacingA });
      const residues = pockets.pockets[0]
        ? analyzeNearbyResidues(structure, pockets.pockets[0], cutoffA)
        : null;
      const sequence = structure.residues.map((r) => r.oneLetter).join('');

      const metadata: ProteinMetadata = {
        uniprotId: id,
        entryName: `USER:${id}`,
        proteinName: structure.title || filename,
        geneName: 'UPLOAD',
        organism: 'User-supplied structure',
        sequenceLength: structure.residueCount,
        sequence,
        molecularWeightDa: Math.round(structure.molecularWeightKDa * 1000),
        functionSummary: `Custom ${structure.format.toUpperCase()} structure uploaded by user (${filename}).`,
        subcellularLocation: 'Not specified',
        hasAlphaFold: structure.isConfidenceScalePlddt,
        pdbIds: [],
        source: 'uploaded',
        isDemoData: false,
        retrievedAt: new Date().toISOString(),
      };

      const catMap = Object.fromEntries(confidence.categories.map((c) => [c.category, c.percentage]));
      upsertHistoryEntry({
        id,
        uniprotId: id,
        proteinName: metadata.proteinName,
        geneName: 'UPLOAD',
        organism: metadata.organism,
        source: 'uploaded',
        isDemoData: false,
        sequenceLength: metadata.sequenceLength,
        avgPlddt: confidence.averagePlddt,
        veryHighPct: catMap.very_high ?? 0,
        goodPct: catMap.good ?? 0,
        lowPct: catMap.low ?? 0,
        veryLowPct: catMap.very_low ?? 0,
        pocketCount: pockets.pockets.length,
        topPocketScore: pockets.pockets[0]?.predictionScore ?? 0,
        topPocketVolumeA3: pockets.pockets[0]?.volumeA3 ?? 0,
        molecularWeightKDa: structure.molecularWeightKDa,
        analyzedAt: new Date().toISOString(),
        hasReport: false,
      });

      const bundle: ActiveAnalysisBundle = {
        metadata,
        structure,
        confidence,
        pockets,
        residues,
        insights: null,
        rawText: content.slice(0, 2_500_000),
      };
      res.json(bundle);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to parse structure file.' });
    }
  });

  // 5. POST /api/analysis/confidence
  app.post('/api/analysis/confidence', (req: Request, res: Response) => {
    try {
      const content = typeof req.body?.content === 'string' ? req.body.content : '';
      const source = req.body?.source || 'alphafold';
      const id = String(req.body?.id || 'CUSTOM');
      const { structure } = parseStructureFile(content, { id, source });
      res.json(analyzeConfidence(structure, req.body?.paeRaw ?? null));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Confidence analysis failed.' });
    }
  });

  // 6. POST /api/analysis/pockets
  app.post('/api/analysis/pockets', (req: Request, res: Response) => {
    try {
      const content = typeof req.body?.content === 'string' ? req.body.content : '';
      const source = req.body?.source || 'alphafold';
      const id = String(req.body?.id || 'CUSTOM');
      const gridSpacingA = Number(req.body?.gridSpacingA) || 2.5;
      const maxPockets = Number(req.body?.maxPockets) || 8;
      if (!content) {
        res.status(400).json({ error: 'Structure coordinate text is required for pocket detection.' });
        return;
      }
      const { structure, atoms } = parseStructureFile(content, { id, source });
      res.json(detectBindingPockets(structure, atoms, { gridSpacingA, maxPockets }));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Pocket detection failed.' });
    }
  });

  // 7. POST /api/analysis/residues
  app.post('/api/analysis/residues', (req: Request, res: Response) => {
    try {
      const { structure, pocket, cutoffA } = req.body || {};
      if (!structure || !Array.isArray(structure.residues) || !pocket || !Array.isArray(pocket.center)) {
        res.status(400).json({ error: 'Valid structure and pocket center coordinates are required.' });
        return;
      }
      res.json(analyzeNearbyResidues(structure, pocket, Number(cutoffA) || 8.5));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Residue analysis failed.' });
    }
  });

  // 8. POST /api/analysis/compare
  app.post('/api/analysis/compare', async (req: Request, res: Response) => {
    try {
      const idA = String(req.body?.idA || '').trim().toUpperCase();
      const idB = String(req.body?.idB || '').trim().toUpperCase();
      if (!validateProteinIdentifier(idA) || !validateProteinIdentifier(idB)) {
        res.status(400).json({ error: 'Please enter two valid UniProt accessions or PDB IDs to compare.' });
        return;
      }
      const [bundleA, bundleB] = await Promise.all([
        runFullPipelineForId(idA),
        runFullPipelineForId(idB),
      ]);
      const comparison = compareProteins(
        {
          id: bundleA.metadata.uniprotId,
          name: bundleA.metadata.proteinName,
          sequence: bundleA.metadata.sequence,
          structure: bundleA.structure,
          confidence: bundleA.confidence,
          pockets: bundleA.pockets,
        },
        {
          id: bundleB.metadata.uniprotId,
          name: bundleB.metadata.proteinName,
          sequence: bundleB.metadata.sequence,
          structure: bundleB.structure,
          confidence: bundleB.confidence,
          pockets: bundleB.pockets,
        }
      );
      res.json({
        comparison,
        profileA: bundleA.confidence.slidingWindow,
        profileB: bundleB.confidence.slidingWindow,
        isDemoData: bundleA.metadata.isDemoData || bundleB.metadata.isDemoData,
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Comparison failed.' });
    }
  });

  // Gemini AI structural observations
  app.post('/api/analysis/insights', async (req: Request, res: Response) => {
    try {
      const { metadata, confidence, pockets, secondaryCounts, residueCount } = req.body || {};
      if (!metadata || !confidence) {
        res.status(400).json({ error: 'Protein metadata and confidence analysis are required.' });
        return;
      }
      const insights = await generateStructuralInsights({
        metadata,
        confidence,
        pockets: Array.isArray(pockets) ? pockets : [],
        secondaryCounts: secondaryCounts || { helix: 0, sheet: 0, coil: 0 },
        residueCount: Number(residueCount || 0),
      });
      res.json(insights);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI insight generation failed.';
      res.status(502).json({ error: msg });
    }
  });

  // 9. Reports & History
  app.post('/api/reports', (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const report: ReportRecord = {
        id: `RPT-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        uniprotId: String(body.uniprotId || 'UNKNOWN'),
        proteinName: String(body.proteinName || 'Unnamed Protein'),
        geneName: String(body.geneName || '—'),
        organism: String(body.organism || 'Unknown'),
        source: body.source || 'alphafold',
        isDemoData: Boolean(body.isDemoData),
        generatedAt: new Date().toISOString(),
        avgPlddt: Number(body.avgPlddt || 0),
        pocketCount: Number(body.pocketCount || 0),
        topPocketScore: Number(body.topPocketScore || 0),
        summaryText: String(body.summaryText || ''),
        insights: body.insights || null,
      };
      res.status(201).json(saveReport(report));
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save report record.' });
    }
  });

  app.get('/api/reports', (_req: Request, res: Response) => {
    res.json({ reports: getReports() });
  });

  app.get('/api/reports/:reportId', (req: Request, res: Response) => {
    const r = getReportById(String(req.params.reportId));
    if (!r) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    res.json(r);
  });

  app.get('/api/history', (_req: Request, res: Response) => {
    res.json({ history: getHistory(), searchHistory: getSearchHistory() });
  });

  app.delete('/api/history/:id', (req: Request, res: Response) => {
    const ok = deleteHistoryEntry(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'History item not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  app.post('/api/settings/clear-cache', (_req: Request, res: Response) => {
    clearStructureCache();
    res.json({ cleared: true });
  });

  app.post('/api/settings/reset-history', (_req: Request, res: Response) => {
    clearPersistedData();
    clearStructureCache();
    res.json({ reset: true });
  });

  // Frontend mounting: Vite middleware in dev, dist static serving in prod
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ProteinFold Intelligence server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
