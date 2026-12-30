/**
 * Layered AI Source Attribution & Verdict (Client-Only)
 */

import type { MetadataScanResult } from '../metadata/scanner';
import type { PixelScanResult } from '../watermark/scanner';

export interface SourceAttributionSummary {
  aiStatus:
    | 'AI-made, and its own labels say so'
    | 'Probably AI-made, from the pixels alone'
    | 'No AI labels hiding in this file';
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
      aiStatus: 'AI-made, and its own labels say so',
      likelySource: c2pa.attributedAi,
      basis: 'c2pa',
      summary: `It points to ${c2pa.attributedAi}, and those labels are now removed.`,
      synthIdInferredByIssuer: inferred,
      synthIdAttributedAi: inferred
        ? `${c2pa.attributedAi} (inferred via C2PA issuer)`
        : 'Unknown',
    };
  }

  if (xmp) {
    return {
      aiStatus: 'AI-made, and its own labels say so',
      likelySource: xmp.attributedAi,
      basis: 'xmp',
      summary: `It points to ${xmp.attributedAi}, and those labels are now removed.`,
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: hasPixelSignal ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (exif) {
    return {
      aiStatus: 'AI-made, and its own labels say so',
      likelySource: exif.attributedAi,
      basis: 'exif',
      summary: `It points to ${exif.attributedAi}, and those labels are now removed.`,
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: hasPixelSignal ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (findings.length > 0) {
    return {
      aiStatus: 'AI-made, and its own labels say so',
      likelySource: 'AI-made, though it does not name the tool',
      basis: 'exif',
      summary: 'AI-made, though it does not name the tool. Those labels are now removed.',
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: hasPixelSignal ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (hasPixelSignal) {
    return {
      aiStatus: 'Probably AI-made, from the pixels alone',
      likelySource: 'Probably AI-made, but the tool is not named',
      basis: 'pixel_only',
      summary: 'The pixels hint at AI, even though the file carries no labels.',
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: 'Google or OpenAI (heuristic)',
    };
  }

  return {
    aiStatus: 'No AI labels hiding in this file',
    likelySource: 'Nothing in the file gives it away',
    basis: 'none',
    summary: 'No AI labels were hiding in this file.',
    synthIdInferredByIssuer: false,
    synthIdAttributedAi: 'Not detected',
  };
}
