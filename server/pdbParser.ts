import {
  AtomRecord,
  BondPair,
  ChainSummary,
  DataSourceType,
  ParsedStructure,
  ResidueRecord,
  SecondaryStructureType,
} from '../src/types/protein.js';
import { classifyPlddt, getAminoAcid } from './chemistry.js';

const BACKBONE_DISPLAY_ATOMS = new Set(['N', 'CA', 'C', 'O', 'CB', 'SG', 'OG', 'OD1', 'OE1', 'NZ', 'NH1']);

export function detectFormat(content: string): 'pdb' | 'mmcif' {
  const sample = content.slice(0, 4000);
  if (sample.includes('data_') && sample.includes('_atom_site.')) {
    return 'mmcif';
  }
  return 'pdb';
}

function parsePdbAtoms(
  content: string
): {
  title: string;
  atoms: AtomRecord[];
  ssMap: Map<string, SecondaryStructureType>;
} {
  const lines = content.split(/\r?\n/);
  const atoms: AtomRecord[] = [];
  const ssMap = new Map<string, SecondaryStructureType>();
  let titleParts: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length < 4) continue;
    const rec = line.slice(0, 6).trim();

    if (rec === 'TITLE') {
      titleParts.push(line.slice(10).trim());
    } else if (rec === 'HELIX' && line.length >= 38) {
      const chainId = line[19]?.trim() || 'A';
      const start = parseInt(line.slice(21, 25).trim(), 10);
      const end = parseInt(line.slice(33, 37).trim(), 10);
      if (!Number.isNaN(start) && !Number.isNaN(end)) {
        for (let r = start; r <= end; r++) {
          ssMap.set(`${chainId}:${r}`, 'helix');
        }
      }
    } else if (rec === 'SHEET' && line.length >= 38) {
      const chainId = line[21]?.trim() || 'A';
      const start = parseInt(line.slice(22, 26).trim(), 10);
      const end = parseInt(line.slice(33, 37).trim(), 10);
      if (!Number.isNaN(start) && !Number.isNaN(end)) {
        for (let r = start; r <= end; r++) {
          ssMap.set(`${chainId}:${r}`, 'sheet');
        }
      }
    } else if (rec === 'ATOM' && line.length >= 54) {
      const serial = parseInt(line.slice(6, 11).trim(), 10) || atoms.length + 1;
      const name = line.slice(12, 16).trim();
      const altLoc = line[16] || ' ';
      if (altLoc !== ' ' && altLoc !== 'A') continue;
      const resName = line.slice(17, 20).trim();
      const chainId = line[21]?.trim() || 'A';
      const resSeq = parseInt(line.slice(22, 26).trim(), 10);
      if (Number.isNaN(resSeq)) continue;
      const x = parseFloat(line.slice(30, 38));
      const y = parseFloat(line.slice(38, 46));
      const z = parseFloat(line.slice(46, 54));
      if (Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) continue;
      const bFactor = line.length >= 66 ? parseFloat(line.slice(60, 66)) : 0;
      let element = line.length >= 78 ? line.slice(76, 78).trim().toUpperCase() : '';
      if (!element) {
        element = name.replace(/[0-9]/g, '').slice(0, 1).toUpperCase() || 'C';
      }
      atoms.push({
        serial,
        name,
        element,
        resName,
        chainId,
        resSeq,
        x,
        y,
        z,
        bFactor: Number.isNaN(bFactor) ? 0 : bFactor,
        isHetatm: false,
      });
    } else if (rec === 'ENDMDL') {
      // Stop at first model for multi-model NMR/ensemble files
      if (atoms.length > 0) break;
    }
  }

  return {
    title: titleParts.join(' ').replace(/\s+/g, ' ').trim(),
    atoms,
    ssMap,
  };
}

function tokenizeMmcifRow(line: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  const n = line.length;
  while (i < n) {
    while (i < n && (line[i] === ' ' || line[i] === '\t')) i++;
    if (i >= n) break;
    if (line[i] === '\'' || line[i] === '"') {
      const q = line[i++];
      let start = i;
      while (i < n && !(line[i] === q && (i + 1 === n || line[i + 1] === ' ' || line[i + 1] === '\t'))) {
        i++;
      }
      tokens.push(line.slice(start, i));
      if (i < n) i++;
    } else {
      let start = i;
      while (i < n && line[i] !== ' ' && line[i] !== '\t') i++;
      tokens.push(line.slice(start, i));
    }
  }
  return tokens;
}

function parseMmcifAtoms(content: string): {
  title: string;
  atoms: AtomRecord[];
  ssMap: Map<string, SecondaryStructureType>;
} {
  const lines = content.split(/\r?\n/);
  const atoms: AtomRecord[] = [];
  const ssMap = new Map<string, SecondaryStructureType>();
  let title = '';

  let inAtomLoop = false;
  let atomCols: string[] = [];
  let firstModelId: string | null = null;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const line = raw.trim();
    if (!line || line.startsWith('#')) {
      if (inAtomLoop && atomCols.length > 0 && atoms.length > 0) {
        inAtomLoop = false;
      }
      continue;
    }

    if (line.startsWith('_struct.title')) {
      const rest = line.slice('_struct.title'.length).trim().replace(/^['"]|['"]$/g, '');
      if (rest) title = rest;
      continue;
    }

    if (line === 'loop_') {
      inAtomLoop = false;
      atomCols = [];
      let j = i + 1;
      while (j < lines.length && lines[j].trim().startsWith('_')) {
        const col = lines[j].trim().split(/\s+/)[0];
        if (col.startsWith('_atom_site.')) {
          inAtomLoop = true;
          atomCols.push(col);
        }
        j++;
      }
      if (inAtomLoop) {
        i = j - 1;
      }
      continue;
    }

    if (inAtomLoop && atomCols.length > 0 && !line.startsWith('_')) {
      const row = tokenizeMmcifRow(line);
      if (row.length < atomCols.length) continue;
      const get = (colName: string) => {
        const idx = atomCols.indexOf(colName);
        return idx >= 0 ? row[idx] : '';
      };
      const group = get('_atom_site.group_PDB');
      if (group !== 'ATOM') continue;
      const modelNum = get('_atom_site.pdbx_PDB_model_num') || '1';
      if (firstModelId === null) firstModelId = modelNum;
      else if (modelNum !== firstModelId) continue;

      const alt = get('_atom_site.label_alt_id');
      if (alt && alt !== '.' && alt !== '?' && alt !== 'A') continue;

      const serial = parseInt(get('_atom_site.id'), 10) || atoms.length + 1;
      const name = get('_atom_site.auth_atom_id') || get('_atom_site.label_atom_id');
      const element = (get('_atom_site.type_symbol') || name[0] || 'C').toUpperCase();
      const resName = get('_atom_site.auth_comp_id') || get('_atom_site.label_comp_id');
      const chainId = get('_atom_site.auth_asym_id') || get('_atom_site.label_asym_id') || 'A';
      const resSeq = parseInt(get('_atom_site.auth_seq_id') || get('_atom_site.label_seq_id'), 10);
      const x = parseFloat(get('_atom_site.Cartn_x'));
      const y = parseFloat(get('_atom_site.Cartn_y'));
      const z = parseFloat(get('_atom_site.Cartn_z'));
      const bFactor = parseFloat(get('_atom_site.B_iso_or_equiv')) || 0;
      if (Number.isNaN(resSeq) || Number.isNaN(x) || Number.isNaN(y) || Number.isNaN(z)) continue;

      atoms.push({
        serial,
        name,
        element,
        resName,
        chainId,
        resSeq,
        x,
        y,
        z,
        bFactor,
        isHetatm: false,
      });
    }
  }

  return { title, atoms, ssMap };
}

/**
 * Lightweight backbone distance heuristic for secondary structure when HELIX/SHEET
 * records are absent (common in AlphaFold PDB files). Uses Cα(i)-Cα(i+3) & Cα(i)-Cα(i+4)
 * distance signatures.
 */
function assignBackboneSecondaryStructure(
  residues: ResidueRecord[],
  ssMap: Map<string, SecondaryStructureType>
) {
  if (ssMap.size > 0) {
    for (const res of residues) {
      res.secondaryStructure = ssMap.get(res.id) ?? 'coil';
    }
    return;
  }

  const dist = (a: ResidueRecord, b: ResidueRecord) => {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  };

  for (let i = 0; i < residues.length; i++) {
    const r = residues[i];
    if (i >= 1 && i + 3 < residues.length && residues[i + 3].chainId === r.chainId) {
      const d14 = dist(r, residues[i + 3]);
      const d2 = i + 2 < residues.length && residues[i + 2].chainId === r.chainId ? dist(r, residues[i + 2]) : 99;
      if (d14 >= 4.7 && d14 <= 6.2 && d2 >= 4.8 && d2 <= 6.3) {
        r.secondaryStructure = 'helix';
        continue;
      }
    }
    if (i + 2 < residues.length && residues[i + 2].chainId === r.chainId) {
      const d13 = dist(r, residues[i + 2]);
      if (d13 >= 6.1 && d13 <= 7.6) {
        r.secondaryStructure = 'sheet';
        continue;
      }
    }
    r.secondaryStructure = 'coil';
  }
}

export function parseStructureFile(
  content: string,
  options: {
    id: string;
    source: DataSourceType;
    isDemoData?: boolean;
    titleFallback?: string;
    warning?: string;
  }
): { structure: ParsedStructure; atoms: AtomRecord[] } {
  const format = detectFormat(content);
  const parsed = format === 'mmcif' ? parseMmcifAtoms(content) : parsePdbAtoms(content);

  if (parsed.atoms.length === 0) {
    throw new Error('No valid ATOM coordinate records found in the supplied structure file.');
  }

  const isConfidenceScalePlddt =
    options.source === 'alphafold' ||
    options.source === 'demo_fallback' ||
    content.toUpperCase().includes('ALPHAFOLD');

  // Group atoms by chainId:resSeq
  const residueBuckets = new Map<string, AtomRecord[]>();
  const residueOrder: string[] = [];

  for (const atom of parsed.atoms) {
    const key = `${atom.chainId}:${atom.resSeq}`;
    if (!residueBuckets.has(key)) {
      residueBuckets.set(key, []);
      residueOrder.push(key);
    }
    residueBuckets.get(key)!.push(atom);
  }

  const residues: ResidueRecord[] = [];
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let sumWeight = 18.015;

  for (const key of residueOrder) {
    const group = residueBuckets.get(key)!;
    const ca = group.find((a) => a.name === 'CA') ?? group[0];
    const aa = getAminoAcid(ca.resName);
    const avgB = group.reduce((acc, a) => acc + a.bFactor, 0) / group.length;
    const plddt = isConfidenceScalePlddt
      ? Math.max(0, Math.min(100, Number(avgB.toFixed(2))))
      : Number(avgB.toFixed(2));

    sumWeight += aa.weight;

    if (ca.x < minX) minX = ca.x;
    if (ca.y < minY) minY = ca.y;
    if (ca.z < minZ) minZ = ca.z;
    if (ca.x > maxX) maxX = ca.x;
    if (ca.y > maxY) maxY = ca.y;
    if (ca.z > maxZ) maxZ = ca.z;

    residues.push({
      id: key,
      chainId: ca.chainId,
      resSeq: ca.resSeq,
      resName: ca.resName,
      oneLetter: aa.one,
      x: Number(ca.x.toFixed(3)),
      y: Number(ca.y.toFixed(3)),
      z: Number(ca.z.toFixed(3)),
      plddt,
      confidenceCategory: classifyPlddt(isConfidenceScalePlddt ? plddt : 85),
      secondaryStructure: 'coil',
      hydrophobicity: aa.hydrophobicity,
      charge: aa.charge,
      polarity: aa.polarity,
      hbondDonor: aa.hbondDonor,
      hbondAcceptor: aa.hbondAcceptor,
      atomCount: group.length,
    });
  }

  assignBackboneSecondaryStructure(residues, parsed.ssMap);

  // Chain summaries & gap detection
  const chainMap = new Map<string, ResidueRecord[]>();
  for (const res of residues) {
    if (!chainMap.has(res.chainId)) chainMap.set(res.chainId, []);
    chainMap.get(res.chainId)!.push(res);
  }

  const chainIds = Array.from(chainMap.keys()).sort();
  const chains: ChainSummary[] = chainIds.map((cid) => {
    const list = chainMap.get(cid)!.sort((a, b) => a.resSeq - b.resSeq);
    const missingGaps: Array<{ from: number; to: number }> = [];
    for (let i = 1; i < list.length; i++) {
      if (list[i].resSeq - list[i - 1].resSeq > 1) {
        missingGaps.push({
          from: list[i - 1].resSeq + 1,
          to: list[i].resSeq - 1,
        });
      }
    }
    const avgPlddt =
      list.reduce((acc, r) => acc + r.plddt, 0) / Math.max(1, list.length);
    return {
      chainId: cid,
      residueCount: list.length,
      startRes: list[0].resSeq,
      endRes: list[list.length - 1].resSeq,
      missingGaps,
      avgPlddt: Number(avgPlddt.toFixed(2)),
    };
  });

  // Secondary counts
  let helix = 0;
  let sheet = 0;
  let coil = 0;
  for (const r of residues) {
    if (r.secondaryStructure === 'helix') helix++;
    else if (r.secondaryStructure === 'sheet') sheet++;
    else coil++;
  }

  // Center and radius of gyration
  const cx = residues.reduce((s, r) => s + r.x, 0) / Math.max(1, residues.length);
  const cy = residues.reduce((s, r) => s + r.y, 0) / Math.max(1, residues.length);
  const cz = residues.reduce((s, r) => s + r.z, 0) / Math.max(1, residues.length);
  const rgSq =
    residues.reduce((s, r) => s + (r.x - cx) ** 2 + (r.y - cy) ** 2 + (r.z - cz) ** 2, 0) /
    Math.max(1, residues.length);
  const radiusOfGyration = Number(Math.sqrt(rgSq).toFixed(2));

  // Build compact display atoms & covalent bonds (capped cleanly for fast WebGL transport)
  const displayAtomStride = residues.length > 900 ? 2 : 1;
  const displayAtoms: ParsedStructure['displayAtoms'] = [];
  const displayBonds: BondPair[] = [];
  const prevCByChain = new Map<string, AtomRecord>();

  let resIdx = 0;
  for (const key of residueOrder) {
    const shouldInclude = resIdx % displayAtomStride === 0;
    resIdx++;
    if (!shouldInclude) continue;
    const group = residueBuckets.get(key)!;
    const kept = group.filter((a) => BACKBONE_DISPLAY_ATOMS.has(a.name));
    const lookup = new Map<string, AtomRecord>();
    for (const a of kept) {
      lookup.set(a.name, a);
      displayAtoms.push({
        x: Number(a.x.toFixed(2)),
        y: Number(a.y.toFixed(2)),
        z: Number(a.z.toFixed(2)),
        element: a.element,
        chainId: a.chainId,
        resId: key,
        plddt: Number(a.bFactor.toFixed(1)),
      });
    }

    const nAtom = lookup.get('N');
    const caAtom = lookup.get('CA');
    const cAtom = lookup.get('C');
    const oAtom = lookup.get('O');
    const cbAtom = lookup.get('CB');

    const pushBond = (u?: AtomRecord, v?: AtomRecord) => {
      if (!u || !v) return;
      const d = Math.hypot(u.x - v.x, u.y - v.y, u.z - v.z);
      if (d > 2.2) return;
      displayBonds.push({
        a: [Number(u.x.toFixed(2)), Number(u.y.toFixed(2)), Number(u.z.toFixed(2))],
        b: [Number(v.x.toFixed(2)), Number(v.y.toFixed(2)), Number(v.z.toFixed(2))],
        chainId: u.chainId,
        resId: key,
        elementA: u.element,
        elementB: v.element,
      });
    };

    if (displayAtomStride === 1) {
      const prevC = prevCByChain.get(group[0].chainId);
      pushBond(prevC, nAtom);
    }
    pushBond(nAtom, caAtom);
    pushBond(caAtom, cAtom);
    pushBond(cAtom, oAtom);
    pushBond(caAtom, cbAtom);
    if (cAtom) prevCByChain.set(group[0].chainId, cAtom);
  }

  const size = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 1);

  return {
    structure: {
      format,
      id: options.id,
      title: parsed.title || options.titleFallback || options.id,
      source: options.source,
      isDemoData: Boolean(options.isDemoData),
      isConfidenceScalePlddt,
      chainIds,
      chains,
      residueCount: residues.length,
      atomCount: parsed.atoms.length,
      molecularWeightKDa: Number((sumWeight / 1000).toFixed(2)),
      radiusOfGyration,
      boundingBox: {
        min: [Number(minX.toFixed(2)), Number(minY.toFixed(2)), Number(minZ.toFixed(2))],
        max: [Number(maxX.toFixed(2)), Number(maxY.toFixed(2)), Number(maxZ.toFixed(2))],
        center: [
          Number(((minX + maxX) / 2).toFixed(2)),
          Number(((minY + maxY) / 2).toFixed(2)),
          Number(((minZ + maxZ) / 2).toFixed(2)),
        ],
        size: Number(size.toFixed(2)),
      },
      secondaryCounts: { helix, sheet, coil },
      residues,
      displayAtoms,
      displayBonds,
      rawPdbSnippet: content.slice(0, 1200),
      warning: options.warning,
    },
    atoms: parsed.atoms,
  };
}
