import assert from 'node:assert/strict';
import { scanContainerMetadata } from '../src/lib/metadata/scanner.ts';
import { computeSourceAttribution } from '../src/lib/attribution/sourceAttribution.ts';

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

const enc = new TextEncoder();

// 1. OpenAI DALL-E 3 + ChatGPT C2PA
const openaiJpeg = concat([
  new Uint8Array([0xff, 0xd8]),
  makeJpegSegment(0xeb, enc.encode('jumb-c2pa ChatGPT DALL-E 3')),
  new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xff, 0xd9]),
]);
const openaiAttr = computeSourceAttribution(scanContainerMetadata(openaiJpeg), null);
assert.equal(openaiAttr.likelySource, 'OpenAI (DALL-E 3 / ChatGPT)');
assert.equal(openaiAttr.synthIdInferredByIssuer, true);
console.log('✓ OpenAI C2PA attribution passed:', openaiAttr.summary);

// 2. Google Gemini C2PA
const googleJpeg = concat([
  new Uint8Array([0xff, 0xd8]),
  makeJpegSegment(0xeb, enc.encode('jumb-c2pa Google Gemini')),
  new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xff, 0xd9]),
]);
const googleAttr = computeSourceAttribution(scanContainerMetadata(googleJpeg), null);
assert.equal(googleAttr.likelySource, 'Google (Gemini)');
assert.equal(googleAttr.synthIdInferredByIssuer, true);
console.log('✓ Google C2PA attribution passed:', googleAttr.summary);

// 3. No metadata fallback
const cleanJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x08, 0xff, 0xd9]);
const cleanAttr = computeSourceAttribution(scanContainerMetadata(cleanJpeg), null);
assert.equal(cleanAttr.likelySource, 'Unknown');
assert.ok(cleanAttr.summary.includes('Metadata was absent'));
console.log('✓ Fallback attribution passed:', cleanAttr.summary);
