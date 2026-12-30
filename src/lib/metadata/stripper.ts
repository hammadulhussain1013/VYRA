/**
 * Path A: Lossless Container-Level Metadata Removal
 * Supports JPEG, PNG, and WebP without decoding or re-encoding pixel data.
 */

export type ImageFormat = 'jpeg' | 'png' | 'webp';

export interface StripMetadataOptions {
  removeAllMetadata?: boolean;
}

export interface StripMetadataResult {
  format: ImageFormat;
  cleanedBytes: Uint8Array;
  removedSegments: string[];
  pixelHashBefore: string;
  pixelHashAfter: string;
  pixelDataIdentical: boolean;
  originalSize: number;
  cleanedSize: number;
}

const AI_SOFTWARE_PATTERNS = [
  /stable\s*diffusion/i,
  /midjourney/i,
  /dall-?e/i,
  /comfyui/i,
  /automatic1111/i,
  /novelai/i,
  /invokeai/i,
  /gemini/i,
  /imagen/i,
  /openai/i,
  /firefly/i,
  /leonardo/i,
  /flux/i,
];

const AI_TEXT_PATTERNS = [
  /trainedAlgorithmicMedia/i,
  /digitalSourceType/i,
  /c2pa/i,
  /jumbf/i,
  /Negative prompt:/i,
  /Steps:\s*\d+/i,
  /Sampler:/i,
  /CFG scale:/i,
  /Seed:\s*\d+/i,
];

export function detectFormat(bytes: Uint8Array): ImageFormat {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    return 'jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  throw new Error('Unsupported image format. Only JPEG, PNG, and WebP are supported.');
}

async function sha256Hex(data: Uint8Array): Promise<string> {
  const copy = new Uint8Array(data.length);
  copy.set(data);
  const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

function concatUint8Arrays(arrays: Uint8Array[]): Uint8Array {
  const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }
  return result;
}

function sanitizeXmpString(xmp: string): { cleaned: string; modified: boolean } {
  let cleaned = xmp;
  let modified = false;

  // Remove DigitalSourceType attributes or elements (e.g. trainedAlgorithmicMedia)
  const attrRegex = /\s*(?:iptcExt:)?DigitalSourceType\s*=\s*["'][^"']*["']/gi;
  if (attrRegex.test(cleaned)) {
    cleaned = cleaned.replace(attrRegex, '');
    modified = true;
  }

  const elemRegex = /<(?:iptcExt:)?DigitalSourceType[^>]*>[\s\S]*?<\/(?:iptcExt:)?DigitalSourceType>/gi;
  if (elemRegex.test(cleaned)) {
    cleaned = cleaned.replace(elemRegex, '');
    modified = true;
  }

  // Remove trainedAlgorithmicMedia references
  const tamRegex = /http:\/\/cv\.iptc\.org\/newscodes\/digitalsourcetype\/trainedAlgorithmicMedia/gi;
  if (tamRegex.test(cleaned)) {
    cleaned = cleaned.replace(tamRegex, '');
    modified = true;
  }

  return { cleaned, modified };
}

function containsAiKeywords(text: string): boolean {
  return (
    AI_SOFTWARE_PATTERNS.some((p) => p.test(text)) ||
    AI_TEXT_PATTERNS.some((p) => p.test(text))
  );
}

// ============================================================================
// JPEG Stripping
// ============================================================================

function stripJpeg(
  bytes: Uint8Array,
  options: StripMetadataOptions
): { cleanedBytes: Uint8Array; removedSegments: string[]; pixelRegion: Uint8Array } {
  const out: Uint8Array[] = [];
  const pixelParts: Uint8Array[] = [];
  const removedSegments: string[] = [];

  // Write SOI (FF D8)
  out.push(bytes.slice(0, 2));
  let offset = 2;

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      // Unexpected byte outside marker; copy remainder
      const rem = bytes.slice(offset);
      out.push(rem);
      pixelParts.push(rem);
      break;
    }

    // Skip fill bytes 0xFF
    while (offset < bytes.length - 1 && bytes[offset + 1] === 0xff) {
      offset++;
    }

    if (offset >= bytes.length - 1) {
      out.push(bytes.slice(offset));
      break;
    }

    const marker = bytes[offset + 1];

    // EOI (0xD9) or standalone RSTn (0xD0-0xD7) or TEM (0x01)
    if (marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      const seg = bytes.slice(offset, offset + 2);
      out.push(seg);
      pixelParts.push(seg);
      offset += 2;
      if (marker === 0xd9) break;
      continue;
    }

    // SOS (0xDA): Start of Scan -> everything from here until EOI is entropy-coded pixel data
    if (marker === 0xda) {
      const rem = bytes.slice(offset);
      out.push(rem);
      pixelParts.push(rem);
      break;
    }

    if (offset + 4 > bytes.length) {
      out.push(bytes.slice(offset));
      break;
    }

    const segLength = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const segEnd = Math.min(offset + 2 + segLength, bytes.length);
    const segment = bytes.slice(offset, segEnd);
    const payload = bytes.slice(offset + 4, segEnd);

    // APP11 (0xEB): C2PA / JUMBF
    if (marker === 0xeb) {
      removedSegments.push('JPEG APP11 (C2PA/JUMBF)');
      offset = segEnd;
      continue;
    }

    // APP1 (0xE1): EXIF or XMP
    if (marker === 0xe1) {
      const headerStr = new TextDecoder('latin1').decode(payload.slice(0, 29));
      if (headerStr.startsWith('Exif\0\0')) {
        if (options.removeAllMetadata) {
          removedSegments.push('JPEG APP1 (EXIF)');
          offset = segEnd;
          continue;
        }
        const exifText = new TextDecoder('latin1').decode(payload);
        if (containsAiKeywords(exifText)) {
          removedSegments.push('JPEG APP1 (EXIF with AI tags)');
          offset = segEnd;
          continue;
        }
      } else if (headerStr.startsWith('http://ns.adobe.com/xap/1.0/\0')) {
        if (options.removeAllMetadata) {
          removedSegments.push('JPEG APP1 (XMP)');
          offset = segEnd;
          continue;
        }
        const prefixLen = 'http://ns.adobe.com/xap/1.0/\0'.length;
        const xmpText = new TextDecoder('utf-8', { fatal: false }).decode(payload.slice(prefixLen));
        const { cleaned, modified } = sanitizeXmpString(xmpText);
        if (modified) {
          removedSegments.push('JPEG APP1 (XMP DigitalSourceType)');
          const prefixBytes = payload.slice(0, prefixLen);
          const cleanedBytes = new TextEncoder().encode(cleaned);
          const newLen = 2 + prefixBytes.length + cleanedBytes.length;
          const newSeg = new Uint8Array(2 + newLen);
          newSeg[0] = 0xff;
          newSeg[1] = 0xe1;
          newSeg[2] = (newLen >> 8) & 0xff;
          newSeg[3] = newLen & 0xff;
          newSeg.set(prefixBytes, 4);
          newSeg.set(cleanedBytes, 4 + prefixBytes.length);
          out.push(newSeg);
          offset = segEnd;
          continue;
        }
      }
    }

    // Other APPn (0xE0..0xEF) except APP2 ICC_PROFILE
    if (marker >= 0xe0 && marker <= 0xef && marker !== 0xe2) {
      if (options.removeAllMetadata && marker !== 0xe0) {
        removedSegments.push(`JPEG APP${marker - 0xe0}`);
        offset = segEnd;
        continue;
      }
    }

    // COM (0xFE)
    if (marker === 0xfe) {
      const commentText = new TextDecoder('utf-8', { fatal: false }).decode(payload);
      if (options.removeAllMetadata || containsAiKeywords(commentText)) {
        removedSegments.push('JPEG COM (Comment)');
        offset = segEnd;
        continue;
      }
    }

    // Keep segment; if it's SOF/DQT/DHT/DRI, include in pixelRegion hash
    out.push(segment);
    if (
      (marker >= 0xc0 && marker <= 0xcf) ||
      marker === 0xdb ||
      marker === 0xdd
    ) {
      pixelParts.push(segment);
    }

    offset = segEnd;
  }

  return {
    cleanedBytes: concatUint8Arrays(out),
    removedSegments,
    pixelRegion: concatUint8Arrays(pixelParts),
  };
}

// ============================================================================
// PNG Stripping
// ============================================================================

function stripPng(
  bytes: Uint8Array,
  options: StripMetadataOptions
): { cleanedBytes: Uint8Array; removedSegments: string[]; pixelRegion: Uint8Array } {
  const out: Uint8Array[] = [bytes.slice(0, 8)];
  const pixelParts: Uint8Array[] = [];
  const removedSegments: string[] = [];

  let offset = 8;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = new TextDecoder('ascii').decode(bytes.slice(offset + 4, offset + 8));
    const chunkEnd = Math.min(offset + 12 + length, bytes.length);
    const chunk = bytes.slice(offset, chunkEnd);
    const data = bytes.slice(offset + 8, offset + 8 + length);

    if (type === 'caBX' || type === 'c2pa') {
      removedSegments.push(`PNG ${type} (C2PA)`);
      offset = chunkEnd;
      continue;
    }

    if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt') {
      if (options.removeAllMetadata) {
        removedSegments.push(`PNG ${type}`);
        offset = chunkEnd;
        continue;
      }
      const text = new TextDecoder('latin1').decode(data);
      if (containsAiKeywords(text) || /^parameters\0/i.test(text) || /^prompt\0/i.test(text)) {
        removedSegments.push(`PNG ${type} (AI metadata)`);
        offset = chunkEnd;
        continue;
      }
    }

    if (type === 'eXIf') {
      if (options.removeAllMetadata) {
        removedSegments.push('PNG eXIf');
        offset = chunkEnd;
        continue;
      }
      const text = new TextDecoder('latin1').decode(data);
      if (containsAiKeywords(text)) {
        removedSegments.push('PNG eXIf (AI tags)');
        offset = chunkEnd;
        continue;
      }
    }

    out.push(chunk);
    if (type === 'IHDR' || type === 'IDAT' || type === 'PLTE') {
      pixelParts.push(chunk);
    }

    offset = chunkEnd;
    if (type === 'IEND') break;
  }

  return {
    cleanedBytes: concatUint8Arrays(out),
    removedSegments,
    pixelRegion: concatUint8Arrays(pixelParts),
  };
}

// ============================================================================
// WebP Stripping
// ============================================================================

function stripWebp(
  bytes: Uint8Array,
  options: StripMetadataOptions
): { cleanedBytes: Uint8Array; removedSegments: string[]; pixelRegion: Uint8Array } {
  const chunks: Uint8Array[] = [];
  const pixelParts: Uint8Array[] = [];
  const removedSegments: string[] = [];

  let offset = 12;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  let removedExif = false;
  let removedXmp = false;
  let vp8xIndex = -1;

  while (offset + 8 <= bytes.length) {
    const fourCC = new TextDecoder('ascii').decode(bytes.slice(offset, offset + 4));
    const size = view.getUint32(offset + 4, true);
    const paddedSize = size + (size % 2);
    const chunkEnd = Math.min(offset + 8 + paddedSize, bytes.length);
    const chunk = bytes.slice(offset, chunkEnd);
    const payload = bytes.slice(offset + 8, Math.min(offset + 8 + size, bytes.length));

    if (fourCC === 'C2PA' || fourCC === 'c2pa' || fourCC === 'JUMB') {
      removedSegments.push(`WebP ${fourCC} (C2PA)`);
      offset = chunkEnd;
      continue;
    }

    if (fourCC === 'EXIF') {
      const text = new TextDecoder('latin1').decode(payload);
      if (options.removeAllMetadata || containsAiKeywords(text)) {
        removedSegments.push('WebP EXIF');
        removedExif = true;
        offset = chunkEnd;
        continue;
      }
    }

    if (fourCC === 'XMP ') {
      if (options.removeAllMetadata) {
        removedSegments.push('WebP XMP');
        removedXmp = true;
        offset = chunkEnd;
        continue;
      }
      const xmpText = new TextDecoder('utf-8', { fatal: false }).decode(payload);
      const { cleaned, modified } = sanitizeXmpString(xmpText);
      if (modified) {
        removedSegments.push('WebP XMP (DigitalSourceType)');
        const cleanedPayload = new TextEncoder().encode(cleaned);
        const pad = cleanedPayload.length % 2;
        const newChunk = new Uint8Array(8 + cleanedPayload.length + pad);
        newChunk.set(bytes.slice(offset, offset + 4), 0);
        new DataView(newChunk.buffer).setUint32(4, cleanedPayload.length, true);
        newChunk.set(cleanedPayload, 8);
        chunks.push(newChunk);
        offset = chunkEnd;
        continue;
      }
    }

    if (fourCC === 'VP8X') {
      vp8xIndex = chunks.length;
    }

    chunks.push(chunk);
    if (fourCC === 'VP8 ' || fourCC === 'VP8L' || fourCC === 'ALPH' || fourCC === 'ANMF') {
      pixelParts.push(chunk);
    }

    offset = chunkEnd;
  }

  // Update VP8X flags if EXIF or XMP chunks were removed
  if (vp8xIndex !== -1 && (removedExif || removedXmp)) {
    const vp8x = new Uint8Array(chunks[vp8xIndex]);
    if (vp8x.length >= 12) {
      if (removedExif) vp8x[8] &= ~0x08;
      if (removedXmp) vp8x[8] &= ~0x04;
      chunks[vp8xIndex] = vp8x;
    }
  }

  const body = concatUint8Arrays(chunks);
  const header = new Uint8Array(12);
  header.set(bytes.slice(0, 4), 0); // RIFF
  new DataView(header.buffer).setUint32(4, 4 + body.length, true);
  header.set(bytes.slice(8, 12), 8); // WEBP

  return {
    cleanedBytes: concatUint8Arrays([header, body]),
    removedSegments,
    pixelRegion: concatUint8Arrays(pixelParts),
  };
}

// ============================================================================
// Public Entry Point
// ============================================================================

export async function stripContainerMetadata(
  input: ArrayBuffer | Uint8Array,
  options: StripMetadataOptions = {}
): Promise<StripMetadataResult> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const format = detectFormat(bytes);

  let result: { cleanedBytes: Uint8Array; removedSegments: string[]; pixelRegion: Uint8Array };
  let pixelRegionBefore: Uint8Array;

  if (format === 'jpeg') {
    const before = stripJpeg(bytes, options);
    pixelRegionBefore = before.pixelRegion;
    result = before;
  } else if (format === 'png') {
    const before = stripPng(bytes, options);
    pixelRegionBefore = before.pixelRegion;
    result = before;
  } else {
    const before = stripWebp(bytes, options);
    pixelRegionBefore = before.pixelRegion;
    result = before;
  }

  // Re-extract pixel region from cleanedBytes to independently verify byte-identity
  let pixelRegionAfter: Uint8Array;
  if (format === 'jpeg') {
    pixelRegionAfter = stripJpeg(result.cleanedBytes, options).pixelRegion;
  } else if (format === 'png') {
    pixelRegionAfter = stripPng(result.cleanedBytes, options).pixelRegion;
  } else {
    pixelRegionAfter = stripWebp(result.cleanedBytes, options).pixelRegion;
  }

  const pixelHashBefore = await sha256Hex(pixelRegionBefore);
  const pixelHashAfter = await sha256Hex(pixelRegionAfter);

  return {
    format,
    cleanedBytes: result.cleanedBytes,
    removedSegments: result.removedSegments,
    pixelHashBefore,
    pixelHashAfter,
    pixelDataIdentical: pixelHashBefore === pixelHashAfter,
    originalSize: bytes.length,
    cleanedSize: result.cleanedBytes.length,
  };
}
