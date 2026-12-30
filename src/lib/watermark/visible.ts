/**
 * Visible Transparent Watermark Handling (Orthogonal Tool)
 * Supports Reverse Alpha Blending and Border-Diffusion Inpainting
 * on a user-selected bounding box.
 */

export interface WatermarkRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VisibleWatermarkOptions {
  mode: 'reverse-alpha' | 'inpaint';
  /** Estimated overlay alpha (0.05 to 0.85), default 0.3 */
  alpha?: number;
  /** Estimated watermark RGB color (default white [255, 255, 255]) */
  watermarkColor?: [number, number, number];
}

export function removeVisibleWatermarkRegion(
  rgba: Uint8ClampedArray,
  imgWidth: number,
  imgHeight: number,
  region: WatermarkRegion,
  options: VisibleWatermarkOptions
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const x0 = Math.max(0, Math.floor(region.x));
  const y0 = Math.max(0, Math.floor(region.y));
  const x1 = Math.min(imgWidth, Math.ceil(region.x + region.width));
  const y1 = Math.min(imgHeight, Math.ceil(region.y + region.height));

  if (x1 <= x0 || y1 <= y0) return out;

  if (options.mode === 'reverse-alpha') {
    const alpha = Math.max(0.01, Math.min(0.95, options.alpha ?? 0.3));
    const [wr, wg, wb] = options.watermarkColor ?? [255, 255, 255];
    const inv = 1 / (1 - alpha);

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * imgWidth + x) * 4;
        const r = (out[idx] - wr * alpha) * inv;
        const g = (out[idx + 1] - wg * alpha) * inv;
        const b = (out[idx + 2] - wb * alpha) * inv;
        out[idx] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
        out[idx + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
        out[idx + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
      }
    }
    return out;
  }

  // 'inpaint' mode: iterative harmonic/border diffusion inside the region
  const iterations = 24;
  for (let iter = 0; iter < iterations; iter++) {
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const idx = (y * imgWidth + x) * 4;
        let sr = 0,
          sg = 0,
          sb = 0,
          cnt = 0;
        const neighbors = [
          [x - 1, y],
          [x + 1, y],
          [x, y - 1],
          [x, y + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx >= 0 && nx < imgWidth && ny >= 0 && ny < imgHeight) {
            const nIdx = (ny * imgWidth + nx) * 4;
            sr += out[nIdx];
            sg += out[nIdx + 1];
            sb += out[nIdx + 2];
            cnt++;
          }
        }
        if (cnt > 0) {
          out[idx] = Math.round(sr / cnt);
          out[idx + 1] = Math.round(sg / cnt);
          out[idx + 2] = Math.round(sb / cnt);
        }
      }
    }
  }

  return out;
}
