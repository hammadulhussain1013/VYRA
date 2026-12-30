/**
 * Read-only Container Metadata Scanner
 * Scans JPEG, PNG, and WebP ArrayBuffers without modifying bytes or decoding pixels.
 */

export type ImageFormat = 'jpeg' | 'png' | 'webp';

function detectFormat(bytes: Uint8Array): ImageFormat {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpeg';
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  )
    return 'png';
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
  )
    return 'webp';
  throw new Error('Unsupported image format. Only JPEG, PNG, and WebP are supported.');
}

export type MetadataFindingType = 'c2pa' | 'exif_ai' | 'xmp_ai';

export interface MetadataFinding {
  id: string;
  type: MetadataFindingType;
  label: string;
  location: string;
  attributedAi: string;
  confidence: 'deterministic';
  details: string;
}

export interface MetadataScanResult {
  format: ImageFormat;
  findings: MetadataFinding[];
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

function inferVendorFromText(text: string): string {
  if (/dall-?e\s*3/i.test(text) && /chatgpt/i.test(text)) return 'OpenAI (DALL-E 3 / ChatGPT)';
  if (/dall-?e\s*3/i.test(text)) return 'OpenAI (DALL-E 3)';
  if (/gpt-image-1/i.test(text)) return 'OpenAI (ChatGPT gpt-image-1)';
  if (/chatgpt|openai|gpt-image/i.test(text)) return 'OpenAI';
  if (/gemini/i.test(text)) return 'Google (Gemini)';
  if (/imagen/i.test(text)) return 'Google (Imagen)';
  if (/google/i.test(text)) return 'Google';
  if (/firefly|genstudio|adobe/i.test(text)) return 'Adobe Firefly';
  if (/flux|black\s*forest\s*labs/i.test(text)) return 'Flux (Black Forest Labs)';
  if (/mai-image|microsoft/i.test(text)) return 'Microsoft (MAI / Foundry)';
  if (/meta\s*ai|facebook|instagram/i.test(text)) return 'Meta AI';
  if (/midjourney/i.test(text)) return 'Midjourney';
  if (/stable\s*diffusion|automatic1111|comfyui/i.test(text)) return 'Stable Diffusion';
  return 'Unknown AI';
}

function containsAiKeywords(text: string): boolean {
  return (
    AI_SOFTWARE_PATTERNS.some((p) => p.test(text)) ||
    AI_TEXT_PATTERNS.some((p) => p.test(text))
  );
}

function scanJpeg(bytes: Uint8Array): MetadataFinding[] {
  const findings: MetadataFinding[] = [];
  let offset = 2;

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    while (offset < bytes.length - 1 && bytes[offset + 1] === 0xff) offset++;
    if (offset >= bytes.length - 1) break;

    const marker = bytes[offset + 1];
    if (marker === 0xd9 || marker === 0xda) break;
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      offset += 2;
      continue;
    }
    if (offset + 4 > bytes.length) break;

    const segLength = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const segEnd = Math.min(offset + 2 + segLength, bytes.length);
    const payload = bytes.slice(offset + 4, segEnd);
    const loc = `JPEG offset 0x${offset.toString(16)}`;

    if (marker === 0xeb) {
      const text = new TextDecoder('latin1').decode(payload);
      findings.push({
        id: `c2pa-${offset}`,
        type: 'c2pa',
        label: 'C2PA / JUMBF Manifest',
        location: `APP11 (${loc})`,
        attributedAi: inferVendorFromText(text),
        confidence: 'deterministic',
        details: `${segLength} bytes`,
      });
    } else if (marker === 0xe1) {
      const header = new TextDecoder('latin1').decode(payload.slice(0, 29));
      if (header.startsWith('Exif\0\0')) {
        const text = new TextDecoder('latin1').decode(payload);
        if (containsAiKeywords(text)) {
          findings.push({
            id: `exif-${offset}`,
            type: 'exif_ai',
            label: 'EXIF AI Generation Tags',
            location: `APP1 EXIF (${loc})`,
            attributedAi: inferVendorFromText(text),
            confidence: 'deterministic',
            details: 'Contains AI software, prompt, or seed metadata',
          });
        }
      } else if (header.startsWith('http://ns.adobe.com/xap/1.0/\0')) {
        const xmp = new TextDecoder('utf-8', { fatal: false }).decode(payload);
        if (/DigitalSourceType/i.test(xmp) || /trainedAlgorithmicMedia/i.test(xmp)) {
          const vendor = inferVendorFromText(xmp);
          findings.push({
            id: `xmp-${offset}`,
            type: 'xmp_ai',
            label: 'XMP DigitalSourceType',
            location: `APP1 XMP (${loc})`,
            attributedAi: vendor === 'Unknown AI' ? 'Meta AI / IPTC' : vendor,
            confidence: 'deterministic',
            details: 'Contains trainedAlgorithmicMedia / DigitalSourceType',
          });
        }
      }
    }

    offset = segEnd;
  }

  return findings;
}

function scanPng(bytes: Uint8Array): MetadataFinding[] {
  const findings: MetadataFinding[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false);
    const type = new TextDecoder('ascii').decode(bytes.slice(offset + 4, offset + 8));
    const chunkEnd = Math.min(offset + 12 + length, bytes.length);
    const data = bytes.slice(offset + 8, offset + 8 + length);
    const loc = `PNG ${type} @ 0x${offset.toString(16)}`;

    if (type === 'caBX' || type === 'c2pa') {
      const text = new TextDecoder('latin1').decode(data);
      findings.push({
        id: `c2pa-${offset}`,
        type: 'c2pa',
        label: 'C2PA / Content Credentials Chunk',
        location: loc,
        attributedAi: inferVendorFromText(text),
        confidence: 'deterministic',
        details: `${length} bytes`,
      });
    } else if (type === 'tEXt' || type === 'zTXt' || type === 'iTXt' || type === 'eXIf') {
      const text = new TextDecoder('latin1').decode(data);
      if (containsAiKeywords(text) || /^parameters\0/i.test(text) || /^prompt\0/i.test(text)) {
        findings.push({
          id: `exif-${offset}`,
          type: 'exif_ai',
          label: `PNG ${type} AI Metadata`,
          location: loc,
          attributedAi: inferVendorFromText(text),
          confidence: 'deterministic',
          details: 'Contains AI prompt, parameters, or software tag',
        });
      }
    }

    offset = chunkEnd;
    if (type === 'IEND') break;
  }

  return findings;
}

function scanWebp(bytes: Uint8Array): MetadataFinding[] {
  const findings: MetadataFinding[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const fourCC = new TextDecoder('ascii').decode(bytes.slice(offset, offset + 4));
    const size = view.getUint32(offset + 4, true);
    const paddedSize = size + (size % 2);
    const chunkEnd = Math.min(offset + 8 + paddedSize, bytes.length);
    const payload = bytes.slice(offset + 8, Math.min(offset + 8 + size, bytes.length));
    const loc = `WebP ${fourCC} @ 0x${offset.toString(16)}`;

    if (fourCC === 'C2PA' || fourCC === 'c2pa' || fourCC === 'JUMB') {
      const text = new TextDecoder('latin1').decode(payload);
      findings.push({
        id: `c2pa-${offset}`,
        type: 'c2pa',
        label: 'C2PA / JUMBF Chunk',
        location: loc,
        attributedAi: inferVendorFromText(text),
        confidence: 'deterministic',
        details: `${size} bytes`,
      });
    } else if (fourCC === 'EXIF') {
      const text = new TextDecoder('latin1').decode(payload);
      if (containsAiKeywords(text)) {
        findings.push({
          id: `exif-${offset}`,
          type: 'exif_ai',
          label: 'WebP EXIF AI Tags',
          location: loc,
          attributedAi: inferVendorFromText(text),
          confidence: 'deterministic',
          details: 'Contains AI software or prompt metadata',
        });
      }
    } else if (fourCC === 'XMP ') {
      const xmp = new TextDecoder('utf-8', { fatal: false }).decode(payload);
      if (/DigitalSourceType/i.test(xmp) || /trainedAlgorithmicMedia/i.test(xmp)) {
        const vendor = inferVendorFromText(xmp);
        findings.push({
          id: `xmp-${offset}`,
          type: 'xmp_ai',
          label: 'WebP XMP DigitalSourceType',
          location: loc,
          attributedAi: vendor === 'Unknown AI' ? 'Meta AI / IPTC' : vendor,
          confidence: 'deterministic',
          details: 'Contains trainedAlgorithmicMedia / DigitalSourceType',
        });
      }
    }

    offset = chunkEnd;
  }

  return findings;
}

export function scanContainerMetadata(input: ArrayBuffer | Uint8Array): MetadataScanResult {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const format = detectFormat(bytes);

  let findings: MetadataFinding[] = [];
  if (format === 'jpeg') findings = scanJpeg(bytes);
  else if (format === 'png') findings = scanPng(bytes);
  else findings = scanWebp(bytes);

  return { format, findings };
}
