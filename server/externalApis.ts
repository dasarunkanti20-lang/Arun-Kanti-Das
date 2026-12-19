import { ProteinMetadata, ProteinSearchResult } from '../src/types/protein.js';
import { estimateSequenceWeightKDa } from './chemistry.js';
import { DEMO_PROTEINS, getDemoFallbackMetadata, getDemoFallbackPdb } from './demoData.js';

const ALLOWED_HOSTS = new Set([
  'rest.uniprot.org',
  'alphafold.ebi.ac.uk',
  'files.rcsb.org',
  'data.rcsb.org',
  'search.rcsb.org',
]);

const UNIPROT_REGEX = /^[OPQ][0-9][A-Z0-9]{3}[0-9](-\d+)?$|^[A-NR-Z][0-9]([A-Z][A-Z0-9]{2}[0-9]){1,2}(-\d+)?$/i;
const PDB_REGEX = /^[1-9][A-Z0-9]{3}$/i;

export function isValidUniprotId(id: string): boolean {
  return UNIPROT_REGEX.test(id.trim());
}

export function isValidPdbId(id: string): boolean {
  return PDB_REGEX.test(id.trim());
}

async function safeFetch(urlStr: string, timeoutMs = 12000): Promise<Response> {
  const url = new URL(urlStr);
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.has(url.hostname)) {
    throw new Error(`Blocked outbound request to disallowed host: ${url.hostname}`);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url.toString(), {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'ProteinFold-Intelligence/1.0 (scientific-research-webapp)',
        Accept: 'application/json, text/plain, */*',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function extractFunctionText(entry: Record<string, unknown>): string {
  const comments = Array.isArray(entry.comments) ? entry.comments : [];
  for (const c of comments) {
    const rec = c as Record<string, unknown>;
    if (rec.commentType === 'FUNCTION' && Array.isArray(rec.texts) && rec.texts[0]) {
      const t = rec.texts[0] as Record<string, unknown>;
      if (typeof t.value === 'string') return t.value;
    }
  }
  return 'No functional annotation summary returned by UniProt.';
}

function extractSubcellularLocation(entry: Record<string, unknown>): string {
  const comments = Array.isArray(entry.comments) ? entry.comments : [];
  for (const c of comments) {
    const rec = c as Record<string, unknown>;
    if (rec.commentType === 'SUBCELLULAR LOCATION' && Array.isArray(rec.subcellularLocations)) {
      const locs = rec.subcellularLocations
        .map((l) => {
          const loc = (l as Record<string, unknown>)?.location as Record<string, unknown> | undefined;
          return typeof loc?.value === 'string' ? loc.value : '';
        })
        .filter(Boolean);
      if (locs.length > 0) return locs.slice(0, 3).join(', ');
    }
  }
  return 'Not specified';
}

function extractPdbIds(entry: Record<string, unknown>): string[] {
  const xrefs = Array.isArray(entry.uniProtKBCrossReferences) ? entry.uniProtKBCrossReferences : [];
  const ids: string[] = [];
  for (const xr of xrefs) {
    const rec = xr as Record<string, unknown>;
    if (rec.database === 'PDB' && typeof rec.id === 'string') {
      ids.push(rec.id.toUpperCase());
      if (ids.length >= 10) break;
    }
  }
  return ids;
}

function extractAlphaFoldFlag(entry: Record<string, unknown>): boolean {
  const xrefs = Array.isArray(entry.uniProtKBCrossReferences) ? entry.uniProtKBCrossReferences : [];
  return xrefs.some((xr) => (xr as Record<string, unknown>).database === 'AlphaFoldDB');
}

function mapUniprotEntry(entry: Record<string, unknown>): ProteinSearchResult {
  const proteinDesc = (entry.proteinDescription as Record<string, unknown>) || {};
  const recName = (proteinDesc.recommendedName as Record<string, unknown>) || {};
  const fullNameObj = (recName.fullName as Record<string, unknown>) || {};
  const subNames = Array.isArray(proteinDesc.submissionNames) ? proteinDesc.submissionNames : [];
  const subFullName =
    subNames[0] && typeof (subNames[0] as Record<string, unknown>).fullName === 'object'
      ? ((subNames[0] as Record<string, unknown>).fullName as Record<string, unknown>).value
      : undefined;

  const genes = Array.isArray(entry.genes) ? entry.genes : [];
  const geneObj = genes[0] as Record<string, unknown> | undefined;
  const geneNameObj = geneObj?.geneName as Record<string, unknown> | undefined;

  const org = (entry.organism as Record<string, unknown>) || {};
  const seq = (entry.sequence as Record<string, unknown>) || {};

  return {
    uniprotId: String(entry.primaryAccession || '').toUpperCase(),
    entryName: String(entry.uniProtkbId || ''),
    proteinName: String(fullNameObj.value || subFullName || entry.uniProtkbId || 'Unnamed protein'),
    geneName: String(geneNameObj?.value || '—'),
    organism: String(org.scientificName || 'Unknown organism'),
    sequenceLength: Number(seq.length || 0),
    hasAlphaFold: extractAlphaFoldFlag(entry),
    pdbIds: extractPdbIds(entry),
    functionSummary: extractFunctionText(entry),
    sequence: typeof seq.value === 'string' ? seq.value : undefined,
  };
}

export async function searchProteinsLive(query: string): Promise<{
  results: ProteinSearchResult[];
  isDemoData: boolean;
  warning?: string;
}> {
  const clean = query.trim();
  if (!clean) return { results: [], isDemoData: false };

  try {
    let url: string;
    if (isValidUniprotId(clean)) {
      url = `https://rest.uniprot.org/uniprotkb/${encodeURIComponent(clean.toUpperCase())}.json`;
      const res = await safeFetch(url);
      if (res.ok) {
        const entry = (await res.json()) as Record<string, unknown>;
        return { results: [mapUniprotEntry(entry)], isDemoData: false };
      }
    }

    // If user typed a 4-char PDB ID, map to UniProt via RCSB or UniProt xref query
    if (isValidPdbId(clean)) {
      url = `https://rest.uniprot.org/uniprotkb/search?query=xref:pdb-${encodeURIComponent(
        clean.toUpperCase()
      )}&size=8&format=json`;
      const res = await safeFetch(url);
      if (res.ok) {
        const data = (await res.json()) as { results?: Array<Record<string, unknown>> };
        if (data.results && data.results.length > 0) {
          return { results: data.results.map(mapUniprotEntry), isDemoData: false };
        }
      }
      // Return direct RCSB PDB match
      const rcsbRes = await safeFetch(`https://data.rcsb.org/rest/v1/core/entry/${encodeURIComponent(clean.toUpperCase())}`);
      if (rcsbRes.ok) {
        const info = (await rcsbRes.json()) as Record<string, unknown>;
        const struct = (info.struct as Record<string, unknown>) || {};
        return {
          results: [
            {
              uniprotId: clean.toUpperCase(),
              entryName: `PDB:${clean.toUpperCase()}`,
              proteinName: String(struct.title || `RCSB PDB Entry ${clean.toUpperCase()}`),
              geneName: 'PDB',
              organism: 'Experimental structure (RCSB PDB)',
              sequenceLength: 0,
              hasAlphaFold: false,
              pdbIds: [clean.toUpperCase()],
              functionSummary: 'Experimental macromolecular structure retrieved directly from the RCSB Protein Data Bank.',
            },
          ],
          isDemoData: false,
        };
      }
    }

    // General UniProt text / gene / protein name search (prioritize reviewed entries)
    const cleanAlpha = clean.replace(/[^a-zA-Z0-9\s\-_]/g, ' ').trim();
    // Handle amino acid sequence query (>20 residues containing only AA letters)
    const compactSeq = clean.toUpperCase().replace(/\s+/g, '');
    if (compactSeq.length >= 20 && /^[ACDEFGHIKLMNPQRSTVWY]+$/.test(compactSeq)) {
      const motif = compactSeq.slice(0, 12);
      url = `https://rest.uniprot.org/uniprotkb/search?query=reviewed:true+AND+(*${encodeURIComponent(
        motif
      )}*)&size=6&format=json`;
    } else {
      url = `https://rest.uniprot.org/uniprotkb/search?query=(${encodeURIComponent(
        cleanAlpha
      )})+AND+reviewed:true&size=10&format=json`;
    }

    const res = await safeFetch(url);
    if (!res.ok) {
      throw new Error(`UniProt API responded with status ${res.status}`);
    }
    const data = (await res.json()) as { results?: Array<Record<string, unknown>> };
    const mapped = (data.results || []).map(mapUniprotEntry);
    return { results: mapped, isDemoData: false };
  } catch (err) {
    const q = clean.toUpperCase();
    const localHits = DEMO_PROTEINS.filter(
      (p) =>
        p.uniprotId.includes(q) ||
        p.geneName.toUpperCase().includes(q) ||
        p.proteinName.toUpperCase().includes(q)
    );
    return {
      results: localHits.length > 0 ? localHits : DEMO_PROTEINS,
      isDemoData: true,
      warning: `Live UniProt lookup was unreachable (${err instanceof Error ? err.message : 'network error'}). Showing clearly labeled offline reference entries.`,
    };
  }
}

export async function fetchAlphaFoldPrediction(uniprotId: string): Promise<{
  available: boolean;
  entryVersion?: string;
  pdbUrl?: string;
  cifUrl?: string;
  paeUrl?: string;
  globalPlddt?: number;
}> {
  try {
    const res = await safeFetch(
      `https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(uniprotId.toUpperCase())}`
    );
    if (!res.ok) return { available: false };
    const data = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(data) || data.length === 0) return { available: false };
    const first = data[0];
    return {
      available: true,
      entryVersion: String(first.latestVersion || first.modelEntityId || 'latest'),
      pdbUrl: typeof first.pdbUrl === 'string' ? first.pdbUrl : undefined,
      cifUrl: typeof first.cifUrl === 'string' ? first.cifUrl : undefined,
      paeUrl: typeof first.paeDocUrl === 'string' ? first.paeDocUrl : undefined,
      globalPlddt:
        typeof first.globalMetricValue === 'number'
          ? Number(first.globalMetricValue.toFixed(2))
          : undefined,
    };
  } catch {
    return { available: false };
  }
}

export async function fetchProteinMetadata(id: string): Promise<ProteinMetadata> {
  const clean = id.trim().toUpperCase();

  // Direct RCSB PDB lookup when given a 4-char PDB code
  if (isValidPdbId(clean) && !isValidUniprotId(clean)) {
    try {
      const rcsbRes = await safeFetch(`https://data.rcsb.org/rest/v1/core/entry/${encodeURIComponent(clean)}`);
      if (!rcsbRes.ok) throw new Error(`RCSB PDB entry ${clean} not found.`);
      const info = (await rcsbRes.json()) as Record<string, unknown>;
      const struct = (info.struct as Record<string, unknown>) || {};
      return {
        uniprotId: clean,
        entryName: `PDB:${clean}`,
        proteinName: String(struct.title || `RCSB PDB ${clean}`),
        geneName: clean,
        organism: 'Experimental PDB Entry',
        sequenceLength: 0,
        sequence: '',
        molecularWeightDa: 0,
        functionSummary: 'Experimental macromolecular structure retrieved from RCSB PDB.',
        subcellularLocation: 'Experimental crystal/cryo-EM structure',
        hasAlphaFold: false,
        pdbIds: [clean],
        source: 'rcsb',
        isDemoData: false,
        retrievedAt: new Date().toISOString(),
      };
    } catch (err) {
      throw new Error(`Unable to retrieve PDB entry ${clean}: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
  }

  try {
    const [uniRes, afMeta] = await Promise.all([
      safeFetch(`https://rest.uniprot.org/uniprotkb/${encodeURIComponent(clean)}.json`),
      fetchAlphaFoldPrediction(clean),
    ]);

    if (!uniRes.ok) {
      throw new Error(`UniProt entry ${clean} returned HTTP ${uniRes.status}.`);
    }

    const entry = (await uniRes.json()) as Record<string, unknown>;
    const mapped = mapUniprotEntry(entry);
    const seqObj = (entry.sequence as Record<string, unknown>) || {};
    const sequence = typeof seqObj.value === 'string' ? seqObj.value : '';
    const mw =
      typeof seqObj.molWeight === 'number'
        ? seqObj.molWeight
        : Math.round(estimateSequenceWeightKDa(sequence) * 1000);

    return {
      uniprotId: mapped.uniprotId,
      entryName: mapped.entryName,
      proteinName: mapped.proteinName,
      geneName: mapped.geneName,
      organism: mapped.organism,
      sequenceLength: mapped.sequenceLength,
      sequence,
      molecularWeightDa: mw,
      functionSummary: mapped.functionSummary,
      subcellularLocation: extractSubcellularLocation(entry),
      hasAlphaFold: afMeta.available,
      alphaFoldVersion: afMeta.entryVersion,
      alphaFoldPdbUrl: afMeta.pdbUrl,
      alphaFoldCifUrl: afMeta.cifUrl,
      alphaFoldPaeUrl: afMeta.paeUrl,
      globalPlddt: afMeta.globalPlddt,
      pdbIds: mapped.pdbIds,
      source: afMeta.available ? 'alphafold' : mapped.pdbIds.length > 0 ? 'rcsb' : 'alphafold',
      isDemoData: false,
      retrievedAt: new Date().toISOString(),
    };
  } catch (err) {
    const demo = getDemoFallbackMetadata(clean);
    if (demo) {
      return {
        ...demo,
        warning: `External UniProt/AlphaFold services were unavailable (${err instanceof Error ? err.message : 'network error'}). Loaded clearly labeled demonstration coordinates for ${demo.geneName} (${demo.uniprotId}).`,
      };
    }
    throw new Error(`Failed to fetch protein ${clean} from UniProt: ${err instanceof Error ? err.message : 'network error'}`);
  }
}

export async function fetchStructureText(
  id: string,
  metadata?: ProteinMetadata,
  preferAlphaFold = true
): Promise<{
  content: string;
  source: 'alphafold' | 'rcsb' | 'demo_fallback';
  paeRaw: unknown | null;
  isDemoData: boolean;
  warning?: string;
}> {
  const clean = id.trim().toUpperCase();

  // Case 1: direct 4-char PDB code
  if (isValidPdbId(clean) && !isValidUniprotId(clean)) {
    const res = await safeFetch(`https://files.rcsb.org/download/${encodeURIComponent(clean)}.pdb`, 18000);
    if (!res.ok) throw new Error(`RCSB PDB download failed for ${clean} (HTTP ${res.status}).`);
    return {
      content: await res.text(),
      source: 'rcsb',
      paeRaw: null,
      isDemoData: false,
    };
  }

  // Case 2: try AlphaFold DB first (or versioned prediction API URL so version changes v4->v5->v6 work automatically!)
  try {
    if (preferAlphaFold) {
      const af = metadata?.alphaFoldPdbUrl
        ? {
            available: true,
            pdbUrl: metadata.alphaFoldPdbUrl,
            paeUrl: metadata.alphaFoldPaeUrl,
          }
        : await fetchAlphaFoldPrediction(clean);

      if (af.available && af.pdbUrl) {
        const [pdbRes, paeRes] = await Promise.all([
          safeFetch(af.pdbUrl, 22000),
          af.paeUrl ? safeFetch(af.paeUrl, 16000).catch(() => null) : Promise.resolve(null),
        ]);
        if (pdbRes.ok) {
          let paeRaw: unknown = null;
          if (paeRes && paeRes.ok) {
            try {
              paeRaw = await paeRes.json();
            } catch {
              paeRaw = null;
            }
          }
          return {
            content: await pdbRes.text(),
            source: 'alphafold',
            paeRaw,
            isDemoData: false,
          };
        }
      }
    }

    // Fallback to first available experimental RCSB PDB cross-reference
    const pdbId = metadata?.pdbIds?.[0];
    if (pdbId && isValidPdbId(pdbId)) {
      const rcsbRes = await safeFetch(`https://files.rcsb.org/download/${encodeURIComponent(pdbId)}.pdb`, 18000);
      if (rcsbRes.ok) {
        return {
          content: await rcsbRes.text(),
          source: 'rcsb',
          paeRaw: null,
          isDemoData: false,
          warning: preferAlphaFold
            ? `No AlphaFold DB model available for ${clean}; loaded experimental RCSB structure ${pdbId}.`
            : undefined,
        };
      }
    }
  } catch (err) {
    // Fall through to clearly labeled demo model when external network is blocked
    const demoPdb = getDemoFallbackPdb(clean);
    if (demoPdb) {
      return {
        content: demoPdb,
        source: 'demo_fallback',
        paeRaw: null,
        isDemoData: true,
        warning: `Live AlphaFold DB / RCSB download unavailable (${err instanceof Error ? err.message : 'network error'}). Using clearly labeled synthetic demonstration coordinates.`,
      };
    }
    throw new Error(
      `Structure download failed for ${clean}: ${err instanceof Error ? err.message : 'network error'}`
    );
  }

  const demoPdb = getDemoFallbackPdb(clean);
  if (demoPdb) {
    return {
      content: demoPdb,
      source: 'demo_fallback',
      paeRaw: null,
      isDemoData: true,
      warning: `No live AlphaFold or RCSB structure could be retrieved for ${clean}. Loaded clearly labeled demonstration coordinates.`,
    };
  }

  throw new Error(`No AlphaFold DB or RCSB PDB structure is currently available for ${clean}.`);
}
