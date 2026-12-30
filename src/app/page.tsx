'use client';

import React, { useRef, useState } from 'react';
import { scanContainerMetadata, type MetadataScanResult } from '@/lib/metadata/scanner';
import {
  stripContainerMetadata,
  type StripMetadataResult,
} from '@/lib/metadata/stripper';
import { scanPixelWatermarks } from '@/lib/watermark/scanner';
import {
  computeSourceAttribution,
  type SourceAttributionSummary,
} from '@/lib/attribution/sourceAttribution';
import { type SynthIdPipelineResult } from '@/lib/watermark/fft2d';
import { VyraLogo } from '@/components/VyraLogo';

export default function HomePage() {
  const [file, setFile] = useState<File | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputFilename, setOutputFilename] = useState<string>('vyra-clean.jpg');

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Plain-language summary state
  const [attribution, setAttribution] = useState<SourceAttributionSummary | null>(null);
  const [metaScanResult, setMetaScanResult] = useState<MetadataScanResult | null>(null);
  const [synthIdDetected, setSynthIdDetected] = useState<boolean>(false);
  const [metaResult, setMetaResult] = useState<StripMetadataResult | null>(null);

  // Mode 1 (Lossless, Default) vs Mode 2 (Pixel Watermark Disruption, Opt-In)
  const [disruptPixels, setDisruptPixels] = useState(false);
  const [strongMode, setStrongMode] = useState(false);
  const [pixelResult, setPixelResult] = useState<SynthIdPipelineResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const processFileAutomatically = async (
    selected: File,
    alsoDisruptPixels: boolean,
    useStrongMode: boolean
  ) => {
    setFile(selected);
    setProcessing(true);
    setError(null);
    setOutputUrl(null);
    setOutputBlob(null);
    setPixelResult(null);

    try {
      const buf = await selected.arrayBuffer();

      // 1. Read-only metadata scan + AI source attribution
      const mScan = scanContainerMetadata(buf);
      setMetaScanResult(mScan);

      // 2. Lossless metadata stripping (zero pixel change)
      const stripRes = await stripContainerMetadata(buf, { removeAllMetadata: false });
      setMetaResult(stripRes);

      // 3. Background pixel watermark scan (read-only)
      const url = URL.createObjectURL(selected);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Failed to decode image'));
        img.src = url;
      });

      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, img.width, img.height);
      const pScan = scanPixelWatermarks(imgData.data, img.width, img.height);
      URL.revokeObjectURL(url);

      const attr = computeSourceAttribution(mScan, pScan);
      setAttribution(attr);
      const hasSynthId =
        pScan.synthId.confidence !== 'not_detected' || attr.synthIdInferredByIssuer;
      setSynthIdDetected(hasSynthId);

      // 4. Default: Zero pixel change (return lossless container bytes directly)
      if (!alsoDisruptPixels) {
        const mime =
          stripRes.format === 'jpeg'
            ? 'image/jpeg'
            : stripRes.format === 'png'
              ? 'image/png'
              : 'image/webp';
        const copy = new Uint8Array(stripRes.cleanedBytes.length);
        copy.set(stripRes.cleanedBytes);
        const blob = new Blob([copy.buffer], { type: mime });
        setOutputBlob(blob);
        setOutputUrl(URL.createObjectURL(blob));
        setOutputFilename(
          `vyra-clean.${stripRes.format === 'jpeg' ? 'jpg' : stripRes.format}`
        );
        return;
      }

      // 5. Optional Advanced: User explicitly opted into pixel watermark disruption
      const worker = new Worker(new URL('../workers/synthid.worker.ts', import.meta.url));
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
            options: {
              enableStage1: true,
              enableStage2: true,
              enableStage3: useStrongMode,
              strength: 0.85,
            },
          },
          [dataCopy.buffer]
        );
      });

      setPixelResult(workerRes);
      ctx.putImageData(
        new ImageData(new Uint8ClampedArray(workerRes.processedData), canvas.width, canvas.height),
        0,
        0
      );
      const outBlob = await new Promise<Blob>((resolve) =>
        canvas.toBlob(
          (b) => resolve(b!),
          useStrongMode ? 'image/jpeg' : 'image/png',
          useStrongMode ? 0.9 : undefined
        )
      );
      setOutputBlob(outBlob);
      setOutputUrl(URL.createObjectURL(outBlob));
      setOutputFilename(useStrongMode ? 'vyra-strong-disrupted.jpg' : 'vyra-disrupted.png');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Processing failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) processFileAutomatically(selected, disruptPixels, strongMode);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) processFileAutomatically(dropped, disruptPixels, strongMode);
  };

  const handleToggleDisrupt = (checked: boolean) => {
    setDisruptPixels(checked);
    if (!checked) setStrongMode(false);
    if (file) {
      processFileAutomatically(file, checked, checked ? strongMode : false);
    }
  };

  const handleToggleStrong = (checked: boolean) => {
    setStrongMode(checked);
    if (file && disruptPixels) {
      processFileAutomatically(file, true, checked);
    }
  };

  return (
    <div className="min-h-screen bg-[#101114] text-[#F5F5F7] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#30313A] bg-[#191B20]/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <VyraLogo />
          <span className="inline-flex items-center gap-2 rounded-full bg-[#202228] border border-[#30313A] px-3 py-1 text-xs font-medium text-[#B6A5FF]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#8B72FF]" />
            100% Client-Side · Zero Pixel Change
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-12 space-y-8">
        {/* Hero */}
        <section className="space-y-2.5 text-center">
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-[#F5F5F7]">
            Your Images. Your Control.
          </h1>
          <p className="text-sm md:text-base text-[#92939D] max-w-xl mx-auto">
            Automatically strip AI metadata, C2PA credentials, and hidden container tags in one
            click—with zero pixel re-encoding.
          </p>
        </section>

        {/* One-Click Drop Zone */}
        <section
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingOver(true);
          }}
          onDragLeave={() => setIsDraggingOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-all ${
            isDraggingOver
              ? 'border-[#8B72FF] bg-[#8B72FF]/10'
              : 'border-[#30313A] bg-[#191B20] hover:border-[#8B72FF]/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="space-y-3">
            <div className="text-base font-medium text-[#F5F5F7]">
              {processing
                ? 'Cleaning image in your browser...'
                : 'Drop image here or click to upload.'}
            </div>
            <div className="text-xs text-[#92939D]">
              JPEG, PNG, or WebP · Private by Design. Precise by Nature.
            </div>
            <div className="pt-2">
              <span className="inline-block px-5 py-2.5 rounded-xl bg-[#8B72FF] hover:bg-[#B6A5FF] hover:text-[#101114] text-[#F5F5F7] font-medium text-sm transition-all">
                Upload Image
              </span>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-xl bg-red-950/40 border border-red-800/60 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* Plain-Language Result Card */}
        {metaResult && !processing && (
          <section className="rounded-2xl border border-[#30313A] bg-[#202228] p-6 md:p-8 space-y-6">
            <div className="space-y-3 text-sm">
              {attribution && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#92939D]">AI Status:</span>
                    <span className="font-semibold text-[#B6A5FF]">{attribution.aiStatus}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[#92939D]">Detected Source:</span>
                    <span className="font-medium text-[#F5F5F7]">{attribution.likelySource}</span>
                  </div>
                </>
              )}

              <div className="pt-2 border-t border-[#30313A] space-y-2">
                <div className="text-[#92939D]">Found in Metadata (before removal):</div>
                {metaScanResult && metaScanResult.findings.length > 0 ? (
                  <ul className="space-y-1.5 pl-1">
                    {metaScanResult.findings.map((f) => (
                      <li
                        key={f.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#191B20] border border-[#30313A] rounded-lg px-3 py-2"
                      >
                        <span className="text-[#F5F5F7]">
                          {f.label}
                          {f.attributedAi !== 'Unknown AI' ? `: ${f.attributedAi}` : ''}
                        </span>
                        <span className="text-[#8B72FF] font-mono">(removed)</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-xs text-[#92939D] pl-1">None</div>
                )}
              </div>

              <div className="pt-2 border-t border-[#30313A] space-y-1.5">
                <p className="text-[#F5F5F7]">
                  <span className="text-[#92939D]">Pixels: </span>
                  {pixelResult
                    ? `Watermark signal disrupted. Detector confidence reduced. Pixels modified: yes (PSNR ${pixelResult.psnrDb.toFixed(1)} dB).`
                    : '100% unchanged.'}
                </p>
                <p className="text-[#F5F5F7]">
                  <span className="text-[#92939D]">SynthID: </span>
                  {pixelResult ? (
                    <span>
                      Phase coherence {pixelResult.phaseCoherenceBefore.toFixed(3)} →{' '}
                      {pixelResult.phaseCoherenceAfter.toFixed(3)} (
                      {pixelResult.coherenceDropPercent.toFixed(1)}% drop), Carrier energy{' '}
                      {pixelResult.energyDropPercent.toFixed(1)}% drop{' '}
                      <span className="text-[#92939D]">
                        (local engineering signal, not the official detector)
                      </span>
                      .
                    </span>
                  ) : synthIdDetected ? (
                    'Detected — not modified (use Pixel Disruption mode to target it).'
                  ) : (
                    'Not detected — not modified (use Pixel Disruption mode to target it).'
                  )}
                </p>
              </div>
            </div>

            {outputUrl && outputBlob && (
              <div>
                <a
                  href={outputUrl}
                  download={outputFilename}
                  className="inline-flex items-center justify-center w-full sm:w-auto px-6 py-3 rounded-xl bg-[#8B72FF] hover:bg-[#B6A5FF] hover:text-[#101114] text-[#F5F5F7] font-medium text-sm transition-all"
                >
                  Download Clean Image ({(outputBlob.size / 1024).toFixed(1)} KB)
                </a>
              </div>
            )}

            {/* Collapsible Details */}
            <details className="pt-2 border-t border-[#30313A] text-xs text-[#92939D]">
              <summary className="cursor-pointer hover:text-[#F5F5F7] font-medium py-1">
                Details
              </summary>
              <div className="mt-3 rounded-xl bg-[#191B20] border border-[#30313A] p-4 font-mono space-y-1.5">
                <div>Format: {metaResult.format.toUpperCase()}</div>
                <div className="truncate">Pixel SHA-256: {metaResult.pixelHashAfter}</div>
                <div>
                  Removed segments:{' '}
                  {metaResult.removedSegments.length > 0
                    ? metaResult.removedSegments.join(', ')
                    : 'None'}
                </div>
              </div>
            </details>

            {/* Mode 2: Opt-In Pixel Watermark Disruption */}
            <details className="text-xs text-[#92939D]" open={disruptPixels}>
              <summary className="cursor-pointer hover:text-[#F5F5F7] font-medium py-1">
                Mode 2: Pixel Watermark Disruption (Opt-In)
              </summary>
              <div className="mt-3 rounded-xl bg-[#191B20] border border-[#30313A] p-4 space-y-3">
                <label className="flex items-center gap-2.5 text-[#F5F5F7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={disruptPixels}
                    onChange={(e) => handleToggleDisrupt(e.target.checked)}
                    className="accent-[#8B72FF]"
                  />
                  <span>Enable Pixel Watermark Disruption (Stage 1 FFT + Stage 2 Energy Attenuation)</span>
                </label>
                {disruptPixels && (
                  <div className="pl-6 space-y-2.5">
                    <p className="text-amber-300/90">
                      This modifies pixel values slightly to disrupt SynthID. Visually imperceptible
                      but not lossless. Detection confidence may drop; cannot be guaranteed.
                    </p>
                    <label className="flex items-center gap-2.5 text-[#F5F5F7] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={strongMode}
                        onChange={(e) => handleToggleStrong(e.target.checked)}
                        className="accent-[#8B72FF]"
                      />
                      <span>Stage 3: Strong Mode (Elastic Warp + JPEG 90)</span>
                    </label>
                    {strongMode && (
                      <p className="text-amber-300/90 pl-6">
                        Strong mode applies geometric warping and JPEG re-compression. Visual quality
                        remains high but pixels are no longer identical to the original.
                      </p>
                    )}
                  </div>
                )}
              </div>
            </details>
          </section>
        )}
      </main>
    </div>
  );
}
