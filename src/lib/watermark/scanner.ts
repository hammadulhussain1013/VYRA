/**
 * Read-only Pixel Watermark Scanner (Heuristic)
 * 1. SynthID Carrier Scan: 2D FFT in 12-48px band measuring phase coherence & carrier energy.
 * 2. Visible Overlay Scan: Corner/edge high-contrast semi-transparent badge candidate detection.
 */

import { fft2d } from './fft2d';
export interface WatermarkRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SynthIdConfidence = 'detected' | 'likely' | 'not_detected';

export interface PixelScanResult {
  synthId: {
    phaseCoherence: number;
    carrierEnergyRatio: number;
    confidence: SynthIdConfidence;
  };
  suggestedOverlayRegion: WatermarkRegion | null;
}

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

export function scanPixelWatermarks(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): PixelScanResult {
  const nPixels = width * height;
  const yPlane = new Float32Array(nPixels);
  for (let i = 0; i < nPixels; i++) {
    yPlane[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  }

  const fw = nextPow2(width);
  const fh = nextPow2(height);
  const re = new Float32Array(fw * fh);
  const im = new Float32Array(fw * fh);

  for (let y = 0; y < height; y++) {
    re.set(yPlane.subarray(y * width, (y + 1) * width), y * fw);
  }

  fft2d(re, im, fw, fh, false);

  const minFreq = Math.max(2, Math.floor(Math.min(fw, fh) / 48));
  const maxFreq = Math.max(minFreq + 2, Math.ceil(Math.min(fw, fh) / 12));

  let sumCos = 0;
  let sumSin = 0;
  let count = 0;
  let carrierEnergy = 0;
  let totalEnergy = 0;

  for (let y = 0; y < fh; y++) {
    const fy = y <= fh / 2 ? y : y - fh;
    for (let x = 0; x < fw; x++) {
      const fx = x <= fw / 2 ? x : x - fw;
      const idx = y * fw + x;
      const e = re[idx] * re[idx] + im[idx] * im[idx];
      if (x !== 0 || y !== 0) totalEnergy += e;

      const r = Math.hypot(fx, fy);
      if (r >= minFreq && r <= maxFreq) {
        carrierEnergy += e;
        const nextIdx = y * fw + ((x + 1) % fw);
        const diff = Math.atan2(im[nextIdx], re[nextIdx]) - Math.atan2(im[idx], re[idx]);
        sumCos += Math.cos(diff);
        sumSin += Math.sin(diff);
        count++;
      }
    }
  }

  const phaseCoherence = count > 0 ? Math.hypot(sumCos, sumSin) / count : 0;
  const carrierEnergyRatio = totalEnergy > 0 ? carrierEnergy / totalEnergy : 0;

  let confidence: SynthIdConfidence = 'not_detected';
  if (phaseCoherence >= 0.35) confidence = 'detected';
  else if (phaseCoherence >= 0.15) confidence = 'likely';

  // Scan bottom-right corner (most common for Gemini sparkle / brand badges)
  // for high-luminance / high-contrast overlay candidates
  const boxW = Math.min(96, Math.floor(width * 0.2));
  const boxH = Math.min(96, Math.floor(height * 0.2));
  let brightCount = 0;
  const startX = Math.max(0, width - boxW);
  const startY = Math.max(0, height - boxH);

  for (let y = startY; y < height; y++) {
    for (let x = startX; x < width; x++) {
      if (yPlane[y * width + x] > 215) brightCount++;
    }
  }
  const brightRatio = (boxW * boxH) > 0 ? brightCount / (boxW * boxH) : 0;
  const suggestedOverlayRegion: WatermarkRegion | null =
    brightRatio > 0.04 && brightRatio < 0.65
      ? { x: startX, y: startY, width: boxW, height: boxH }
      : null;

  return {
    synthId: {
      phaseCoherence,
      carrierEnergyRatio,
      confidence,
    },
    suggestedOverlayRegion,
  };
}
