import assert from 'node:assert/strict';
import { scanContainerMetadata } from '../src/lib/metadata/scanner.ts';
import { scanPixelWatermarks } from '../src/lib/watermark/scanner.ts';

function makeJpegSegment(marker: number, payload: Uint8Array): Uint8Array {
  const len = payload.length + 2;
  const seg = new Uint8Array(2 + len);
  seg[0] = 0xff;
  seg[1] = marker;
  seg[2] = (len >> 8) & 0xff;
  seg[3] = len & 0xff;
  seg.set(payload, 4);
  return seg;
}

function concat(arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

// 1. Metadata Scan Test
const enc = new TextEncoder();
const jpegBytes = concat([
  new Uint8Array([0xff, 0xd8]),
  makeJpegSegment(0xeb, enc.encode('jumb-c2pa-manifest')),
  makeJpegSegment(0xe1, enc.encode('Exif\0\0MM\0*Software: Midjourney')),
  makeJpegSegment(
    0xe1,
    enc.encode('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta iptcExt:DigitalSourceType="trainedAlgorithmicMedia"/>')
  ),
  new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xff, 0xd9]),
]);

const metaScan = scanContainerMetadata(jpegBytes);
assert.equal(metaScan.format, 'jpeg');
assert.equal(metaScan.findings.length, 3, 'Should detect C2PA, EXIF AI, and XMP');
assert.ok(metaScan.findings.every((f) => f.confidence === 'deterministic'));
console.log('✓ Container metadata scan test passed:', metaScan.findings.map((f) => f.type).join(', '));

// 2. Pixel Watermark Scan Test
const w = 128;
const h = 128;
const rgba = new Uint8ClampedArray(w * h * 4);
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const base = 120 + 25 * Math.sin((2 * Math.PI * x) / 128);
    const carrier = 5 * Math.sin((2 * Math.PI * x) / 24) * Math.cos((2 * Math.PI * y) / 24);
    const isCornerBadge = x >= w - 16 && y >= h - 16;
    const val = isCornerBadge ? 245 : Math.max(0, Math.min(255, Math.round(base + carrier)));
    const idx = (y * w + x) * 4;
    rgba[idx] = val;
    rgba[idx + 1] = val;
    rgba[idx + 2] = val;
    rgba[idx + 3] = 255;
  }
}

const pixelScan = scanPixelWatermarks(rgba, w, h);
console.log(
  `✓ Pixel watermark scan test: coherence=${pixelScan.synthId.phaseCoherence.toFixed(4)} (${pixelScan.synthId.confidence}), overlay=${pixelScan.suggestedOverlayRegion ? 'suggested' : 'none'}`
);
assert.ok(pixelScan.synthId.confidence === 'detected' || pixelScan.synthId.confidence === 'likely');
assert.ok(pixelScan.suggestedOverlayRegion !== null, 'Should suggest corner overlay region');
