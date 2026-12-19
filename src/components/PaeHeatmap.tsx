import React, { useEffect, useRef, useState } from 'react';
import { PaeData } from '../types/protein';

interface PaeHeatmapProps {
  pae: PaeData;
}

/**
 * Renders the real AlphaFold Predicted Aligned Error (PAE) matrix using an
 * authentic green-to-pale-cream scientific ramp with interactive crosshair readout.
 */
export const PaeHeatmap: React.FC<PaeHeatmapProps> = ({ pae }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    scoredRes: number;
    alignedRes: number;
    errorA: number;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !pae.available || pae.matrixSize === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const n = pae.matrixSize;
    canvas.width = n;
    canvas.height = n;
    const img = ctx.createImageData(n, n);
    const maxV = Math.max(pae.maxValue, 25);

    for (let i = 0; i < n * n; i++) {
      const v = pae.values[i] ?? 0;
      const t = Math.max(0, Math.min(1, v / maxV));
      // Deep AlphaFold teal/green (0 Å) -> cyan-slate -> near-white (max Å)
      const r = Math.round(13 + t * (241 - 13));
      const g = Math.round(148 + t * (245 - 148) - (1 - t) * 28);
      const b = Math.round(136 + t * (249 - 136) - (1 - t) * 38);
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [pae]);

  if (!pae.available) {
    return (
      <div className="flex h-72 flex-col items-center justify-center rounded-lg border border-dashed border-[#1E2B45] bg-[#0B1220] px-6 text-center">
        <p className="text-sm font-medium text-slate-300">PAE matrix not available for this structure</p>
        <p className="mt-1 max-w-md text-xs text-slate-400">{pae.sourceNote}</p>
      </div>
    );
  }

  const handleMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xFrac = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
    const yFrac = Math.max(0, Math.min(0.999, (e.clientY - rect.top) / rect.height));
    const col = Math.floor(xFrac * pae.matrixSize);
    const row = Math.floor(yFrac * pae.matrixSize);
    const val = pae.values[row * pae.matrixSize + col] ?? 0;
    setHoverInfo({
      scoredRes: Math.max(1, Math.round((col / pae.matrixSize) * pae.originalLength)),
      alignedRes: Math.max(1, Math.round((row / pae.matrixSize) * pae.originalLength)),
      errorA: val,
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Aligned residue index vs. scored residue index ({pae.originalLength} aa)</span>
        <span className="font-data text-slate-300">
          {hoverInfo
            ? `Scored ${hoverInfo.scoredRes} · Aligned ${hoverInfo.alignedRes} · Error ${hoverInfo.errorA.toFixed(1)} Å`
            : `Mean PAE: ${pae.meanPae.toFixed(1)} Å`}
        </span>
      </div>

      <div className="relative mx-auto w-full max-w-[380px] aspect-square overflow-hidden rounded-md border border-[#1E2B45]">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMove}
          onMouseLeave={() => setHoverInfo(null)}
          className="h-full w-full cursor-crosshair [image-rendering:pixelated]"
        />
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span className="font-data">0 Å (High relative certainty)</span>
        <div
          className="mx-3 h-2 flex-1 rounded-sm"
          style={{
            background: 'linear-gradient(90deg, rgb(13,120,98) 0%, rgb(130,196,192) 50%, rgb(241,245,249) 100%)',
          }}
        />
        <span className="font-data">{pae.maxValue.toFixed(0)} Å (Uncertain)</span>
      </div>
    </div>
  );
};
