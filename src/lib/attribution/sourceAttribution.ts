/**
 * Layered AI Source Attribution (Client-Only)
 * Ordered by confidence:
 * 1. C2PA issuer & model field (highest, deterministic)
 * 2. XMP DigitalSourceType + vendor-specific fields
 * 3. EXIF AI tags
 * 4. SynthID proxy inference via known SynthID-using C2PA issuer (Google, OpenAI)
 * 5. Fallback: Unknown / low confidence (pixel forensics only)
 */

import type { MetadataScanResult } from '../metadata/scanner';
import type { PixelScanResult } from '../watermark/scanner';

export interface SourceAttributionSummary {
  likelySource: string;
  basis: 'c2pa' | 'xmp' | 'exif' | 'pixel_only';
  summary: string;
  synthIdInferredByIssuer: boolean;
  synthIdAttributedAi: string;
}

export function computeSourceAttribution(
  metaScan: MetadataScanResult | null,
  pixelScan: PixelScanResult | null
): SourceAttributionSummary {
  const findings = metaScan?.findings ?? [];

  const c2pa = findings.find((f) => f.type === 'c2pa' && f.attributedAi !== 'Unknown AI');
  const xmp = findings.find((f) => f.type === 'xmp_ai');
  const exif = findings.find((f) => f.type === 'exif_ai' && f.attributedAi !== 'Unknown AI');

  const isSynthIdIssuer = (vendor: string) =>
    /openai|google|gemini|imagen|dall-?e|chatgpt/i.test(vendor);

  if (c2pa) {
    const inferred = isSynthIdIssuer(c2pa.attributedAi);
    return {
      likelySource: c2pa.attributedAi,
      basis: 'c2pa',
      summary: `Most likely source: ${c2pa.attributedAi}, based on C2PA manifest.`,
      synthIdInferredByIssuer: inferred,
      synthIdAttributedAi: inferred
        ? `${c2pa.attributedAi} (inferred via C2PA issuer)`
        : 'Unknown',
    };
  }

  if (xmp) {
    return {
      likelySource: xmp.attributedAi,
      basis: 'xmp',
      summary: `Most likely source: ${xmp.attributedAi}, based on XMP DigitalSourceType.`,
      synthIdInferredByIssuer: false,
      synthIdAttributedAi:
        pixelScan?.synthId.confidence !== 'not_detected' ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (exif) {
    return {
      likelySource: exif.attributedAi,
      basis: 'exif',
      summary: `Most likely source: ${exif.attributedAi}, based on EXIF AI tags.`,
      synthIdInferredByIssuer: false,
      synthIdAttributedAi:
        pixelScan?.synthId.confidence !== 'not_detected' ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  return {
    likelySource: 'Unknown',
    basis: 'pixel_only',
    summary:
      'Source attribution: Unknown or low confidence, based on pixel forensics only. Metadata was absent.',
    synthIdInferredByIssuer: false,
    synthIdAttributedAi:
      pixelScan?.synthId.confidence !== 'not_detected' ? 'Google or OpenAI (heuristic)' : 'Unknown',
  };
}
