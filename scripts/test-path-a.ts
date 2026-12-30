import assert from 'node:assert/strict';
import { stripContainerMetadata } from '../src/lib/metadata/stripper.ts';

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

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(data, 8);
  // Dummy CRC for synthetic test
  view.setUint32(8 + data.length, 0xdeadbeef, false);
  return chunk;
}

function makeWebpChunk(fourCC: string, payload: Uint8Array): Uint8Array {
  const pad = payload.length % 2;
  const chunk = new Uint8Array(8 + payload.length + pad);
  chunk.set(new TextEncoder().encode(fourCC), 0);
  new DataView(chunk.buffer).setUint32(4, payload.length, true);
  chunk.set(payload, 8);
  return chunk;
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

function makeExifTiff(orientation: number, trailingText = ''): Uint8Array {
  const tiff = new Uint8Array(26);
  const view = new DataView(tiff.buffer);
  tiff.set([0x49, 0x49], 0); // "II"
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 1, true);
  view.setUint16(10, 0x0112, true); // Orientation
  view.setUint16(12, 3, true); // SHORT
  view.setUint32(14, 1, true);
  view.setUint16(18, orientation, true);
  view.setUint32(22, 0, true);
  return concat([tiff, new TextEncoder().encode(trailingText)]);
}

async function runTests() {
  // 1. JPEG test
  const enc = new TextEncoder();
  const jpegBytes = concat([
    new Uint8Array([0xff, 0xd8]),
    makeJpegSegment(0xeb, enc.encode('jumb-c2pa-manifest-data')),
    makeJpegSegment(0xe1, enc.encode('Exif\0\0MM\0*Software: Stable Diffusion')),
    makeJpegSegment(
      0xe1,
      enc.encode('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta iptcExt:DigitalSourceType="trainedAlgorithmicMedia"/>')
    ),
    makeJpegSegment(0xe2, enc.encode('ICC_PROFILE\0sRGB')),
    new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xaa, 0xbb, 0xcc, 0xff, 0xd9]),
  ]);

  const jpegRes = await stripContainerMetadata(jpegBytes);
  assert.equal(jpegRes.format, 'jpeg');
  assert.equal(jpegRes.pixelDataIdentical, true, 'JPEG pixel data must be identical');
  assert.ok(jpegRes.removedSegments.some((s) => s.includes('APP11')));
  assert.ok(jpegRes.removedSegments.some((s) => s.includes('EXIF')));
  assert.ok(jpegRes.removedSegments.some((s) => s.includes('XMP')));
  const jpegCleanedText = new TextDecoder('latin1').decode(jpegRes.cleanedBytes);
  assert.ok(!jpegCleanedText.includes('jumb-c2pa-manifest-data'), 'C2PA must be removed');
  assert.ok(!jpegCleanedText.includes('trainedAlgorithmicMedia'), 'DigitalSourceType must be removed');
  assert.ok(jpegCleanedText.includes('ICC_PROFILE'), 'ICC_PROFILE must be preserved');
  console.log('✓ JPEG Path A test passed (pixel hash:', jpegRes.pixelHashAfter.slice(0, 16) + '...)');

  // 2. PNG test
  const pngBytes = concat([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makePngChunk('IHDR', new Uint8Array(13)),
    makePngChunk('caBX', enc.encode('c2pa-png-manifest')),
    makePngChunk('tEXt', enc.encode('parameters\0Steps: 20, Seed: 12345')),
    makePngChunk('IDAT', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])),
    makePngChunk('IEND', new Uint8Array(0)),
  ]);

  const pngRes = await stripContainerMetadata(pngBytes);
  assert.equal(pngRes.format, 'png');
  assert.equal(pngRes.pixelDataIdentical, true, 'PNG pixel data must be identical');
  assert.ok(pngRes.removedSegments.some((s) => s.includes('caBX')));
  assert.ok(pngRes.removedSegments.some((s) => s.includes('tEXt')));
  const pngCleanedText = new TextDecoder('latin1').decode(pngRes.cleanedBytes);
  assert.ok(!pngCleanedText.includes('c2pa-png-manifest'));
  assert.ok(!pngCleanedText.includes('Seed: 12345'));
  console.log('✓ PNG Path A test passed (pixel hash:', pngRes.pixelHashAfter.slice(0, 16) + '...)');

  // 3. WebP test
  const vp8x = new Uint8Array(10);
  vp8x[0] = 0x0c; // EXIF + XMP flags
  const webpBody = concat([
    makeWebpChunk('VP8X', vp8x),
    makeWebpChunk('C2PA', enc.encode('webp-c2pa-data')),
    makeWebpChunk('XMP ', enc.encode('<x:xmpmeta iptcExt:DigitalSourceType="trainedAlgorithmicMedia"/>')),
    makeWebpChunk('VP8 ', new Uint8Array([0xde, 0xad, 0xbe, 0xef])),
  ]);
  const webpHeader = new Uint8Array(12);
  webpHeader.set(enc.encode('RIFF'), 0);
  new DataView(webpHeader.buffer).setUint32(4, 4 + webpBody.length, true);
  webpHeader.set(enc.encode('WEBP'), 8);
  const webpBytes = concat([webpHeader, webpBody]);

  const webpRes = await stripContainerMetadata(webpBytes);
  assert.equal(webpRes.format, 'webp');
  assert.equal(webpRes.pixelDataIdentical, true, 'WebP pixel data must be identical');
  assert.ok(webpRes.removedSegments.some((s) => s.includes('C2PA')));
  assert.ok(webpRes.removedSegments.some((s) => s.includes('XMP')));
  const webpCleanedText = new TextDecoder('latin1').decode(webpRes.cleanedBytes);
  assert.ok(!webpCleanedText.includes('webp-c2pa-data'));
  assert.ok(!webpCleanedText.includes('trainedAlgorithmicMedia'));
  console.log('✓ WebP Path A test passed (pixel hash:', webpRes.pixelHashAfter.slice(0, 16) + '...)');

  // 4. JPEG orientation preservation: EXIF with AI tags is replaced by an
  // orientation-only EXIF block, pixels stay byte-identical.
  const jpegOrientBytes = concat([
    new Uint8Array([0xff, 0xd8]),
    makeJpegSegment(
      0xe1,
      concat([enc.encode('Exif\0\0'), makeExifTiff(6, 'Software: Stable Diffusion')])
    ),
    new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0xaa, 0xbb, 0xcc, 0xff, 0xd9]),
  ]);
  const jpegOrientRes = await stripContainerMetadata(jpegOrientBytes);
  assert.equal(jpegOrientRes.pixelDataIdentical, true);
  assert.equal(jpegOrientRes.pixelHashBefore, jpegOrientRes.pixelHashAfter);
  assert.equal(jpegOrientRes.orientationPreserved, 6);
  assert.ok(
    jpegOrientRes.removedSegments.some((s) => s.includes('orientation only'))
  );
  const jpegOrientText = new TextDecoder('latin1').decode(jpegOrientRes.cleanedBytes);
  assert.ok(!jpegOrientText.includes('Stable Diffusion'));
  assert.ok(jpegOrientText.includes('Exif'));
  // SOI (2) + minimal APP1 segment (4 + 6 + 26) + scan data (15)
  assert.equal(jpegOrientRes.cleanedSize, 53);
  const jpegOrientAllRes = await stripContainerMetadata(jpegOrientBytes, {
    removeAllMetadata: true,
  });
  assert.equal(jpegOrientAllRes.orientationPreserved, 6);
  assert.equal(jpegOrientAllRes.pixelDataIdentical, true);
  console.log('✓ JPEG orientation preservation test passed');

  // 5. PNG orientation preservation via a rebuilt eXIf chunk.
  const pngOrientBytes = concat([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    makePngChunk('IHDR', new Uint8Array(13)),
    makePngChunk('eXIf', makeExifTiff(3, 'Stable Diffusion')),
    makePngChunk('IDAT', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])),
    makePngChunk('IEND', new Uint8Array(0)),
  ]);
  const pngOrientRes = await stripContainerMetadata(pngOrientBytes);
  assert.equal(pngOrientRes.pixelDataIdentical, true);
  assert.equal(pngOrientRes.orientationPreserved, 3);
  const pngOrientText = new TextDecoder('latin1').decode(pngOrientRes.cleanedBytes);
  assert.ok(!pngOrientText.includes('Stable Diffusion'));
  assert.ok(pngOrientText.includes('eXIf'));
  console.log('✓ PNG orientation preservation test passed');

  // 6. WebP orientation preservation keeps the VP8X EXIF flag set.
  const vp8xOrient = new Uint8Array(10);
  vp8xOrient[0] = 0x08; // EXIF flag
  const webpOrientBody = concat([
    makeWebpChunk('VP8X', vp8xOrient),
    makeWebpChunk('EXIF', makeExifTiff(8, 'Gemini')),
    makeWebpChunk('VP8 ', new Uint8Array([0xde, 0xad, 0xbe, 0xef])),
  ]);
  const webpOrientHeader = new Uint8Array(12);
  webpOrientHeader.set(enc.encode('RIFF'), 0);
  new DataView(webpOrientHeader.buffer).setUint32(4, 4 + webpOrientBody.length, true);
  webpOrientHeader.set(enc.encode('WEBP'), 8);
  const webpOrientRes = await stripContainerMetadata(
    concat([webpOrientHeader, webpOrientBody])
  );
  assert.equal(webpOrientRes.pixelDataIdentical, true);
  assert.equal(webpOrientRes.orientationPreserved, 8);
  const webpOrientText = new TextDecoder('latin1').decode(webpOrientRes.cleanedBytes);
  assert.ok(!webpOrientText.includes('Gemini'));
  // VP8X payload starts at byte 20; its first byte holds the feature flags.
  assert.equal(webpOrientRes.cleanedBytes[20] & 0x08, 0x08);
  console.log('✓ WebP orientation preservation test passed');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
