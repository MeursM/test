export interface Point2D {
  x: number;
  y: number;
}

/** Ordered [Top-Left, Top-Right, Bottom-Right, Bottom-Left]. */
export type Quad = [Point2D, Point2D, Point2D, Point2D];

/** Normalized (0..1) inner black 44"×60" mat rectangle inside a layout image. */
export interface MatCropRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Exact measured mat-border rectangles across all 45 bundled 11th Edition
 * layout WebP files (three official Wahapedia card aspect ratios):
 * - 900×1078 (17 layouts): x 54..846, y 0..1078  (inner ratio 1.361)
 * - 900×1150 (19 layouts): x 102..798, y 102..1048 (inner ratio 1.359)
 * - 900×1344 (9 layouts):  x 0..900, y 61..1283  (inner ratio 1.358)
 */
const MAT_CROP_PRESETS: Array<{ aspect: number; crop: MatCropRect }> = [
  { aspect: 900 / 1078, crop: { x0: 0.06, y0: 0, x1: 0.94, y1: 1 } },
  { aspect: 900 / 1150, crop: { x0: 0.1133, y0: 0.0887, x1: 0.8867, y1: 0.9113 } },
  { aspect: 900 / 1344, crop: { x0: 0, y0: 0.0454, x1: 1, y1: 0.9546 } }
];

const FULL_RECT: MatCropRect = { x0: 0, y0: 0, x1: 1, y1: 1 };

export function getMatCropForImage(width: number, height: number): MatCropRect {
  if (!width || !height) return FULL_RECT;
  const aspect = width / height;
  let best: MatCropRect = FULL_RECT;
  let bestDiff = 0.03;
  for (const preset of MAT_CROP_PRESETS) {
    const diff = Math.abs(aspect - preset.aspect);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = preset.crop;
    }
  }
  return best;
}

/** Comfortable standing-angle trapezoid in normalized 0..1 viewport coords. */
export function createDefaultQuad(): Quad {
  return [
    { x: 0.22, y: 0.19 },
    { x: 0.78, y: 0.19 },
    { x: 0.90, y: 0.71 },
    { x: 0.10, y: 0.71 }
  ];
}

/** Returns true if the 4-point polygon is strictly convex and non-degenerate. */
export function isConvexQuad(quad: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const c = quad[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-4) return false;
    const currentSign = cross > 0 ? 1 : -1;
    if (sign === 0) {
      sign = currentSign;
    } else if (sign !== currentSign) {
      return false;
    }
  }
  return true;
}

/**
 * Cycles which target pin receives each source corner so the user can rotate
 * the layout inside their already-pinned mat corners.
 */
export function rotateQuadCorners(quad: Quad, steps: 0 | 1 | 2 | 3): Quad {
  return [
    quad[(0 + steps) % 4],
    quad[(1 + steps) % 4],
    quad[(2 + steps) % 4],
    quad[(3 + steps) % 4]
  ];
}

/**
 * Solves an 8×8 linear system A * x = b using Gaussian elimination with partial
 * pivoting. Returns null if the system is singular.
 */
function solveLinear8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = row;
      }
    }
    if (maxAbs < 1e-10) return null;
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= pivot;
    }
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  return M.map(row => row[n]);
}

/**
 * Computes a CSS `matrix3d(...)` transform (for `transform-origin: 0 0`) that
 * maps the source rectangle `(0,0) -> (srcWidth, srcHeight)` onto `dstQuad`.
 */
export function computeHomographyMatrix3d(
  srcWidth: number,
  srcHeight: number,
  dstQuad: Quad
): string | null {
  if (srcWidth <= 0 || srcHeight <= 0) return null;
  if (!isConvexQuad(dstQuad)) return null;

  const src: Quad = [
    { x: 0, y: 0 },
    { x: srcWidth, y: 0 },
    { x: srcWidth, y: srcHeight },
    { x: 0, y: srcHeight }
  ];

  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dstQuad[i].x;
    const dy = dstQuad[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  const h = solveLinear8(A, b);
  if (!h || h.some(v => !Number.isFinite(v))) return null;

  const [h0, h1, h2, h3, h4, h5, h6, h7] = h;
  // Column-major order for CSS matrix3d
  const vals = [
    h0, h3, 0, h6,
    h1, h4, 0, h7,
    0, 0, 1, 0,
    h2, h5, 0, 1
  ].map(v => (Math.abs(v) < 1e-12 ? 0 : Number(v.toFixed(9))));

  return `matrix3d(${vals.join(', ')})`;
}

/** Official 44" × 60" Warhammer 40k battlefield dimensions in meters. */
export const BATTLEFIELD_WIDTH_M = 44 * 0.0254; // 1.1176 m
export const BATTLEFIELD_LENGTH_M = 60 * 0.0254; // 1.5240 m

/**
 * Loads a layout image and crops it into a canvas matching the exact black
 * 44" × 60" mat border so Three.js WebXR overlays align edge-to-edge.
 */
export async function loadCroppedMatCanvas(
  imageUrl: string
): Promise<{ canvas: HTMLCanvasElement; aspect: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load terrain layout image.'));
    el.src = imageUrl;
  });

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const crop = getMatCropForImage(w, h);
  const sx = Math.round(crop.x0 * w);
  const sy = Math.round(crop.y0 * h);
  const sw = Math.max(1, Math.round((crop.x1 - crop.x0) * w));
  const sh = Math.max(1, Math.round((crop.y1 - crop.y0) * h));

  const canvas = document.createElement('canvas');
  // Keep crisp detail while staying well within mobile GPU texture limits
  const maxDim = 1536;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  }
  return { canvas, aspect: sw / sh };
}

