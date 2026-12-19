import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  ActiveAnalysisBundle,
  BindingPocket,
  NearbyResidueAnalysis,
} from '../types/protein';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeCsv(val: string | number | boolean): string {
  const s = String(val);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportPocketsCsv(uniprotId: string, pockets: BindingPocket[]) {
  const headers = [
    'Pocket ID',
    'Rank',
    'Prediction Score',
    'Volume (A^3)',
    'Enclosure Ratio',
    'Hydrophobic Ratio',
    'Polar Ratio',
    'Charged Ratio',
    'Mean pLDDT',
    'Nearby Residues',
    'Center X',
    'Center Y',
    'Center Z',
    'Method',
  ];
  const rows = pockets.map((p) => [
    p.id,
    p.rank,
    p.predictionScore,
    p.volumeA3,
    p.enclosureRatio,
    p.hydrophobicRatio,
    p.polarRatio,
    p.chargedRatio,
    p.meanPlddt,
    p.nearbyResidueCount,
    p.center[0],
    p.center[1],
    p.center[2],
    p.method,
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `${uniprotId}_binding_pockets.csv`);
}

export function exportResiduesCsv(uniprotId: string, pocketId: string, residues: NearbyResidueAnalysis[]) {
  const headers = [
    'Residue ID',
    'Chain',
    'Residue Number',
    'Residue Name',
    'Distance (A)',
    'pLDDT / B-factor',
    'Polarity',
    'Hydrophobicity (KD)',
    'Charge',
    'H-Bond Donor',
    'H-Bond Acceptor',
    'Secondary Structure',
  ];
  const rows = residues.map((r) => [
    r.id,
    r.chainId,
    r.resSeq,
    r.resName,
    r.distanceA,
    r.plddt,
    r.polarity,
    r.hydrophobicity,
    r.charge,
    r.hbondDonor ? 'Yes' : 'No',
    r.hbondAcceptor ? 'Yes' : 'No',
    r.secondaryStructure,
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');
  triggerDownload(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
    `${uniprotId}_${pocketId}_nearby_residues.csv`
  );
}

export function exportStructurePdb(uniprotId: string, rawText: string) {
  triggerDownload(new Blob([rawText], { type: 'chemical/x-pdb;charset=utf-8;' }), `${uniprotId}_structure.pdb`);
}

export function generatePdfReport(
  bundle: ActiveAnalysisBundle,
  snapshotDataUrl?: string | null
) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 42;
  let y = 46;

  // Header Banner
  doc.setFillColor(10, 18, 34);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(34, 211, 238);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text('PROTEINFOLD INTELLIGENCE  ·  STRUCTURAL ANALYSIS REPORT', margin, 32);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text(`${bundle.metadata.geneName} — ${bundle.metadata.uniprotId}`, margin, 56);

  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(180, 198, 224);
  const titleLine =
    bundle.metadata.proteinName.length > 78
      ? `${bundle.metadata.proteinName.slice(0, 75)}...`
      : bundle.metadata.proteinName;
  doc.text(
    `${titleLine}  ·  ${bundle.metadata.organism}  ·  ${new Date().toLocaleDateString()}`,
    margin,
    74
  );

  y = 112;

  if (bundle.metadata.isDemoData) {
    doc.setFillColor(254, 243, 199);
    doc.rect(margin, y - 12, pageWidth - margin * 2, 26, 'F');
    doc.setTextColor(146, 64, 14);
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text(
      'NOTE: Offline demonstration fallback coordinates were used because external AlphaFold/RCSB APIs were unavailable.',
      margin + 10,
      y + 4
    );
    y += 30;
  }

  // 1. Protein Identification
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Protein Identification & Structure Metadata', margin, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    head: [['Property', 'Value', 'Property', 'Value']],
    body: [
      ['UniProt Accession', bundle.metadata.uniprotId, 'Gene Symbol', bundle.metadata.geneName],
      ['Organism', bundle.metadata.organism, 'Data Source', bundle.metadata.source.toUpperCase()],
      ['Sequence Length', `${bundle.metadata.sequenceLength} aa`, 'Modeled Residues', `${bundle.structure.residueCount}`],
      ['Molecular Weight', `${bundle.structure.molecularWeightKDa} kDa`, 'Radius of Gyration', `${bundle.structure.radiusOfGyration} Å`],
      ['Chains', bundle.structure.chainIds.join(', '), 'AlphaFold Version', bundle.metadata.alphaFoldVersion || 'N/A'],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // 2. Sequence Excerpt
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('2. Sequence Excerpt', margin, y);
  y += 12;
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(51, 65, 85);
  const seqPreview = (bundle.metadata.sequence || '').slice(0, 320);
  const wrappedSeq = doc.splitTextToSize(
    seqPreview + (bundle.metadata.sequence.length > 320 ? ' ... (truncated)' : ''),
    pageWidth - margin * 2
  );
  doc.text(wrappedSeq, margin, y);
  y += wrappedSeq.length * 10 + 14;

  // 3. Optional 3D Snapshot
  if (snapshotDataUrl && snapshotDataUrl.startsWith('data:image/')) {
    if (y > 540) {
      doc.addPage();
      y = 46;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('3. 3D Structure Visualization Snapshot', margin, y);
    y += 10;
    const imgW = pageWidth - margin * 2;
    const imgH = Math.min(220, imgW * 0.48);
    doc.addImage(snapshotDataUrl, 'PNG', margin, y, imgW, imgH);
    y += imgH + 18;
  }

  // 4. Confidence Analysis
  if (y > 600) {
    doc.addPage();
    y = 46;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('4. AlphaFold Confidence Analysis', margin, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: { fillColor: [14, 116, 144], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    head: [['Category', 'Score Range', 'Residue Count', 'Fraction']],
    body: bundle.confidence.categories.map((c) => [
      c.label,
      c.range,
      c.count,
      `${c.percentage}%`,
    ]),
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  const confNote = doc.splitTextToSize(
    `Average: ${bundle.confidence.averagePlddt}  |  Median: ${bundle.confidence.medianPlddt}  |  Range: ${bundle.confidence.minPlddt}–${bundle.confidence.maxPlddt}  |  PAE Available: ${bundle.confidence.pae.available ? `Yes (Mean ${bundle.confidence.pae.meanPae} Å)` : 'No'}. ${bundle.confidence.interpretationNote}`,
    pageWidth - margin * 2
  );
  doc.text(confNote, margin, y);
  y += confNote.length * 11 + 14;

  // 5. Binding Pocket Results
  if (y > 580) {
    doc.addPage();
    y = 46;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('5. Candidate Binding-Pocket Detection', margin, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 8 },
    head: [['ID', 'Score', 'Volume (Å³)', 'Enclosure', 'Hydrophobic', 'Mean pLDDT', 'Center (X, Y, Z)']],
    body: bundle.pockets.pockets.map((p) => [
      p.id,
      p.predictionScore.toFixed(3),
      p.volumeA3.toFixed(1),
      `${(p.enclosureRatio * 100).toFixed(0)}%`,
      `${(p.hydrophobicRatio * 100).toFixed(0)}%`,
      p.meanPlddt.toFixed(1),
      `${p.center[0]}, ${p.center[1]}, ${p.center[2]}`,
    ]),
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;

  // 6. Nearby Residues (Top pocket)
  if (bundle.residues && bundle.residues.residues.length > 0) {
    if (y > 560) {
      doc.addPage();
      y = 46;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(`6. Candidate Lining Residues (${bundle.residues.pocketId}, ≤ ${bundle.residues.cutoffA} Å)`, margin, y);
    y += 10;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'striped',
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7.5 },
      head: [['Residue', 'Chain', 'Dist (Å)', 'Polarity', 'KD Hydrophob.', 'Charge', 'H-Bond', 'pLDDT']],
      body: bundle.residues.residues.slice(0, 22).map((r) => [
        `${r.resName} ${r.resSeq}`,
        r.chainId,
        r.distanceA.toFixed(2),
        r.polarity,
        r.hydrophobicity.toFixed(1),
        r.charge,
        `${r.hbondDonor ? 'D' : ''}${r.hbondAcceptor ? 'A' : ''}` || '—',
        r.plddt.toFixed(1),
      ]),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
  }

  // 7. AI Structural Observations (if generated)
  if (bundle.insights) {
    if (y > 520) {
      doc.addPage();
      y = 46;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('7. Computational Observations & Scientific Synthesis', margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    const execLines = doc.splitTextToSize(bundle.insights.executiveSummary, pageWidth - margin * 2);
    doc.text(execLines, margin, y);
    y += execLines.length * 11 + 8;

    const addBullets = (heading: string, items: string[]) => {
      if (y > 700) {
        doc.addPage();
        y = 46;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(14, 116, 144);
      doc.text(heading, margin, y);
      y += 12;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(51, 65, 85);
      for (const item of items) {
        const lines = doc.splitTextToSize(`• ${item}`, pageWidth - margin * 2 - 6);
        if (y + lines.length * 10 > 770) {
          doc.addPage();
          y = 46;
        }
        doc.text(lines, margin + 6, y);
        y += lines.length * 10.5 + 3;
      }
      y += 6;
    };

    addBullets('Structural Observations', bundle.insights.structuralObservations);
    addBullets('Candidate Binding-Site Hypotheses', bundle.insights.bindingSiteHypotheses);
    addBullets('Limitations & Cautions', bundle.insights.limitationsAndCautions);
    addBullets('Recommended Follow-Up', bundle.insights.suggestedNextSteps);
  }

  // Footer Limitations & References on last page
  if (y > 680) {
    doc.addPage();
    y = 46;
  }
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Limitations & Scientific References', margin, y);
  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const refs = [
    '1. Jumper, J. et al. Highly accurate protein structure prediction with AlphaFold. Nature 596, 583–589 (2021).',
    '2. Varadi, M. et al. AlphaFold Protein Structure Database: massively expanding the structural coverage of protein-sequence space. Nucleic Acids Res. (2022–2024).',
    '3. UniProt Consortium. UniProt: the Universal Protein Knowledgebase. Nucleic Acids Res. (2023).',
    '4. Berman, H. M. et al. The Protein Data Bank. Nucleic Acids Res. 28, 235–242 (2000).',
    'Note: Candidate pockets are identified via geometric PSP probe-grid concavity heuristics. AlphaFold pLDDT reflects model confidence, not ligand binding affinity. Validate computationally predicted sites experimentally.',
  ];
  for (const line of refs) {
    const wrapped = doc.splitTextToSize(line, pageWidth - margin * 2);
    doc.text(wrapped, margin, y);
    y += wrapped.length * 9.5 + 2;
  }

  doc.save(`${bundle.metadata.uniprotId}_ProteinFold_Report.pdf`);
}
