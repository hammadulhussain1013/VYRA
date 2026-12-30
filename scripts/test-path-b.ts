import assert from 'node:assert/strict';
import { runSynthIdDisruption } from '../src/lib/watermark/fft2d.ts';

const width = 128;
const height = 128;
const rgba = new Uint8ClampedArray(width * height * 4);

// Create a smooth base image + coherent carrier signal in the 12-48px band (e.g., 24px wavelength)
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const base = 128 + 30 * Math.sin((2 * Math.PI * x) / 128);
    const carrier = 4 * Math.sin((2 * Math.PI * x) / 24) * Math.cos((2 * Math.PI * y) / 24);
    const val = Math.max(0, Math.min(255, Math.round(base + carrier)));
    const idx = (y * width + x) * 4;
    rgba[idx] = val;
    rgba[idx + 1] = val;
    rgba[idx + 2] = val;
    rgba[idx + 3] = 255;
  }
}

const res = runSynthIdDisruption(rgba, width, height, {
  enableStage1: true,
  enableStage2: true,
  strength: 0.9,
});

console.log(
  `✓ Path B Stage 1+2 test: coherence ${res.phaseCoherenceBefore.toFixed(4)} -> ${res.phaseCoherenceAfter.toFixed(4)} (${res.coherenceDropPercent.toFixed(1)}% drop), PSNR=${res.psnrDb.toFixed(2)} dB`
);

assert.ok(
  res.coherenceDropPercent >= 50,
  `Expected >= 50% coherence drop, got ${res.coherenceDropPercent.toFixed(1)}%`
);
assert.ok(res.psnrDb >= 35, `Expected PSNR >= 35 dB, got ${res.psnrDb.toFixed(2)} dB`);
