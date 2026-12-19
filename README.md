# ProteinFold Intelligence

AI-powered protein structure, AlphaFold confidence, and ligand-binding pocket analysis platform built with React, TypeScript, Tailwind CSS, Three.js, Recharts, jsPDF, and Express.

## Features

- **Live Scientific Integrations**: Queries **UniProt REST API**, **AlphaFold Protein Structure Database** (version-resilient prediction endpoint + PAE JSON), and **RCSB Protein Data Bank**.
- **Interactive 3D Molecular Viewer (Three.js / WebGL)**: Ribbon/cartoon backbone, ball-and-stick, molecular surface, and Cα trace representations with AlphaFold pLDDT, chain, secondary structure, and hydrophobicity coloring, chain toggles, residue picking, binding-pocket cavity overlays, and PNG snapshot export.
- **AlphaFold Confidence Analysis**: pLDDT tier breakdown (`>90`, `70–90`, `50–70`, `<50`), smoothed residue-wise profile chart, contiguous structural region detection, and interactive HTML5 Canvas PAE heatmap.
- **Geometric Binding-Site Detection**: Server-side 7-axis protein-solvent-protein (PSP) concavity grid scanning parsed atomic coordinates for enclosed cavities, ranking by volume, enclosure, hydrophobicity, and mean lining pLDDT.
- **Residue Neighborhood Analysis**: Configurable distance cutoff (`4–16 Å`) with polarity, Kyte-Doolittle hydrophobicity, charge, and H-bond donor/acceptor potential.
- **Protein Comparison**: Global Needleman-Wunsch pairwise sequence alignment, normalized confidence profile overlay, structural metrics table, and shared 4-mer motifs.
- **Reports & Exports**: Multi-page PDF reports embedding 3D structure snapshots, CSV exports for pockets and lining residues, PyMOL-compatible PDB download, and server-side Gemini structural observations.

## Local Setup

1. Install dependencies: `npm install`
2. Set `GEMINI_API_KEY` in `.env` (optional; only required for AI-generated report observations).
3. Start development server: `npm run dev`
4. Production build: `npm run build && npm start`

## Backend API Endpoints

- `POST /api/protein/search` — Search UniProt / RCSB PDB by accession, name, gene, PDB ID, or amino acid sequence motif.
- `GET /api/protein/:uniprotId` — Retrieve metadata and AlphaFold availability.
- `GET /api/protein/:uniprotId/structure` — Retrieve AlphaFold or RCSB coordinates.
- `POST /api/analysis/run` — Run full retrieval, parsing, confidence, pocket, and neighborhood pipeline.
- `POST /api/analysis/structure` — Parse and analyze uploaded PDB or mmCIF files.
- `POST /api/analysis/confidence` — Extract pLDDT categories, regions, and PAE summary.
- `POST /api/analysis/pockets` — Execute 3D geometric PSP cavity detection.
- `POST /api/analysis/residues` — Compute distance-based neighborhood properties.
- `POST /api/analysis/compare` — Compare two proteins by sequence and structure metrics.
- `POST /api/analysis/insights` — Generate evidence-grounded structural observations via Gemini API.
- `GET /api/reports`, `POST /api/reports`, `GET /api/reports/:reportId` — Manage report archive.
- `GET /api/history`, `DELETE /api/history/:id` — Manage persisted analysis history.

## Scientific Notes & Limitations

- AlphaFold **pLDDT** estimates local Cα coordinate confidence and does not indicate binding affinity, catalytic activity, or ligand specificity.
- **Binding pockets** are geometric concavities computed from atomic coordinates using a PSP heuristic grid rather than experimental docking energies.
- **Residue proximity** does not confirm hydrogen bonding or direct ligand interaction.
- When external UniProt/AlphaFold/RCSB endpoints are unreachable, EGFR (`P00533`) and curated reference targets fall back to clearly labeled offline demonstration coordinates.
