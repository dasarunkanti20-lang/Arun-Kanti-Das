import { ProteinMetadata, ProteinSearchResult } from '../src/types/protein.js';

export const DEMO_PROTEINS: ProteinSearchResult[] = [
  {
    uniprotId: 'P00533',
    entryName: 'EGFR_HUMAN',
    proteinName: 'Epidermal growth factor receptor',
    geneName: 'EGFR',
    organism: 'Homo sapiens',
    sequenceLength: 1210,
    hasAlphaFold: true,
    pdbIds: ['1M17', '2ITY', '4HJO', '5UG9'],
    functionSummary:
      'Receptor tyrosine kinase binding ligands of the EGF family and activating RAS-RAF-MEK-ERK, PI3K-AKT, and STAT signaling pathways. Offline reference entry.',
  },
  {
    uniprotId: 'P04637',
    entryName: 'P53_HUMAN',
    proteinName: 'Cellular tumor antigen p53',
    geneName: 'TP53',
    organism: 'Homo sapiens',
    sequenceLength: 393,
    hasAlphaFold: true,
    pdbIds: ['1TUP', '2OCJ', '3Q05'],
    functionSummary:
      'Acts as a tumor suppressor in many tumor types; induces growth arrest or apoptosis depending on the physiological circumstances and cell type. Offline reference entry.',
  },
  {
    uniprotId: 'P15056',
    entryName: 'BRAF_HUMAN',
    proteinName: 'Serine/threonine-protein kinase B-raf',
    geneName: 'BRAF',
    organism: 'Homo sapiens',
    sequenceLength: 766,
    hasAlphaFold: true,
    pdbIds: ['1UWH', '3OG7', '4RZV'],
    functionSummary:
      'Protein kinase involved in the transduction of mitogenic signals from the cell membrane to the nucleus via the MAPK pathway. Offline reference entry.',
  },
  {
    uniprotId: 'P01116',
    entryName: 'RASK_HUMAN',
    proteinName: 'GTPase KRas',
    geneName: 'KRAS',
    organism: 'Homo sapiens',
    sequenceLength: 189,
    hasAlphaFold: true,
    pdbIds: ['4OBE', '6OIM', '6USX'],
    functionSummary:
      'Ras proteins bind GDP/GTP and possess intrinsic GTPase activity, acting as molecular switches in cell proliferation. Offline reference entry.',
  },
];

const DEMO_SEQUENCES: Record<string, string> = {
  P00533:
    'MRPSGTAGAALLALLAALCPASRALEEKKVCQGTSNKLTQLGTFEDHFLSLQRMFNNCEVVLGNLEITYVQRNYDLSFLKTIQEVAGYVLIALNTVERIPLENLQIIRGNMYYENSYALAVLSNYDANKTGLKELPMRNLQEILHGAVRFSNNPALCNVESIQWRDIVSSDFLSNMSMDFQNHLGSCQKCDPSCPNGSCWGAGEENCQKLTKIICAQQCSGRCRGKSPSDCCHNQCAAGCTGPRESDCLVCRKFRDEATCKDTCPPLMLYNPTTYQMDVNPEGKYSFGATCVKKCPRNYVVTDHGSCVRACGADSYEMEEDGVRKCKKCEGPCRKVCNGIGIGEFKDSLSINATNIKHFKNCTSISGDLHILPVAFRGDSFTHTPPLDPQELDILKTVKEITGFLLIQAWPENRTDLHAFENLEIIRGRTKQHGQFSLAVVSLNITSLGLRSLKEISDGDVIISGNKNLCYANTINWKKLFGTSGQKTKIISNRGENSCKATGQVCHALCSPEGCWGPEPRDCVSCRNVSRGRECVDKCNLLEGEPREFVENSECIQCHPECLPQAMNITCTGRGPDNCIQCAHYIDGPHCVKTCPAGVMGENNTLVWKYADAGHVCHLCHPNCTYGCTGPGLEGCPTNGPKIPSIATGMVGALLLLLVVALGIGLFMRRRHIVRKRTLRRLLQERELVEPLTPSGEAPNQALLRILKETEFKKIKVLGSGAFGTVYKGLWIPEGEKVKIPVAIKELREATSPKANKEILDEAYVMASVDNPHVCRLLGICLTSTVQLITQLMPFGCLLDYVREHKDNIGSQYLLNWCVQIAKGMNYLEDRRLVHRDLAARNVLVKTPQHVKITDFGLAKLLGAEEKEYHAEGGKVPIKWMALESILHRIYTHQSDVWSYGVTVWELMTFGSKPYDGIPASEISSILEKGERLPQPPICTIDVYMIMVKCWMIDADSRPKFRELIIEFSKMARDPQRYLVIQGDERMHLPSPTDSNFYRALMDEEDMDDVVDADEYLIPQQGFFSSPSTSRTPLLSSLSATSNNSTVACIDRNGLQSCPIKEDSFLQRYSSDPTGALTEDSIDDTFLPVPEYINQSVPKRPAGSVQNPVYHNQPLNPAPSRDPHYQDPHSTAVGNPEYLNTVQPTCVNSTFDSPAHWAQKGSHQISLDNPDYQQDFFPKEAKPNGIFKGSTAENAEYLRVAPQSSEFIGA',
};

export function getDemoFallbackMetadata(uniprotId: string): ProteinMetadata | null {
  const hit = DEMO_PROTEINS.find((p) => p.uniprotId === uniprotId.toUpperCase());
  if (!hit) return null;
  return {
    uniprotId: hit.uniprotId,
    entryName: hit.entryName,
    proteinName: hit.proteinName,
    geneName: hit.geneName,
    organism: hit.organism,
    sequenceLength: hit.sequenceLength,
    sequence: DEMO_SEQUENCES[hit.uniprotId] || '',
    molecularWeightDa: hit.sequenceLength * 110,
    functionSummary: hit.functionSummary,
    subcellularLocation: 'Plasma membrane / Cytoplasm (offline reference)',
    hasAlphaFold: false,
    pdbIds: hit.pdbIds,
    source: 'demo_fallback',
    isDemoData: true,
    retrievedAt: new Date().toISOString(),
  };
}

/**
 * Generates a compact, geometrically valid bi-lobed kinase-domain PDB ONLY as a
 * clearly labeled offline fallback when external UniProt/AlphaFold/RCSB APIs are
 * unreachable. Creates realistic helices, sheets, and a central ATP-cleft concavity
 * so every UI workflow remains inspectable without pretending it is real AlphaFold data.
 */
export function getDemoFallbackPdb(uniprotId: string): string | null {
  const hit = DEMO_PROTEINS.find((p) => p.uniprotId === uniprotId.toUpperCase());
  if (!hit) return null;

  const lines: string[] = [
    `HEADER    OFFLINE DEMONSTRATION MODEL             18-DEC-26   DEMO`,
    `TITLE     DEMO FALLBACK ONLY - ${hit.geneName} (${hit.uniprotId}) BILOBED KINASE FOLD`,
    `REMARK   1 EXTERNAL ALPHAFOLD/RCSB UNAVAILABLE. SYNTHETIC COORDINATES FOR UI DEMO.`,
  ];

  const seq =
    'TEFKKIKVLGSGAFGTVYKGLWIPEGEKVKIPVAIKELREATSPKANKEILDEAYVMASVDNPHVCRLLGICLTSTVQLITQLMPFGCLLDYVREHKDNIGSQYLLNWCVQIAKGMNYLEDRRLVHRDLAARNVLVKTPQHVKITDFGLAKLLGAEEKEYHAEGGKVPIKWMALESILHRIYTHQSDVWSYGVTVWELMTFGSKPYDGIPASEISSILEKGERLPQPPICTIDVYMIMVKCWMIDADSRPKFRELIIEFSKM';
  const threeMap: Record<string, string> = {
    A: 'ALA', R: 'ARG', N: 'ASN', D: 'ASP', C: 'CYS', E: 'GLU', Q: 'GLN', G: 'GLY',
    H: 'HIS', I: 'ILE', L: 'LEU', K: 'LYS', M: 'MET', F: 'PHE', P: 'PRO', S: 'SER',
    T: 'THR', W: 'TRP', Y: 'TYR', V: 'VAL',
  };

  let atomSerial = 1;
  const fmt = (n: number) => n.toFixed(3).padStart(8, ' ');
  const pushAtom = (name: string, el: string, resName: string, resSeq: number, x: number, y: number, z: number, b: number) => {
    const aName = name.length === 4 ? name : ` ${name.padEnd(3, ' ')}`;
    lines.push(
      `ATOM  ${String(atomSerial++).padStart(5, ' ')} ${aName} ${resName} A${String(resSeq).padStart(4, ' ')}    ${fmt(x)}${fmt(y)}${fmt(z)}  1.00${b.toFixed(2).padStart(6, ' ')}           ${el}`
    );
  };

  // Bi-lobed fold creating a clear central binding cleft between N-lobe (+Y) and C-lobe (-Y)
  for (let i = 0; i < seq.length; i++) {
    const resSeq = 700 + i;
    const resName = threeMap[seq[i]] || 'ALA';
    const lobeT = i / seq.length;
    let x: number, y: number, z: number, plddt: number;

    if (i < 85) {
      // N-lobe beta-sheet + C-helix above the cleft
      const s = i * 0.55;
      const arch = Math.sin((i / 85) * Math.PI);
      x = Math.cos(s) * (7.5 + 3.5 * arch) + (i > 48 && i < 66 ? 9 : 0);
      y = 9.5 + Math.sin(i * 0.14) * 5.2 + (i > 35 && i < 48 ? 2 : 0);
      z = Math.sin(s) * (7.2 + 2.5 * arch);
      plddt = i < 12 ? 54 + i * 2 : 84 + Math.sin(i * 0.25) * 11;
    } else if (i < 105) {
      // Hinge region dipping right around the ATP cleft
      const h = (i - 85) / 20;
      x = -9.5 + h * 15;
      y = 4.5 - Math.sin(h * Math.PI) * 5.5;
      z = -7.5 + h * 13;
      plddt = 92 + Math.sin(i * 0.4) * 4;
    } else if (i < 225) {
      // C-lobe alpha-helical bundle cradling the lower side of the cleft
      const c = (i - 105);
      const helixIdx = Math.floor(c / 20);
      const t = (c % 20) / 19;
      const angle = helixIdx * 1.05;
      const r = 10.5;
      const cx = Math.cos(angle) * r;
      const cz = Math.sin(angle) * r;
      x = cx + Math.cos(c * 1.75) * 2.3;
      y = -4.5 - (helixIdx % 2 === 0 ? t * 14 : (1 - t) * 14);
      z = cz + Math.sin(c * 1.75) * 2.3;
      plddt = c > 50 && c < 72 ? 61 + Math.sin(c) * 9 : 88 + Math.cos(c * 0.3) * 8;
    } else {
      // C-terminal flexible tail (demonstrates AlphaFold low-pLDDT region)
      const tail = i - 225;
      x = 12 + tail * 0.9;
      y = -15 + Math.sin(tail * 0.4) * 5.5;
      z = -4 + Math.cos(tail * 0.35) * 6;
      plddt = Math.max(32, 66 - tail * 1.4);
    }

    const clamped = Math.max(28, Math.min(98, plddt));
    // Backbone N, CA, C, O, CB
    pushAtom('N', 'N', resName, resSeq, x - 0.9, y + 0.5, z - 0.4, clamped);
    pushAtom('CA', 'C', resName, resSeq, x, y, z, clamped);
    pushAtom('C', 'C', resName, resSeq, x + 0.9, y - 0.5, z + 0.4, clamped);
    pushAtom('O', 'O', resName, resSeq, x + 1.1, y - 1.3, z + 1.0, clamped);
    if (resName !== 'GLY') {
      const sign = lobeT < 0.5 ? -1 : 1;
      pushAtom('CB', 'C', resName, resSeq, x + Math.sin(i) * 1.1, y + sign * 1.0, z + Math.cos(i) * 1.1, clamped);
    }
  }
  lines.push('END');
  return lines.join('\n');
}
