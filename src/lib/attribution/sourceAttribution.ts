/**
 * Layered AI Source Attribution & Verdict (Client-Only)
 */

import type { MetadataScanResult } from '../metadata/scanner';
import type { PixelScanResult } from '../watermark/scanner';

export interface SourceAttributionSummary {
  aiStatus:
    | 'AI-generated — Confirmed by metadata'
    | 'Likely AI — Pixel signal only'
    | 'No AI metadata traces found';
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
      aiStatus: 'AI-generated — Confirmed by metadata',
      likelySource: c2pa.attributedAi,
      basis: 'c2pa',
      summary: `Detected source: ${c2pa.attributedAi} — traces removed.`,
      synthIdInferredByIssuer: inferred,
      synthIdAttributedAi: inferred
        ? `${c2pa.attributedAi} (inferred via C2PA issuer)`
        : 'Unknown',
    };
  }

  if (xmp) {
    return {
      aiStatus: 'AI-generated — Confirmed by metadata',
      likelySource: xmp.attributedAi,
      basis: 'xmp',
      summary: `Detected source: ${xmp.attributedAi} — traces removed.`,
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: hasPixelSignal ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (exif) {
    return {
      aiStatus: 'AI-generated — Confirmed by metadata',
      likelySource: exif.attributedAi,
      basis: 'exif',
      summary: `Detected source: ${exif.attributedAi} — traces removed.`,
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: hasPixelSignal ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (findings.length > 0) {
    return {
      aiStatus: 'AI-generated — Confirmed by metadata',
      likelySource: 'AI-generated (model not specified in metadata)',
      basis: 'exif',
      summary: 'Detected source: AI-generated (model not specified) — traces removed.',
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: hasPixelSignal ? 'Google or OpenAI (heuristic)' : 'Unknown',
    };
  }

  if (hasPixelSignal) {
    return {
      aiStatus: 'Likely AI — Pixel signal only',
      likelySource: 'Likely AI — source unknown (pixel signal only)',
      basis: 'pixel_only',
      summary: 'Detected source: Likely AI (pixel signal only) — no metadata found.',
      synthIdInferredByIssuer: false,
      synthIdAttributedAi: 'Google or OpenAI (heuristic)',
    };
  }

  return {
    aiStatus: 'No AI metadata traces found',
    likelySource: 'Unknown — no metadata traces found',
    basis: 'none',
    summary: 'No AI metadata traces found.',
    synthIdInferredByIssuer: false,
    synthIdAttributedAi: 'Not detected',
  };
}
