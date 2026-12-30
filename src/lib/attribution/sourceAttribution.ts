/**
 * Layered AI Source Attribution & Verdict (Client-Only)
 */

import type { MetadataScanResult } from '../metadata/scanner';
import type { PixelScanResult } from '../watermark/scanner';

export interface SourceAttributionSummary {
  aiStatus:
    | 'AI metadata found'
    | 'Likely AI-generated (pixel signal)'
    | 'No AI metadata found';
  likelySource: string;
  basis: 'c2pa' | 'xmp' | 'exif' | 'pixel_only' | 'none';
  summary: string;
  synthIdInferredByIssuer: boolean;
  synthIdAttributedAi: string;
}

export function computeSourceAttribution(
  metaScan: MetadataScanResult | null,
  pixelScan: PixelScanResult | null
): SourceAttributionSummary {
  const findings = metaScan?.findings ?? [];
  const hasPixelSignal =
    pixelScan !== null && pixelScan.synthId.confidence !== 'not_detected';

  const c2pa = findings.find((f) => f.type === 'c2pa' && f.attributedAi !== 'Unknown AI');
  const xmp = findings.find((f) => f.type === 'xmp_ai');
  const exif = findings.find((f) => f.type === 'exif_ai' && f.attributedAi !== 'Unknown AI');

  const isSynthIdIssuer = (vendor: string) =>
    /openai|google|gemini|imagen|dall-?e|chatgpt/i.test(vendor);

  if (c2pa) {
    const inferred = isSynthIdIssuer(c2pa.attributedAi);
    return {
      aiStatus: 'AI metadata found',
      likelySource: c2pa.attributedAi,
      basis: 'c2pa',
      summary: `Source: ${c2pa.attributedAi}. Metadata removed.`,
      synthIdInferredByIssuer: inferred,
      synthIdAttributedAi: inferred
        ? `${c2pa.attributedAi} (inferred via C2PA issuer)`
        : 'Unknown',
    };
  }

  if (xmp) {
    return {
      aiStatus: 'AI metadata found',
      likelySource: xmp.attributedAi,
      basis: 'xmp',
      summary: `Source: ${xmp.attributedAi}. Metadata removed.`,
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: hasPixelSignal ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (exif) {
    return {
      aiStatus: 'AI metadata found',
      likelySource: exif.attributedAi,
      basis: 'exif',
      summary: `Source: ${exif.attributedAi}. Metadata removed.`,
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: hasPixelSignal ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (findings.length > 0) {
    return {
      aiStatus: 'AI metadata found',
      likelySource: 'AI-generated, tool not named',
      basis: 'exif',
      summary: 'AI metadata found and removed.',
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: hasPixelSignal ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (hasPixelSignal) {
    return {
      aiStatus: 'Likely AI-generated (pixel signal)',
      likelySource: 'Unknown',
      basis: 'pixel_only',
      summary: 'Pixel signal only. No metadata found.',
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: 'Google or OpenAI (heuristic)',
    };
  }

  return {
    aiStatus: 'No AI metadata found',
    likelySource: 'Unknown',
    basis: 'none',
    summary: 'No AI metadata found.',
    synthIdInferredByIssuer: false,
    synthIdAttributedAi: 'Not detected',
  };
}
