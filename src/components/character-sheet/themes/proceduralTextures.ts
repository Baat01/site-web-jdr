export interface ProceduralTextures {
  parchmentTexture: string;
  leatherTexture: string;
  washiTexture: string;
  goldSilkTexture: string;
  comicPaperTexture: string;
}

const SIZE = 256;

const EMPTY_TEXTURES: ProceduralTextures = {
  parchmentTexture: '',
  leatherTexture: '',
  washiTexture: '',
  goldSilkTexture: '',
  comicPaperTexture: '',
};

let cachedTextures: ProceduralTextures | null = null;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createTileCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  return canvas;
}

function canvasToCssUrl(canvas: HTMLCanvasElement): string {
  try {
    const dataUrl = canvas.toDataURL('image/png');
    if (dataUrl && dataUrl.startsWith('data:image/png')) {
      return `url("${dataUrl}")`;
    }
  } catch {
    // Fallback propre si canvas bloqué
  }
  return '';
}

function buildPeriodicLattice(period: number, seed: number): Float32Array {
  const rand = mulberry32(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i += 1) {
    grid[i] = rand();
  }
  return grid;
}

function samplePeriodicNoise(
  x: number,
  y: number,
  period: number,
  grid: Float32Array
): number {
  const gx = ((x / SIZE) * period) % period;
  const gy = ((y / SIZE) * period) % period;
  const ix0 = Math.floor(gx);
  const iy0 = Math.floor(gy);
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;
  const fx = gx - ix0;
  const fy = gy - iy0;
  const u = (1 - Math.cos(fx * Math.PI)) * 0.5;
  const v = (1 - Math.cos(fy * Math.PI)) * 0.5;

  const v00 = grid[iy0 * period + ix0];
  const v10 = grid[iy0 * period + ix1];
  const v01 = grid[iy1 * period + ix0];
  const v11 = grid[iy1 * period + ix1];

  const nx0 = v00 * (1 - u) + v10 * u;
  const nx1 = v01 * (1 - u) + v11 * u;
  return nx0 * (1 - v) + nx1 * v;
}

function drawWrapped(
  drawFn: (ox: number, oy: number) => void
): void {
  for (let ox = -SIZE; ox <= SIZE; ox += SIZE) {
    for (let oy = -SIZE; oy <= SIZE; oy += SIZE) {
      drawFn(ox, oy);
    }
  }
}

function generateParchmentTexture(): string {
  const canvas = createTileCanvas();
  if (!canvas) return '';
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const lowA = buildPeriodicLattice(4, 1011);
  const lowB = buildPeriodicLattice(8, 2027);
  const mid = buildPeriodicLattice(24, 3041);
  const fine = buildPeriodicLattice(64, 4057);

  const img = ctx.createImageData(SIZE, SIZE);
  const data = img.data;

  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const idx = (y * SIZE + x) * 4;
      const nLow =
        samplePeriodicNoise(x, y, 4, lowA) * 0.6 +
        samplePeriodicNoise(x, y, 8, lowB) * 0.4;
      const nMid = samplePeriodicNoise(x, y, 24, mid);
      const nFine = samplePeriodicNoise(x, y, 64, fine);

      const mottle = nLow * 0.52 + nMid * 0.3 + nFine * 0.18;
      if (mottle > 0.5) {
        const strength = (mottle - 0.5) * 2;
        data[idx] = 255;
        data[idx + 1] = 246;
        data[idx + 2] = 224;
        data[idx + 3] = Math.round(strength * 24);
      } else {
        const strength = (0.5 - mottle) * 2;
        data[idx] = 92;
        data[idx + 1] = 64;
        data[idx + 2] = 30;
        data[idx + 3] = Math.round(strength * 26);
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Fibres organiques sans raccord + subtiles taches de vieillissement
  const rand = mulberry32(5107);
  ctx.lineCap = 'round';
  for (let i = 0; i < 95; i += 1) {
    const x0 = rand() * SIZE;
    const y0 = rand() * SIZE;
    const angle = rand() * Math.PI * 2;
    const len = 7 + rand() * 18;
    const bend = (rand() - 0.5) * 8;
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    const cx = (x0 + x1) * 0.5 - Math.sin(angle) * bend;
    const cy = (y0 + y1) * 0.5 + Math.cos(angle) * bend;
    const isLight = rand() > 0.62;
    ctx.strokeStyle = isLight
      ? `rgba(255, 248, 226, ${(0.04 + rand() * 0.05).toFixed(3)})`
      : `rgba(104, 72, 34, ${(0.035 + rand() * 0.05).toFixed(3)})`;
    ctx.lineWidth = 0.55 + rand() * 0.55;

    drawWrapped((ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x0 + ox, y0 + oy);
      ctx.quadraticCurveTo(cx + ox, cy + oy, x1 + ox, y1 + oy);
      ctx.stroke();
    });
  }

  for (let i = 0; i < 18; i += 1) {
    const sx = rand() * SIZE;
    const sy = rand() * SIZE;
    const sr = 0.7 + rand() * 1.4;
    ctx.fillStyle = `rgba(98, 66, 30, ${(0.05 + rand() * 0.055).toFixed(3)})`;
    drawWrapped((ox, oy) => {
      ctx.beginPath();
      ctx.arc(sx + ox, sy + oy, sr, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return canvasToCssUrl(canvas);
}

function generateLeatherTexture(): string {
  const canvas = createTileCanvas();
  if (!canvas) return '';
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Motif de cuir maroquin granuleux périodique (cellules Voronoï bouclées sur 256×256)
  const cellCount = 14;
  const rand = mulberry32(7211);
  const ptsX = new Float32Array(cellCount * cellCount);
  const ptsY = new Float32Array(cellCount * cellCount);
  const cellShade = new Float32Array(cellCount * cellCount);

  for (let cy = 0; cy < cellCount; cy += 1) {
    for (let cx = 0; cx < cellCount; cx += 1) {
      const i = cy * cellCount + cx;
      ptsX[i] = cx + 0.18 + rand() * 0.64;
      ptsY[i] = cy + 0.18 + rand() * 0.64;
      cellShade[i] = rand();
    }
  }

  const macro = buildPeriodicLattice(6, 7331);
  const micro = buildPeriodicLattice(48, 7459);

  const img = ctx.createImageData(SIZE, SIZE);
  const data = img.data;

  for (let y = 0; y < SIZE; y += 1) {
    const gy = (y / SIZE) * cellCount;
    const baseCy = Math.floor(gy);
    for (let x = 0; x < SIZE; x += 1) {
      const gx = (x / SIZE) * cellCount;
      const baseCx = Math.floor(gx);

      let d1 = 99;
      let d2 = 99;
      let bestDx = 0;
      let bestDy = 0;
      let bestShade = 0.5;

      for (let oy = -1; oy <= 1; oy += 1) {
        const ncy = (baseCy + oy + cellCount) % cellCount;
        for (let ox = -1; ox <= 1; ox += 1) {
          const ncx = (baseCx + ox + cellCount) % cellCount;
          const idxCell = ncy * cellCount + ncx;
          const px = ptsX[idxCell] + (baseCx + ox - ncx);
          const py = ptsY[idxCell] + (baseCy + oy - ncy);
          const dx = gx - px;
          const dy = gy - py;
          const dist = Math.hypot(dx, dy);
          if (dist < d1) {
            d2 = d1;
            d1 = dist;
            bestDx = dx;
            bestDy = dy;
            bestShade = cellShade[idxCell];
          } else if (dist < d2) {
            d2 = dist;
          }
        }
      }

      const edgeGap = Math.max(0, d2 - d1);
      const ridge = Math.min(1, edgeGap * 4.2);
      const slopeLight = (-bestDx - bestDy) * 0.14;
      const nMacro = samplePeriodicNoise(x, y, 6, macro);
      const nMicro = samplePeriodicNoise(x, y, 48, micro);

      const val =
        ridge * 0.56 +
        bestShade * 0.14 +
        nMacro * 0.16 +
        nMicro * 0.14 +
        slopeLight;

      const idx = (y * SIZE + x) * 4;
      if (val > 0.55) {
        const s = Math.min(1, (val - 0.55) * 2.1);
        data[idx] = 178;
        data[idx + 1] = 132;
        data[idx + 2] = 92;
        data[idx + 3] = Math.round(s * 34);
      } else {
        const s = Math.min(1, (0.55 - val) * 2.2);
        data[idx] = 10;
        data[idx + 1] = 6;
        data[idx + 2] = 4;
        data[idx + 3] = Math.round(s * 76);
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  return canvasToCssUrl(canvas);
}

function generateWashiTexture(): string {
  const canvas = createTileCanvas();
  if (!canvas) return '';
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const low = buildPeriodicLattice(5, 8111);
  const mid = buildPeriodicLattice(16, 8221);
  const fine = buildPeriodicLattice(52, 8353);

  const img = ctx.createImageData(SIZE, SIZE);
  const data = img.data;

  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const idx = (y * SIZE + x) * 4;
      const v =
        samplePeriodicNoise(x, y, 5, low) * 0.45 +
        samplePeriodicNoise(x, y, 16, mid) * 0.35 +
        samplePeriodicNoise(x, y, 52, fine) * 0.2;

      if (v > 0.5) {
        data[idx] = 255;
        data[idx + 1] = 252;
        data[idx + 2] = 242;
        data[idx + 3] = Math.round((v - 0.5) * 2 * 22);
      } else {
        data[idx] = 148;
        data[idx + 1] = 132;
        data[idx + 2] = 102;
        data[idx + 3] = Math.round((0.5 - v) * 2 * 18);
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Fibres de mûrier kozo fines et translucides (papier washi)
  const rand = mulberry32(8447);
  ctx.lineCap = 'round';
  for (let i = 0; i < 140; i += 1) {
    const x0 = rand() * SIZE;
    const y0 = rand() * SIZE;
    const angle = rand() * Math.PI * 2;
    const len = 8 + rand() * 24;
    const bend = (rand() - 0.5) * 11;
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;
    const cx = (x0 + x1) * 0.5 - Math.sin(angle) * bend;
    const cy = (y0 + y1) * 0.5 + Math.cos(angle) * bend;

    const pale = rand() > 0.35;
    ctx.strokeStyle = pale
      ? `rgba(255, 253, 245, ${(0.12 + rand() * 0.14).toFixed(3)})`
      : `rgba(176, 152, 114, ${(0.045 + rand() * 0.05).toFixed(3)})`;
    ctx.lineWidth = 0.5 + rand() * 0.7;

    drawWrapped((ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x0 + ox, y0 + oy);
      ctx.quadraticCurveTo(cx + ox, cy + oy, x1 + ox, y1 + oy);
      ctx.stroke();
    });
  }

  return canvasToCssUrl(canvas);
}

function drawInterlockingKumo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  angleRad: number,
  mirrorX: boolean,
  fillStyle: string,
  shadowStroke: string,
  highlightStroke: string
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);
  ctx.scale(mirrorX ? -scale : scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Longue traîne ondulante qui entrelace les nuages entre eux sans former de grille
  ctx.beginPath();
  ctx.moveTo(-48, 8);
  ctx.bezierCurveTo(-30, 14, -18, 2, -6, 4);
  ctx.bezierCurveTo(10, 6, 26, -6, 46, -2);
  ctx.strokeStyle = shadowStroke;
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-48.4, 7.5);
  ctx.bezierCurveTo(-30.4, 13.5, -18.4, 1.5, -6.4, 3.5);
  ctx.bezierCurveTo(9.6, 5.5, 25.6, -6.5, 45.6, -2.5);
  ctx.strokeStyle = highlightStroke;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Corps principal du nuage kumo asymétrique
  ctx.beginPath();
  ctx.moveTo(-24, 5);
  ctx.bezierCurveTo(-24, -4, -13, -7, -8, -2);
  ctx.bezierCurveTo(-5, -12, 9, -14, 13, -3);
  ctx.bezierCurveTo(21, -7, 29, 0, 25, 7);
  ctx.bezierCurveTo(18, 12, 8, 9, 4, 8);
  ctx.bezierCurveTo(-2, 12, -11, 10, -15, 8);
  ctx.bezierCurveTo(-20, 10, -24, 8, -24, 5);
  ctx.closePath();

  ctx.fillStyle = fillStyle;
  ctx.fill();

  ctx.strokeStyle = shadowStroke;
  ctx.lineWidth = 1.45;
  ctx.stroke();

  ctx.save();
  ctx.translate(-0.5, -0.65);
  ctx.strokeStyle = highlightStroke;
  ctx.lineWidth = 1.05;
  ctx.stroke();
  ctx.restore();

  // Spirale intérieure fluide
  ctx.beginPath();
  ctx.arc(3.5, 0.5, 4.8, Math.PI * 0.2, Math.PI * 1.65);
  ctx.strokeStyle = highlightStroke;
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.restore();
}

function generateGoldSilkTexture(): string {
  const canvas = createTileCanvas();
  if (!canvas) return '';
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const lowA = buildPeriodicLattice(4, 9103);
  const lowB = buildPeriodicLattice(8, 9227);
  const img = ctx.createImageData(SIZE, SIZE);
  const data = img.data;

  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const idx = (y * SIZE + x) * 4;
      const warpAngle = (y / SIZE) * Math.PI * 4;
      const warpedX = (x + Math.sin(warpAngle) * 14 + SIZE) % SIZE;
      const warpedY = (y + Math.cos((x / SIZE) * Math.PI * 4) * 10 + SIZE) % SIZE;
      const moire =
        samplePeriodicNoise(warpedX, warpedY, 4, lowA) * 0.6 +
        samplePeriodicNoise(x, y, 8, lowB) * 0.4;

      const weft = y % 2 === 0 ? 0.54 : 0.46;
      const warp = x % 3 === 0 ? 0.53 : 0.48;
      const combined = moire * 0.56 + weft * 0.28 + warp * 0.16;

      if (combined > 0.5) {
        const s = Math.min(1, (combined - 0.5) * 2);
        data[idx] = 255;
        data[idx + 1] = 245;
        data[idx + 2] = 200;
        data[idx + 3] = Math.round(s * 18);
      } else {
        const s = Math.min(1, (0.5 - combined) * 2);
        data[idx] = 92;
        data[idx + 1] = 60;
        data[idx + 2] = 10;
        data[idx + 3] = Math.round(s * 18);
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Nuages kumo organiques entrelacés (coordonnées asymétriques bouclées, zéro grille alignée)
  const kumoNodes: readonly [number, number, number, number, boolean][] = [
    [28, 34, 1.08, -0.14, false],
    [122, 24, 0.84, 0.18, true],
    [206, 56, 1.18, -0.09, false],
    [68, 102, 0.94, 0.22, true],
    [156, 118, 1.28, -0.16, false],
    [238, 134, 0.78, 0.12, true],
    [34, 184, 1.16, 0.11, true],
    [118, 206, 0.92, -0.19, false],
    [198, 224, 1.06, 0.15, true],
  ];

  for (const [kx, ky, sc, rot, mir] of kumoNodes) {
    drawWrapped((ox, oy) => {
      drawInterlockingKumo(
        ctx,
        kx + ox,
        ky + oy,
        sc,
        rot,
        mir,
        'rgba(255, 244, 192, 0.085)',
        'rgba(96, 62, 10, 0.155)',
        'rgba(255, 248, 210, 0.165)'
      );
    });
  }

  return canvasToCssUrl(canvas);
}

function generateComicPaperTexture(): string {
  const canvas = createTileCanvas();
  if (!canvas) return '';
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Grain de papier BD mat imprimé très subtil (aucune tache vieillie type parchemin)
  const low = buildPeriodicLattice(6, 6113);
  const fine = buildPeriodicLattice(48, 6247);

  const img = ctx.createImageData(SIZE, SIZE);
  const data = img.data;

  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const idx = (y * SIZE + x) * 4;
      const v =
        samplePeriodicNoise(x, y, 6, low) * 0.35 +
        samplePeriodicNoise(x, y, 48, fine) * 0.65;

      if (v > 0.5) {
        data[idx] = 255;
        data[idx + 1] = 253;
        data[idx + 2] = 246;
        data[idx + 3] = Math.round((v - 0.5) * 2 * 14);
      } else {
        data[idx] = 176;
        data[idx + 1] = 160;
        data[idx + 2] = 128;
        data[idx + 3] = Math.round((0.5 - v) * 2 * 12);
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Micro-fibres de papier imprimé à très faible contraste
  const rand = mulberry32(6379);
  ctx.lineCap = 'round';
  for (let i = 0; i < 110; i += 1) {
    const x0 = rand() * SIZE;
    const y0 = rand() * SIZE;
    const angle = rand() * Math.PI * 2;
    const len = 3 + rand() * 8;
    const x1 = x0 + Math.cos(angle) * len;
    const y1 = y0 + Math.sin(angle) * len;

    ctx.strokeStyle =
      rand() > 0.45
        ? `rgba(255, 254, 249, ${(0.07 + rand() * 0.06).toFixed(3)})`
        : `rgba(155, 138, 108, ${(0.025 + rand() * 0.03).toFixed(3)})`;
    ctx.lineWidth = 0.45 + rand() * 0.45;

    drawWrapped((ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x0 + ox, y0 + oy);
      ctx.lineTo(x1 + ox, y1 + oy);
      ctx.stroke();
    });
  }

  return canvasToCssUrl(canvas);
}

/**
 * Retourne les textures organiques PNG DataURL sans raccord, générées
 * une unique fois par session en mémoire (100 % compatibles html-to-image).
 */
export function getProceduralTextures(): ProceduralTextures {
  if (cachedTextures) {
    return cachedTextures;
  }
  if (typeof document === 'undefined') {
    return EMPTY_TEXTURES;
  }

  cachedTextures = {
    parchmentTexture: generateParchmentTexture(),
    leatherTexture: generateLeatherTexture(),
    washiTexture: generateWashiTexture(),
    goldSilkTexture: generateGoldSilkTexture(),
    comicPaperTexture: generateComicPaperTexture(),
  };
  return cachedTextures;
}
