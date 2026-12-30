/**
 * Path B: Client-Side SynthID Pixel Watermark Disruption
 * Stage 1: Spectral Phase Disruption (2D FFT in 12-48px carrier band)
 * Stage 2: Folding-Template Subtraction (16x32 modulo residual folding)
 */

export interface SynthIdPipelineOptions {
  enableStage1: boolean;
  enableStage2: boolean;
  enableStage3?: boolean;
  /** 0.0 to 1.0, default 0.85 */
  strength?: number;
}

export interface SynthIdPipelineResult {
  processedData: Uint8ClampedArray;
  phaseCoherenceBefore: number;
  phaseCoherenceAfter: number;
  coherenceDropPercent: number;
  carrierEnergyBefore: number;
  carrierEnergyAfter: number;
  energyDropPercent: number;
  psnrDb: number;
  ssim: number;
}

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

/** In-place 1D Radix-2 Cooley-Tukey FFT */
export function fft1d(re: Float32Array, im: Float32Array, invert: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((2 * Math.PI) / len) * (invert ? 1 : -1);
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;

        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;

        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }

  if (invert) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

export function fft2d(
  re: Float32Array,
  im: Float32Array,
  w: number,
  h: number,
  invert: boolean
): void {
  const rowRe = new Float32Array(w);
  const rowIm = new Float32Array(w);
  for (let y = 0; y < h; y++) {
    const off = y * w;
    rowRe.set(re.subarray(off, off + w));
    rowIm.set(im.subarray(off, off + w));
    fft1d(rowRe, rowIm, invert);
    re.set(rowRe, off);
    im.set(rowIm, off);
  }

  const colRe = new Float32Array(h);
  const colIm = new Float32Array(h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      colRe[y] = re[y * w + x];
      colIm[y] = im[y * w + x];
    }
    fft1d(colRe, colIm, invert);
    for (let y = 0; y < h; y++) {
      re[y * w + x] = colRe[y];
      im[y * w + x] = colIm[y];
    }
  }
}

/**
 * Measure phase coherence in the 12-48px carrier frequency band.
 * Computes the mean resultant length |sum(exp(i * (phase - localMeanPhase)))| / N
 * across adjacent frequency bins in the carrier annulus.
 */
function measureCarrierMetrics(
  re: Float32Array,
  im: Float32Array,
  w: number,
  h: number
): { coherence: number; energy: number } {
  const minFreq = Math.max(2, Math.floor(Math.min(w, h) / 48));
  const maxFreq = Math.max(minFreq + 2, Math.ceil(Math.min(w, h) / 12));

  let sumCos = 0;
  let sumSin = 0;
  let count = 0;
  let energy = 0;

  for (let y = 0; y < h; y++) {
    const fy = y <= h / 2 ? y : y - h;
    for (let x = 0; x < w; x++) {
      const fx = x <= w / 2 ? x : x - w;
      const r = Math.hypot(fx, fy);
      if (r >= minFreq && r <= maxFreq) {
        const idx = y * w + x;
        energy += re[idx] * re[idx] + im[idx] * im[idx];
        const nextIdx = y * w + ((x + 1) % w);
        const p1 = Math.atan2(im[idx], re[idx]);
        const p2 = Math.atan2(im[nextIdx], re[nextIdx]);
        const diff = p2 - p1;
        sumCos += Math.cos(diff);
        sumSin += Math.sin(diff);
        count++;
      }
    }
  }

  return {
    coherence: count === 0 ? 0 : Math.hypot(sumCos, sumSin) / count,
    energy,
  };
}

/** Deterministic PRNG (Mulberry32) for reproducible phase disruption */
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function computePsnr(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let mse = 0;
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const d = a[i + c] - b[i + c];
      mse += d * d;
      count++;
    }
  }
  mse /= count;
  if (mse === 0) return 99.99;
  return 10 * Math.log10((255 * 255) / mse);
}

/**
 * Stage 2: Folding-Template Subtraction (16x32 modulo grid)
 */
function applyFoldingTemplateSubtraction(
  yPlane: Float32Array,
  width: number,
  height: number,
  strength: number
): void {
  const gridW = 32;
  const gridH = 16;

  // Compute 3x3 box-smoothed low-pass to isolate high-frequency residual
  const residual = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          sum += yPlane[ny * width + nx];
          cnt++;
        }
      }
      residual[y * width + x] = yPlane[y * width + x] - sum / cnt;
    }
  }

  // Fold residual modulo 16x32
  const template = new Float32Array(gridW * gridH);
  const counts = new Float32Array(gridW * gridH);
  for (let y = 0; y < height; y++) {
    const gy = y % gridH;
    for (let x = 0; x < width; x++) {
      const gx = x % gridW;
      const gIdx = gy * gridW + gx;
      template[gIdx] += residual[y * width + x];
      counts[gIdx] += 1;
    }
  }

  let mean = 0;
  for (let i = 0; i < template.length; i++) {
    if (counts[i] > 0) template[i] /= counts[i];
    mean += template[i];
  }
  mean /= template.length;

  // Zero-mean template & subtract
  for (let i = 0; i < template.length; i++) {
    template[i] -= mean;
  }

  for (let y = 0; y < height; y++) {
    const gy = y % gridH;
    for (let x = 0; x < width; x++) {
      const gx = x % gridW;
      yPlane[y * width + x] -= template[gy * gridW + gx] * strength;
    }
  }
}

function computeSsim(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  width: number,
  height: number
): number {
  const c1 = (0.01 * 255) ** 2;
  const c2 = (0.03 * 255) ** 2;
  const blockSize = 8;
  let ssimSum = 0;
  let blockCount = 0;

  for (let by = 0; by + blockSize <= height; by += blockSize) {
    for (let bx = 0; bx + blockSize <= width; bx += blockSize) {
      let sumA = 0;
      let sumB = 0;
      const n = blockSize * blockSize;

      for (let dy = 0; dy < blockSize; dy++) {
        for (let dx = 0; dx < blockSize; dx++) {
          const idx = ((by + dy) * width + (bx + dx)) * 4;
          const ya = 0.299 * a[idx] + 0.587 * a[idx + 1] + 0.114 * a[idx + 2];
          const yb = 0.299 * b[idx] + 0.587 * b[idx + 1] + 0.114 * b[idx + 2];
          sumA += ya;
          sumB += yb;
        }
      }

      const muA = sumA / n;
      const muB = sumB / n;
      let varA = 0;
      let varB = 0;
      let cov = 0;

      for (let dy = 0; dy < blockSize; dy++) {
        for (let dx = 0; dx < blockSize; dx++) {
          const idx = ((by + dy) * width + (bx + dx)) * 4;
          const ya = 0.299 * a[idx] + 0.587 * a[idx + 1] + 0.114 * a[idx + 2] - muA;
          const yb = 0.299 * b[idx] + 0.587 * b[idx + 1] + 0.114 * b[idx + 2] - muB;
          varA += ya * ya;
          varB += yb * yb;
          cov += ya * yb;
        }
      }

      varA /= n - 1;
      varB /= n - 1;
      cov /= n - 1;

      const num = (2 * muA * muB + c1) * (2 * cov + c2);
      const den = (muA * muA + muB * muB + c1) * (varA + varB + c2);
      ssimSum += den > 0 ? num / den : 1;
      blockCount++;
    }
  }

  return blockCount > 0 ? ssimSum / blockCount : 1;
}

export function runSynthIdDisruption(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: SynthIdPipelineOptions
): SynthIdPipelineResult {
  const baseStrength = options.strength ?? 0.85;
  let currentStrength = baseStrength;
  let bestResult: SynthIdPipelineResult | null = null;

  // Automatic PSNR >= 42 dB & SSIM >= 0.985 guardrail (up to 2 retries)
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = runSynthIdDisruptionPass(rgba, width, height, {
      ...options,
      strength: currentStrength,
    });
    bestResult = res;
    if (res.psnrDb >= 42 && res.ssim >= 0.985) {
      return res;
    }
    currentStrength *= 0.65;
  }

  return bestResult!;
}

function runSynthIdDisruptionPass(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: SynthIdPipelineOptions
): SynthIdPipelineResult {
  const strength = options.strength ?? 0.85;
  const out = new Uint8ClampedArray(rgba);

  // Extract luminance Y and chrominance Cb, Cr
  const nPixels = width * height;
  const yPlane = new Float32Array(nPixels);
  const cbPlane = new Float32Array(nPixels);
  const crPlane = new Float32Array(nPixels);

  for (let i = 0; i < nPixels; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    yPlane[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    cbPlane[i] = -0.168736 * r - 0.331264 * g + 0.5 * b;
    crPlane[i] = 0.5 * r - 0.418688 * g - 0.081312 * b;
  }

  const fw = nextPow2(width);
  const fh = nextPow2(height);
  const re = new Float32Array(fw * fh);
  const im = new Float32Array(fw * fh);

  for (let y = 0; y < height; y++) {
    re.set(yPlane.subarray(y * width, (y + 1) * width), y * fw);
  }

  fft2d(re, im, fw, fh, false);
  const beforeMetrics = measureCarrierMetrics(re, im, fw, fh);
  const phaseCoherenceBefore = beforeMetrics.coherence;
  const carrierEnergyBefore = beforeMetrics.energy;

  if (options.enableStage1) {
    const minFreq = Math.max(2, Math.floor(Math.min(fw, fh) / 48));
    const maxFreq = Math.max(minFreq + 2, Math.ceil(Math.min(fw, fh) / 12));
    const rng = createRng(0x53796e74);

    for (let y = 0; y < fh; y++) {
      const fy = y <= fh / 2 ? y : y - fh;
      for (let x = 0; x < fw; x++) {
        const fx = x <= fw / 2 ? x : x - fw;
        const r = Math.hypot(fx, fy);
        if (r >= minFreq && r <= maxFreq) {
          const idx = y * fw + x;
          const mag = Math.hypot(re[idx], im[idx]);
          const origPhase = Math.atan2(im[idx], re[idx]);
          const deltaPhase = (rng() - 0.5) * 2 * Math.PI * strength;
          const newPhase = origPhase + deltaPhase;
          // Lightly attenuate carrier energy while disrupting phase
          const atten = 1 - 0.12 * strength;
          re[idx] = mag * atten * Math.cos(newPhase);
          im[idx] = mag * atten * Math.sin(newPhase);
        }
      }
    }
  }

  const afterMetrics = measureCarrierMetrics(re, im, fw, fh);
  const phaseCoherenceAfter = afterMetrics.coherence;
  const carrierEnergyAfter = afterMetrics.energy;

  if (options.enableStage1) {
    fft2d(re, im, fw, fh, true);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        yPlane[y * width + x] = re[y * fw + x];
      }
    }
  }

  if (options.enableStage2) {
    applyFoldingTemplateSubtraction(yPlane, width, height, strength * 0.75);
  }

  // Reconstruct RGB
  for (let i = 0; i < nPixels; i++) {
    const yVal = yPlane[i];
    const cb = cbPlane[i];
    const cr = crPlane[i];
    const r = Math.round(yVal + 1.402 * cr);
    const g = Math.round(yVal - 0.344136 * cb - 0.714136 * cr);
    const b = Math.round(yVal + 1.772 * cb);
    out[i * 4] = r < 0 ? 0 : r > 255 ? 255 : r;
    out[i * 4 + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    out[i * 4 + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }

  // Stage 3 (Client-Side): Elastic geometric warping
  if (options.enableStage3) {
    const srcCopy = new Uint8ClampedArray(out);
    const amp = 1.35 * strength;
    const freqX = (2 * Math.PI) / Math.max(32, width / 6);
    const freqY = (2 * Math.PI) / Math.max(32, height / 6);

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = amp * Math.sin(y * freqY) * Math.cos(x * freqX * 0.5);
        const dy = amp * Math.cos(x * freqX) * Math.sin(y * freqY * 0.5);
        const sx = Math.max(0, Math.min(width - 1.001, x + dx));
        const sy = Math.max(0, Math.min(height - 1.001, y + dy));
        const x0 = Math.floor(sx);
        const y0 = Math.floor(sy);
        const x1 = Math.min(width - 1, x0 + 1);
        const y1 = Math.min(height - 1, y0 + 1);
        const fx = sx - x0;
        const fy = sy - y0;

        const dstIdx = (y * width + x) * 4;
        const i00 = (y0 * width + x0) * 4;
        const i10 = (y0 * width + x1) * 4;
        const i01 = (y1 * width + x0) * 4;
        const i11 = (y1 * width + x1) * 4;

        for (let c = 0; c < 3; c++) {
          const v0 = srcCopy[i00 + c] * (1 - fx) + srcCopy[i10 + c] * fx;
          const v1 = srcCopy[i01 + c] * (1 - fx) + srcCopy[i11 + c] * fx;
          out[dstIdx + c] = Math.round(v0 * (1 - fy) + v1 * fy);
        }
      }
    }
  }

  const coherenceDropPercent =
    phaseCoherenceBefore > 0
      ? ((phaseCoherenceBefore - phaseCoherenceAfter) / phaseCoherenceBefore) * 100
      : 0;
  const energyDropPercent =
    carrierEnergyBefore > 0
      ? ((carrierEnergyBefore - carrierEnergyAfter) / carrierEnergyBefore) * 100
      : 0;

  return {
    processedData: out,
    phaseCoherenceBefore,
    phaseCoherenceAfter,
    coherenceDropPercent,
    carrierEnergyBefore,
    carrierEnergyAfter,
    energyDropPercent,
    psnrDb: computePsnr(rgba, out),
    ssim: computeSsim(rgba, out, width, height),
  };
}
