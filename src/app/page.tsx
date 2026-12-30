'use client';

import React, { useRef, useState } from 'react';
import {
  scanContainerMetadata,
  type MetadataScanResult,
} from '@/lib/metadata/scanner';
import {
  stripContainerMetadata,
  type StripMetadataResult,
} from '@/lib/metadata/stripper';
import {
  scanPixelWatermarks,
  type PixelScanResult,
} from '@/lib/watermark/scanner';
import { type SynthIdPipelineResult } from '@/lib/watermark/fft2d';
import {
  removeVisibleWatermarkRegion,
  type WatermarkRegion,
} from '@/lib/watermark/visible';
import {
  computeSourceAttribution,
  type SourceAttributionSummary,
} from '@/lib/attribution/sourceAttribution';
import { VyraLogo } from '@/components/VyraLogo';

export default function HomePage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputFilename, setOutputFilename] = useState<string>('cleaned.jpg');

  // Detection state (Read-Only)
  const [scanning, setScanning] = useState(false);
  const [metaScan, setMetaScan] = useState<MetadataScanResult | null>(null);
  const [pixelScan, setPixelScan] = useState<PixelScanResult | null>(null);
  const [attribution, setAttribution] = useState<SourceAttributionSummary | null>(null);

  // User confirmation checkboxes
  const [confirmMetadata, setConfirmMetadata] = useState(true);
  const [removeAllMeta, setRemoveAllMeta] = useState(false);
  const [confirmSynthId, setConfirmSynthId] = useState(false);
  const [enableStage1, setEnableStage1] = useState(true);
  const [enableStage2, setEnableStage2] = useState(false);
  const [enableStage3, setEnableStage3] = useState(false);
  const [strength, setStrength] = useState(0.85);

  const [confirmVisible, setConfirmVisible] = useState(false);
  const [visibleMode, setVisibleMode] = useState<'reverse-alpha' | 'inpaint'>('reverse-alpha');
  const [visibleAlpha, setVisibleAlpha] = useState(0.3);
  const [region, setRegion] = useState<WatermarkRegion | null>(null);

  // Removal results
  const [pathAResult, setPathAResult] = useState<StripMetadataResult | null>(null);
  const [pathBResult, setPathBResult] = useState<SynthIdPipelineResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;

    setFile(selected);
    setError(null);
    setMetaScan(null);
    setPixelScan(null);
    setPathAResult(null);
    setPathBResult(null);
    setOutputUrl(null);
    setOutputBlob(null);
    setScanning(true);

    const url = URL.createObjectURL(selected);
    setPreviewUrl(url);

    try {
      // 1. Read-only container metadata scan
      const buf = await selected.arrayBuffer();
      const mScan = scanContainerMetadata(buf);
      setMetaScan(mScan);
      setConfirmMetadata(mScan.findings.length > 0);

      // 2. Read-only pixel watermark scan
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to decode image for scanning'));
        img.src = url;
      });

      if (canvasRef.current) {
        canvasRef.current.width = img.width;
        canvasRef.current.height = img.height;
        const ctx = canvasRef.current.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, img.width, img.height);
        const pScan = scanPixelWatermarks(imgData.data, img.width, img.height);
        setPixelScan(pScan);
        const attr = computeSourceAttribution(mScan, pScan);
        setAttribution(attr);
        setConfirmSynthId(
          pScan.synthId.confidence !== 'not_detected' || attr.synthIdInferredByIssuer
        );
        if (pScan.suggestedOverlayRegion) {
          setRegion(pScan.suggestedOverlayRegion);
          setConfirmVisible(true);
        } else {
          setRegion(null);
          setConfirmVisible(false);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scan failed');
    } finally {
      setScanning(false);
    }
  };

  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!confirmVisible) return;
    const pt = getCanvasCoords(e);
    dragStart.current = pt;
    setIsDragging(true);
    setRegion({ x: pt.x, y: pt.y, width: 0, height: 0 });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging || !dragStart.current) return;
    const pt = getCanvasCoords(e);
    setRegion({
      x: Math.min(dragStart.current.x, pt.x),
      y: Math.min(dragStart.current.y, pt.y),
      width: Math.abs(pt.x - dragStart.current.x),
      height: Math.abs(pt.y - dragStart.current.y),
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    dragStart.current = null;
  };

  const runConfirmedRemovals = async () => {
    if (!file) return;
    if (!confirmMetadata && !confirmSynthId && !confirmVisible) {
      setError('Select at least one detected item to remove.');
      return;
    }

    setProcessing(true);
    setError(null);
    setPathAResult(null);
    setPathBResult(null);

    try {
      let workingBytes = new Uint8Array(await file.arrayBuffer());
      let currentFormat = metaScan?.format ?? 'png';

      // 1. Metadata Removal (Deterministic, Lossless)
      if (confirmMetadata) {
        const metaRes = await stripContainerMetadata(workingBytes, {
          removeAllMetadata: removeAllMeta,
        });
        setPathAResult(metaRes);
        workingBytes = new Uint8Array(metaRes.cleanedBytes);
        currentFormat = metaRes.format;
      }

      // If only metadata was selected, return lossless bytes directly
      if (!confirmSynthId && !confirmVisible) {
        const mime =
          currentFormat === 'jpeg'
            ? 'image/jpeg'
            : currentFormat === 'png'
              ? 'image/png'
              : 'image/webp';
        const blob = new Blob([workingBytes], { type: mime });
        setOutputBlob(blob);
        setOutputUrl(URL.createObjectURL(blob));
        setOutputFilename(`vyra-cleaned.${currentFormat === 'jpeg' ? 'jpg' : currentFormat}`);
        setProcessing(false);
        return;
      }

      // 2. Pixel-level processing (100% Client-Side)
      const imgBitmap = await createImageBitmap(new Blob([workingBytes]));
      const canvas = document.createElement('canvas');
      canvas.width = imgBitmap.width;
      canvas.height = imgBitmap.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(imgBitmap, 0, 0);
      let imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      if (confirmVisible && region && region.width > 2 && region.height > 2) {
        const repaired = removeVisibleWatermarkRegion(
          imgData.data,
          canvas.width,
          canvas.height,
          region,
          { mode: visibleMode, alpha: visibleAlpha }
        );
        imgData = new ImageData(new Uint8ClampedArray(repaired), canvas.width, canvas.height);
      }

      if (confirmSynthId && (enableStage1 || enableStage2 || enableStage3)) {
        const worker = new Worker(
          new URL('../workers/synthid.worker.ts', import.meta.url)
        );
        const workerRes = await new Promise<SynthIdPipelineResult>((resolve, reject) => {
          worker.onmessage = (e) => {
            worker.terminate();
            resolve(e.data);
          };
          worker.onerror = (err) => {
            worker.terminate();
            reject(new Error(err.message || 'Worker error'));
          };
          const dataCopy = new Uint8ClampedArray(imgData.data);
          worker.postMessage(
            {
              imageData: dataCopy,
              width: canvas.width,
              height: canvas.height,
              options: { enableStage1, enableStage2, enableStage3, strength },
            },
            [dataCopy.buffer]
          );
        });
        setPathBResult(workerRes);
        imgData = new ImageData(
          new Uint8ClampedArray(workerRes.processedData),
          canvas.width,
          canvas.height
        );
      }

      ctx.putImageData(imgData, 0, 0);
      const useJpeg90 = confirmSynthId && enableStage3;
      const outBlob = await new Promise<Blob>((resolve) =>
        canvas.toBlob(
          (b) => resolve(b!),
          useJpeg90 ? 'image/jpeg' : 'image/png',
          useJpeg90 ? 0.9 : undefined
        )
      );
      setOutputBlob(outBlob);
      setOutputUrl(URL.createObjectURL(outBlob));
      setOutputFilename(useJpeg90 ? 'vyra-cleaned.jpg' : 'vyra-cleaned.png');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Removal failed');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#101114] text-[#F5F5F7] flex flex-col">
      {/* Top Navigation Header */}
      <header className="border-b border-[#30313A] bg-[#191B20]/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <VyraLogo />
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-block text-xs text-[#92939D] tracking-wide">
              Private by Design. Precise by Nature.
            </span>
            <span className="inline-flex items-center gap-2 rounded-full bg-[#202228] border border-[#30313A] px-3 py-1 text-xs font-medium text-[#B6A5FF]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#8B72FF]" />
              100% Client-Side
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 space-y-8">
        {/* Dashboard Hero */}
        <section className="space-y-3">
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#F5F5F7]">
            Your Images. Your Control.
          </h1>
          <p className="text-sm md:text-base text-[#92939D] max-w-2xl leading-relaxed">
            Inspect, refine, and manage your image metadata with precision. A privacy-first
            workspace built for modern creative workflows.
          </p>
        </section>

        {/* Step 1: Focal-Point Upload Area */}
        <section className="rounded-2xl border border-[#30313A] bg-[#191B20] p-6 md:p-8 shadow-sm transition-colors hover:border-[#8B72FF]/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <h2 className="text-base font-medium text-[#F5F5F7]">
                {file ? file.name : 'Select an image to scan'}
              </h2>
              <p className="text-xs text-[#92939D]">
                {scanning
                  ? 'Scanning container metadata & pixel carrier signals...'
                  : file
                    ? `${(file.size / 1024).toFixed(1)} KB · Read-only scan complete`
                    : 'Supports JPEG, PNG, and WebP. Uploading runs a read-only scan in your browser.'}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 rounded-xl bg-[#8B72FF] hover:bg-[#B6A5FF] hover:text-[#101114] text-[#F5F5F7] font-medium text-sm transition-all cursor-pointer shadow-sm"
              >
                Upload Image
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-xl bg-red-950/40 border border-red-800/60 p-3.5 text-sm text-red-300">
              {error}
            </div>
          )}
        </section>

        {/* Section 3: Source Attribution Summary */}
        {attribution && (
          <section className="rounded-2xl border border-[#30313A] bg-[#202228] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-medium uppercase tracking-wider text-[#B6A5FF]">
                Source Attribution Summary
              </div>
              <p className="text-sm text-[#F5F5F7]">{attribution.summary}</p>
            </div>
            <span className="self-start sm:self-center text-xs font-mono px-3 py-1 rounded-full bg-[#191B20] border border-[#30313A] text-[#8B72FF]">
              {attribution.likelySource}
            </span>
          </section>
        )}

        {/* Step 2 & 3: Detection Report & Confirmation Checklist */}
        {(metaScan || pixelScan) && (
          <div className="grid md:grid-cols-2 gap-6">
            {/* Metadata Findings */}
            <section className="rounded-2xl border border-[#30313A] bg-[#202228] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[#F5F5F7]">Metadata Findings</h2>
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#191B20] text-[#B6A5FF] border border-[#30313A]">
                  Removed Deterministically
                </span>
              </div>

              {metaScan && metaScan.findings.length > 0 ? (
                <div className="space-y-2.5">
                  {metaScan.findings.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-xl bg-[#191B20] border border-[#30313A] p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#F5F5F7]">{f.label}</span>
                        <span className="text-[#8B72FF] font-mono">{f.confidence}</span>
                      </div>
                      <div className="text-[#92939D]">
                        {f.location} · Attributed: <span className="text-[#F5F5F7]">{f.attributedAi}</span> · {f.details}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl bg-[#191B20] border border-[#30313A] p-3 text-xs text-[#92939D]">
                  No C2PA, AI EXIF, or XMP DigitalSourceType tags detected.
                </div>
              )}

              <div className="pt-2 border-t border-[#30313A] space-y-2">
                <label className="flex items-center gap-2.5 text-sm text-[#F5F5F7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmMetadata}
                    onChange={(e) => setConfirmMetadata(e.target.checked)}
                    className="accent-[#8B72FF]"
                  />
                  <span>Strip detected AI metadata (lossless)</span>
                </label>
                {confirmMetadata && (
                  <label className="flex items-center gap-2.5 text-xs text-[#92939D] cursor-pointer pl-6">
                    <input
                      type="checkbox"
                      checked={removeAllMeta}
                      onChange={(e) => setRemoveAllMeta(e.target.checked)}
                      className="accent-[#8B72FF]"
                    />
                    <span>Remove all metadata (instead of AI-only + preserve ICC)</span>
                  </label>
                )}
              </div>
            </section>

            {/* Pixel Watermark Findings */}
            <section className="rounded-2xl border border-[#30313A] bg-[#202228] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-[#F5F5F7]">
                  Pixel Watermark Findings
                </h2>
                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#191B20] text-[#92939D] border border-[#30313A]">
                  Disrupted Heuristically
                </span>
              </div>

              {pixelScan && (
                <div className="rounded-xl bg-[#191B20] border border-[#30313A] p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-[#F5F5F7]">
                      SynthID Carrier Signal (12–48px FFT)
                    </span>
                    <span className="text-[#B6A5FF] font-mono uppercase">
                      {pixelScan.synthId.confidence.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-[#92939D]">
                    Phase Coherence: {pixelScan.synthId.phaseCoherence.toFixed(4)} · Energy Ratio:{' '}
                    {(pixelScan.synthId.carrierEnergyRatio * 100).toFixed(2)}%
                    {attribution && (
                      <> · Attributed: <span className="text-[#F5F5F7]">{attribution.synthIdAttributedAi}</span></>
                    )}
                  </div>
                </div>
              )}

              <div className="space-y-2.5 pt-1 text-xs text-[#92939D]">
                <label className="flex items-center gap-2.5 text-sm text-[#F5F5F7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmSynthId}
                    onChange={(e) => setConfirmSynthId(e.target.checked)}
                    className="accent-[#8B72FF]"
                  />
                  <span>Disrupt SynthID signal (browser Web Worker)</span>
                </label>

                {confirmSynthId && (
                  <div className="pl-6 space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer text-[#F5F5F7]">
                      <input
                        type="checkbox"
                        checked={enableStage1}
                        onChange={(e) => setEnableStage1(e.target.checked)}
                        className="accent-[#8B72FF]"
                      />
                      Stage 1: Spectral Phase Disruption (2D FFT)
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-[#F5F5F7]">
                      <input
                        type="checkbox"
                        checked={enableStage2}
                        onChange={(e) => setEnableStage2(e.target.checked)}
                        className="accent-[#8B72FF]"
                      />
                      Stage 2: Folding-Template Subtraction (16×32)
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer text-[#F5F5F7]">
                      <input
                        type="checkbox"
                        checked={enableStage3}
                        onChange={(e) => setEnableStage3(e.target.checked)}
                        className="accent-[#8B72FF]"
                      />
                      Stage 3: Client-Side Elastic Warp + JPEG 90
                    </label>
                    <div>
                      <div className="flex justify-between mb-1">
                        <span>Strength</span>
                        <span className="text-[#B6A5FF] font-mono">
                          {Math.round(strength * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.2}
                        max={1.0}
                        step={0.05}
                        value={strength}
                        onChange={(e) => setStrength(parseFloat(e.target.value))}
                        className="w-full accent-[#8B72FF]"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-[#30313A]">
                  <label className="flex items-center gap-2.5 text-sm text-[#F5F5F7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmVisible}
                      onChange={(e) => setConfirmVisible(e.target.checked)}
                      className="accent-[#8B72FF]"
                    />
                    <span>Repair visible overlay in selected region</span>
                  </label>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Confirm & Run Button */}
        {(metaScan || pixelScan) && (
          <div className="flex justify-end">
            <button
              onClick={runConfirmedRemovals}
              disabled={processing}
              className="px-6 py-3 rounded-xl bg-[#8B72FF] hover:bg-[#B6A5FF] hover:text-[#101114] disabled:opacity-40 text-[#F5F5F7] font-medium text-sm transition-all cursor-pointer shadow-sm"
            >
              {processing ? 'Processing Selected Removals...' : 'Confirm & Clean Selected'}
            </button>
          </div>
        )}

        {/* Interactive Image Preview & Visible Overlay Region Selector */}
        {previewUrl && (
          <section className="rounded-2xl border border-[#30313A] bg-[#202228] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-medium text-[#F5F5F7]">
                Image Preview {confirmVisible && '· Drag box to adjust overlay region'}
              </div>
              {confirmVisible && (
                <div className="flex items-center gap-3 text-xs">
                  <select
                    value={visibleMode}
                    onChange={(e) =>
                      setVisibleMode(e.target.value as 'reverse-alpha' | 'inpaint')
                    }
                    className="bg-[#191B20] border border-[#30313A] text-[#F5F5F7] rounded-lg px-2.5 py-1.5"
                  >
                    <option value="reverse-alpha">Reverse Alpha Blending</option>
                    <option value="inpaint">Border Inpainting</option>
                  </select>
                  {visibleMode === 'reverse-alpha' && (
                    <label className="flex items-center gap-2 text-[#92939D]">
                      <span>Alpha: {visibleAlpha.toFixed(2)}</span>
                      <input
                        type="range"
                        min={0.05}
                        max={0.8}
                        step={0.05}
                        value={visibleAlpha}
                        onChange={(e) => setVisibleAlpha(parseFloat(e.target.value))}
                        className="accent-[#8B72FF]"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            <div className="relative inline-block max-w-full overflow-hidden rounded-xl border border-[#30313A] bg-[#101114]">
              <canvas
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                className={`max-w-full max-h-96 h-auto block ${
                  confirmVisible ? 'cursor-crosshair' : ''
                }`}
              />
              {confirmVisible && region && region.width > 1 && canvasRef.current && (
                <div
                  className="absolute border-2 border-[#8B72FF] bg-[#8B72FF]/20 pointer-events-none"
                  style={{
                    left: `${(region.x / canvasRef.current.width) * 100}%`,
                    top: `${(region.y / canvasRef.current.height) * 100}%`,
                    width: `${(region.width / canvasRef.current.width) * 100}%`,
                    height: `${(region.height / canvasRef.current.height) * 100}%`,
                  }}
                />
              )}
            </div>
          </section>
        )}

        {/* Verification & Download Output */}
        {(pathAResult || pathBResult || outputUrl) && (
          <section className="rounded-2xl border border-[#30313A] bg-[#202228] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="text-lg font-semibold text-[#F5F5F7]">
                Verification &amp; Output
              </h2>
              {outputUrl && outputBlob && (
                <a
                  href={outputUrl}
                  download={outputFilename}
                  className="py-2 px-4 rounded-xl bg-[#8B72FF] hover:bg-[#B6A5FF] hover:text-[#101114] text-[#F5F5F7] text-sm font-medium transition-all"
                >
                  Download {outputFilename} ({(outputBlob.size / 1024).toFixed(1)} KB)
                </a>
              )}
            </div>

            {pathAResult && (
              <div className="rounded-xl bg-[#191B20] border border-[#30313A] p-4 text-xs space-y-1.5 font-mono">
                <div className="text-[#B6A5FF] font-semibold">
                  [Metadata Removed — Deterministic]
                </div>
                <div className="text-[#F5F5F7]">
                  Pixel Data Identical:{' '}
                  <span className="text-[#8B72FF]">
                    {pathAResult.pixelDataIdentical ? 'YES (SHA-256 verified)' : 'NO'}
                  </span>
                </div>
                <div className="truncate text-[#92939D]">
                  Pixel SHA-256: {pathAResult.pixelHashAfter}
                </div>
                <div className="text-[#92939D]">
                  Removed Segments:{' '}
                  {pathAResult.removedSegments.length > 0
                    ? pathAResult.removedSegments.join(', ')
                    : 'None detected'}
                </div>
              </div>
            )}

            {pathBResult && (
              <div className="rounded-xl bg-[#191B20] border border-[#30313A] p-4 text-xs space-y-1.5 font-mono">
                <div className="text-[#B6A5FF] font-semibold">
                  [Pixel Watermark Disrupted — Heuristic]
                </div>
                <div className="text-[#F5F5F7]">
                  Carrier Phase Coherence Drop:{' '}
                  <span className="text-[#8B72FF]">
                    {pathBResult.coherenceDropPercent.toFixed(1)}%
                  </span>{' '}
                  <span className="text-[#92939D]">
                    ({pathBResult.phaseCoherenceBefore.toFixed(4)} →{' '}
                    {pathBResult.phaseCoherenceAfter.toFixed(4)})
                  </span>
                </div>
                <div className="text-[#92939D]">
                  Visual Quality (PSNR): {pathBResult.psnrDb.toFixed(2)} dB
                </div>
                <div className="text-[#92939D] font-sans pt-1">
                  Note: SynthID disruption is statistical and cannot guarantee 100%
                  undetectability against proprietary detectors.
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
