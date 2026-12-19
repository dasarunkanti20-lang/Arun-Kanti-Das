export interface AminoAcidInfo {
  three: string;
  one: string;
  name: string;
  weight: number; // average residue mass in Da
  hydrophobicity: number; // Kyte-Doolittle scale
  charge: 'positive' | 'negative' | 'neutral';
  polarity: 'hydrophobic' | 'polar' | 'charged' | 'special';
  hbondDonor: boolean;
  hbondAcceptor: boolean;
}

export const AMINO_ACIDS: Record<string, AminoAcidInfo> = {
  ALA: { three: 'ALA', one: 'A', name: 'Alanine', weight: 71.08, hydrophobicity: 1.8, charge: 'neutral', polarity: 'hydrophobic', hbondDonor: false, hbondAcceptor: false },
  ARG: { three: 'ARG', one: 'R', name: 'Arginine', weight: 156.19, hydrophobicity: -4.5, charge: 'positive', polarity: 'charged', hbondDonor: true, hbondAcceptor: false },
  ASN: { three: 'ASN', one: 'N', name: 'Asparagine', weight: 114.1, hydrophobicity: -3.5, charge: 'neutral', polarity: 'polar', hbondDonor: true, hbondAcceptor: true },
  ASP: { three: 'ASP', one: 'D', name: 'Aspartate', weight: 115.09, hydrophobicity: -3.5, charge: 'negative', polarity: 'charged', hbondDonor: false, hbondAcceptor: true },
  CYS: { three: 'CYS', one: 'C', name: 'Cysteine', weight: 103.14, hydrophobicity: 2.5, charge: 'neutral', polarity: 'special', hbondDonor: true, hbondAcceptor: true },
  GLN: { three: 'GLN', one: 'Q', name: 'Glutamine', weight: 128.13, hydrophobicity: -3.5, charge: 'neutral', polarity: 'polar', hbondDonor: true, hbondAcceptor: true },
  GLU: { three: 'GLU', one: 'E', name: 'Glutamate', weight: 129.12, hydrophobicity: -3.5, charge: 'negative', polarity: 'charged', hbondDonor: false, hbondAcceptor: true },
  GLY: { three: 'GLY', one: 'G', name: 'Glycine', weight: 57.05, hydrophobicity: -0.4, charge: 'neutral', polarity: 'special', hbondDonor: false, hbondAcceptor: false },
  HIS: { three: 'HIS', one: 'H', name: 'Histidine', weight: 137.14, hydrophobicity: -3.2, charge: 'positive', polarity: 'charged', hbondDonor: true, hbondAcceptor: true },
  ILE: { three: 'ILE', one: 'I', name: 'Isoleucine', weight: 113.16, hydrophobicity: 4.5, charge: 'neutral', polarity: 'hydrophobic', hbondDonor: false, hbondAcceptor: false },
  LEU: { three: 'LEU', one: 'L', name: 'Leucine', weight: 113.16, hydrophobicity: 3.8, charge: 'neutral', polarity: 'hydrophobic', hbondDonor: false, hbondAcceptor: false },
  LYS: { three: 'LYS', one: 'K', name: 'Lysine', weight: 128.17, hydrophobicity: -3.9, charge: 'positive', polarity: 'charged', hbondDonor: true, hbondAcceptor: false },
  MET: { three: 'MET', one: 'M', name: 'Methionine', weight: 131.19, hydrophobicity: 1.9, charge: 'neutral', polarity: 'hydrophobic', hbondDonor: false, hbondAcceptor: true },
  PHE: { three: 'PHE', one: 'F', name: 'Phenylalanine', weight: 147.18, hydrophobicity: 2.8, charge: 'neutral', polarity: 'hydrophobic', hbondDonor: false, hbondAcceptor: false },
  PRO: { three: 'PRO', one: 'P', name: 'Proline', weight: 97.12, hydrophobicity: -1.6, charge: 'neutral', polarity: 'special', hbondDonor: false, hbondAcceptor: false },
  SER: { three: 'SER', one: 'S', name: 'Serine', weight: 87.08, hydrophobicity: -0.8, charge: 'neutral', polarity: 'polar', hbondDonor: true, hbondAcceptor: true },
  THR: { three: 'THR', one: 'T', name: 'Threonine', weight: 101.11, hydrophobicity: -0.7, charge: 'neutral', polarity: 'polar', hbondDonor: true, hbondAcceptor: true },
  TRP: { three: 'TRP', one: 'W', name: 'Tryptophan', weight: 186.21, hydrophobicity: -0.9, charge: 'neutral', polarity: 'hydrophobic', hbondDonor: true, hbondAcceptor: false },
  TYR: { three: 'TYR', one: 'Y', name: 'Tyrosine', weight: 163.18, hydrophobicity: -1.3, charge: 'neutral', polarity: 'polar', hbondDonor: true, hbondAcceptor: true },
  VAL: { three: 'VAL', one: 'V', name: 'Valine', weight: 99.13, hydrophobicity: 4.2, charge: 'neutral', polarity: 'hydrophobic', hbondDonor: false, hbondAcceptor: false },
};

const FALLBACK_AA: AminoAcidInfo = {
  three: 'UNK',
  one: 'X',
  name: 'Unknown',
  weight: 110.0,
  hydrophobicity: 0,
  charge: 'neutral',
  polarity: 'special',
  hbondDonor: false,
  hbondAcceptor: false,
};

export const ONE_TO_THREE: Record<string, string> = Object.fromEntries(
  Object.values(AMINO_ACIDS).map((aa) => [aa.one, aa.three])
);

export function getAminoAcid(resName: string): AminoAcidInfo {
  const key = (resName || '').trim().toUpperCase();
  if (AMINO_ACIDS[key]) return AMINO_ACIDS[key];
  if (key.length === 1 && ONE_TO_THREE[key]) return AMINO_ACIDS[ONE_TO_THREE[key]];
  // Common protonation/modified residue aliases
  if (key === 'MSE') return AMINO_ACIDS.MET;
  if (key === 'HID' || key === 'HIE' || key === 'HIP' || key === 'HSD' || key === 'HSE') return AMINO_ACIDS.HIS;
  if (key === 'CYX' || key === 'CYM') return AMINO_ACIDS.CYS;
  return FALLBACK_AA;
}

export function classifyPlddt(score: number): 'very_high' | 'good' | 'low' | 'very_low' {
  if (score >= 90) return 'very_high';
  if (score >= 70) return 'good';
  if (score >= 50) return 'low';
  return 'very_low';
}

export function estimateSequenceWeightKDa(sequence: string): number {
  if (!sequence) return 0;
  let total = 18.015; // terminal H2O
  for (const ch of sequence.toUpperCase()) {
    const three = ONE_TO_THREE[ch];
    total += three ? AMINO_ACIDS[three].weight : 110;
  }
  return Number((total / 1000).toFixed(2));
}

// Conservative substitution groups for similarity scoring (simplified BLOSUM-inspired)
const SIMILARITY_GROUPS = [
  new Set(['A', 'V', 'L', 'I', 'M']),
  new Set(['F', 'W', 'Y']),
  new Set(['K', 'R', 'H']),
  new Set(['D', 'E']),
  new Set(['S', 'T', 'N', 'Q']),
  new Set(['C']),
  new Set(['G', 'P']),
];

export function areSimilarResidues(a: string, b: string): boolean {
  if (a === b) return true;
  for (const g of SIMILARITY_GROUPS) {
    if (g.has(a) && g.has(b)) return true;
  }
  return false;
}
