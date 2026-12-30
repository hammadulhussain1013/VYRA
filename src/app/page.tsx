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

const SAMPLES = [
  {
    name: 'sample-ai-tagged.jpg',
    path: '/samples/sample-ai-tagged.jpg',
    label: 'AI-tagged JPEG',
    hint: 'EXIF software tag inside',
  },
  {
    name: 'sample-prompt.png',
    path: '/samples/sample-prompt.png',
    label: 'Prompt PNG',
    hint: 'Generation parameters inside',
  },
  {
    name: 'sample-clean.webp',
    path: '/samples/sample-clean.webp',
    label: 'Clean WebP',
    hint: 'No metadata traces',
  },
];

const STEPS = [
  {
    title: 'Drop in an image',
    body: 'Choose a JPEG, PNG, or WebP from your device, or start with one of the built-in samples. The file never leaves your browser.',
  },
  {
    title: 'Read the evidence',
    body: 'VYRA inspects the file container for AI tags, C2PA credentials, XMP source data, EXIF fields, and generation parameters.',
  },
  {
    title: 'Download the exact-pixel copy',
    body: 'In lossless mode the metadata is removed at container level and the pixel data is hash-verified byte for byte before download.',
  },
];

const FEATURES = [
  {
    title: 'Container-level scan',
    body: 'Segments and chunks are read directly from the file structure, so findings point at real stored data, not guesses about the picture.',
  },
  {
    title: 'C2PA and XMP context',
    body: 'Content credentials and digital source declarations are surfaced with the attributed source when the file carries them.',
  },
  {
    title: 'EXIF without the rotation trap',
    body: 'When EXIF is removed, a non-default orientation is kept in a minimal EXIF block, so the cleaned image displays with the same rotation.',
  },
  {
    title: 'Exact-pixel proof',
    body: 'Lossless output is verified with an independent SHA-256 check of the render-critical pixel data. If it changed, no download is created.',
  },
  {
    title: 'Format and colour kept',
    body: 'JPEG stays JPEG, PNG stays PNG, WebP stays WebP. ICC profiles and decoding tables are preserved, with no canvas re-encode.',
  },
  {
    title: 'Honest limits, stated up front',
    body: 'No metadata found does not prove an image is human-made, and anything embedded in the pixels themselves stays in lossless mode.',
  },
];

const USE_CASES = [
  {
    title: 'Client delivery',
    body: 'Check exported creative work for leftover generation tags before it goes to a client or an ad account.',
  },
  {
    title: 'Marketplace listings',
    body: 'Review product images for provenance and AI disclosure data before they are published.',
  },
  {
    title: 'Editorial review',
    body: 'Give editors a quick evidence pass on contributor images, with findings they can actually read.',
  },
  {
    title: 'Portfolio exports',
    body: 'Clean prompt parameters and software tags out of portfolio pieces without recompressing the artwork.',
  },
  {
    title: 'Privacy before sharing',
    body: 'Strip camera and software metadata from images before posting them anywhere public.',
  },
  {
    title: 'Archive cleanup',
    body: 'Normalise a folder of exports one file at a time, keeping every pixel exactly as it was.',
  },
];

const FAQS = [
  {
    q: 'What does VYRA actually check?',
    a: 'VYRA reads the image file container: EXIF, XMP, C2PA/JUMBF credentials, PNG text chunks, WebP metadata chunks, and known AI software or generation-parameter patterns inside them.',
  },
  {
    q: 'How can metadata be removed without changing the image?',
    a: 'Metadata lives in container segments around the compressed pixel data. Lossless mode copies the pixel data byte for byte, drops or replaces the metadata segments, and verifies the result with a SHA-256 hash before offering the download.',
  },
  {
    q: 'Does lossless mode remove invisible watermarks?',
    a: 'No. Anything embedded in the pixels themselves stays, because the pixels do not change. That is the trade that makes the output exact. Pixel-processing mode re-encodes the image instead, so its output is not exact-pixel.',
  },
  {
    q: 'If nothing is found, is the image human-made?',
    a: 'Not necessarily. Many generators embed no metadata, and metadata can be lost through normal re-encoding. Treat a clean result as one piece of evidence, not proof of origin.',
  },
  {
    q: 'Are my images uploaded to a server?',
    a: 'No. Scanning, stripping, and verification all run locally in your browser. Closing the tab discards everything.',
  },
  {
    q: 'Which files are supported?',
    a: 'JPEG, PNG, and WebP up to 25 MB. The cleaned file keeps the original format and filename, with a -vyra-lossless suffix in lossless mode.',
  },
];

function UploadIcon({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className} aria-hidden="true">
      <path d="M12 16V4m0 0 4 4m-4-4L8 8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" strokeLinecap="round" />
    </svg>
  );
}

function ShieldIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className={className} aria-hidden="true">
      <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" strokeLinejoin="round" />
      <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ScanIcon({ className = 'h-10 w-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className} aria-hidden="true">
      <path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" strokeLinecap="round" />
      <path d="M4 12h16" strokeLinecap="round" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function CheckIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={className} aria-hidden="true">
      <path d="m5 13 4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function HomePage() {
  const [file, setFile] = useState<File | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [outputUrl, setOutputUrl] = useState<string | null>(null);
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputFilename, setOutputFilename] = useState<string>('vyra-clean.png');

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  const [attribution, setAttribution] = useState<SourceAttributionSummary | null>(null);
  const [metaScanResult, setMetaScanResult] = useState<MetadataScanResult | null>(null);
  const [metaResult, setMetaResult] = useState<StripMetadataResult | null>(null);

  // Lossless exact-pixel mode is the default: container metadata only,
  // no decode and no re-encode, so the pixels stay byte-identical.
  const [losslessMode, setLosslessMode] = useState(true);
  const [strongMode, setStrongMode] = useState(false);
  const [pixelResult, setPixelResult] = useState<SynthIdPipelineResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const processFileAutomatically = async (
    selected: File,
    mode: { lossless: boolean; strong: boolean }
  ) => {
    const useStrongMode = mode.strong;
    setFile(selected);
    setProcessing(true);
    setError(null);
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    setOriginalUrl(URL.createObjectURL(selected));
    setOutputUrl(null);
    setOutputBlob(null);
    setPixelResult(null);

    try {
      if (selected.size > 25 * 1024 * 1024) {
        throw new Error('That file is over 25 MB. Please choose a smaller image.');
      }
      const buf = await selected.arrayBuffer();

      const mScan = scanContainerMetadata(buf);
      setMetaScanResult(mScan);

      const stripRes = await stripContainerMetadata(buf, { removeAllMetadata: false });
      setMetaResult(stripRes);

      if (mode.lossless) {
        // Exact-pixel path: the download is the cleaned container bytes
        // themselves. The image is never decoded or re-encoded.
        if (!stripRes.pixelDataIdentical) {
          throw new Error(
            'Lossless verification failed: the pixel data changed, so no download was created.'
          );
        }
        const mimeByFormat = {
          jpeg: 'image/jpeg',
          png: 'image/png',
          webp: 'image/webp',
        } as const;
        const extensionByFormat = { jpeg: 'jpg', png: 'png', webp: 'webp' } as const;
        const baseName = selected.name.replace(/\.[^.]+$/, '') || 'image';
        const losslessBytes = new Uint8Array(stripRes.cleanedBytes);
        const outBlob = new Blob([losslessBytes.buffer], {
          type: mimeByFormat[stripRes.format],
        });
        setAttribution(computeSourceAttribution(mScan, null));
        setOutputBlob(outBlob);
        setOutputUrl(URL.createObjectURL(outBlob));
        setOutputFilename(
          `${baseName}-vyra-lossless.${extensionByFormat[stripRes.format]}`
        );
        return;
      }

      // Pixel-processing path: decode, scan, process in a worker, re-encode.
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
      setOutputFilename(useStrongMode ? 'vyra-clean-strong.jpg' : 'vyra-clean.png');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Processing failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    e.target.value = '';
    if (selected) {
      processFileAutomatically(selected, { lossless: losslessMode, strong: strongMode });
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      processFileAutomatically(dropped, { lossless: losslessMode, strong: strongMode });
    }
  };

  const handleSample = async (sample: (typeof SAMPLES)[number]) => {
    try {
      setError(null);
      const response = await fetch(sample.path);
      if (!response.ok) throw new Error('Sample image could not be loaded.');
      const blob = await response.blob();
      const sampleFile = new File([blob], sample.name, { type: blob.type });
      processFileAutomatically(sampleFile, { lossless: losslessMode, strong: strongMode });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sample image could not be loaded.');
    }
  };

  const handleReset = () => {
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    setFile(null);
    setOriginalUrl(null);
    setOutputUrl(null);
    setOutputBlob(null);
    setAttribution(null);
    setMetaScanResult(null);
    setMetaResult(null);
    setPixelResult(null);
    setError(null);
  };

  const handleSelectMode = (lossless: boolean) => {
    setLosslessMode(lossless);
    if (file) {
      processFileAutomatically(file, { lossless, strong: strongMode });
    }
  };

  const handleToggleStrong = (checked: boolean) => {
    setStrongMode(checked);
    if (file) {
      processFileAutomatically(file, { lossless: losslessMode, strong: checked });
    }
  };

  const hasResult = metaResult !== null && !processing;

  return (
    <div className="min-h-screen bg-[#101114] text-[#F5F5F7] flex flex-col">
      {/* Header */}
      <header className="border-b border-[#30313A] bg-[#101114]/85 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-4">
          <VyraLogo />
          <nav className="hidden md:flex items-center gap-7 text-sm text-[#92939D]">
            <a href="#tool" className="hover:text-[#F5F5F7] transition-colors">Tool</a>
            <a href="#how" className="hover:text-[#F5F5F7] transition-colors">How it works</a>
            <a href="#evidence" className="hover:text-[#F5F5F7] transition-colors">Evidence</a>
            <a href="#faq" className="hover:text-[#F5F5F7] transition-colors">FAQ</a>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#202228] border border-[#30313A] px-3 py-1 text-xs font-medium text-[#B6A5FF]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#3DDC97]" />
              100% in your browser
            </span>
            <a
              href="#tool"
              className="px-4 py-2 rounded-xl bg-[#8B72FF] hover:bg-[#B6A5FF] hover:text-[#101114] text-sm font-medium transition-all"
            >
              Check an image
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 opacity-60"
            style={{
              background:
                'radial-gradient(720px 360px at 50% -80px, rgba(139,114,255,0.28), transparent 65%), radial-gradient(520px 300px at 85% 10%, rgba(61,220,151,0.10), transparent 60%)',
            }}
          />
          <div className="relative max-w-6xl mx-auto px-5 md:px-8 pt-14 md:pt-20 pb-10 text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#8B72FF]/40 bg-[#8B72FF]/10 px-3.5 py-1.5 text-xs font-medium text-[#B6A5FF]">
              <ShieldIcon className="h-3.5 w-3.5" />
              Metadata evidence, without touching a pixel
            </span>
            <h1 className="mt-6 text-4xl md:text-6xl font-semibold tracking-tight leading-[1.05]">
              See what your image
              <span className="block bg-gradient-to-r from-[#B6A5FF] via-[#8B72FF] to-[#3DDC97] bg-clip-text text-transparent">
                is carrying.
              </span>
            </h1>
            <p className="mt-5 text-base md:text-lg text-[#92939D] max-w-2xl mx-auto leading-relaxed">
              Upload an image to inspect its AI metadata, C2PA credentials, and EXIF
              evidence, then download a cleaned copy with the exact same pixels,
              verified by hash.
            </p>
          </div>
        </section>

        {/* Workspace */}
        <section id="tool" className="max-w-6xl mx-auto px-5 md:px-8 pb-6 scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* Left: upload panel */}
            <div className="rounded-3xl border border-[#30313A] bg-[#191B20] p-5 md:p-7 flex flex-col">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold tracking-wide text-[#F5F5F7]">
                  <span className="text-[#8B72FF]">01</span>
                  <span className="mx-2 text-[#30313A]">/</span>
                  Your image
                </h2>
                <span className="text-xs text-[#92939D]">JPEG · PNG · WebP · up to 25 MB</span>
              </div>

              {/* Mode segmented control */}
              <div
                className="mt-5 grid grid-cols-2 rounded-2xl border border-[#30313A] bg-[#101114] p-1.5 gap-1.5"
                role="radiogroup"
                aria-label="Processing mode"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={losslessMode}
                  onClick={() => handleSelectMode(true)}
                  className={`rounded-xl px-3 py-2.5 text-left transition-all ${
                    losslessMode
                      ? 'bg-[#8B72FF] text-[#101114]'
                      : 'text-[#92939D] hover:text-[#F5F5F7]'
                  }`}
                >
                  <span className="block text-sm font-semibold">Lossless exact-pixel</span>
                  <span className={`block text-[11px] mt-0.5 ${losslessMode ? 'text-[#101114]/75' : 'text-[#92939D]'}`}>
                    Metadata only, pixels unchanged
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!losslessMode}
                  onClick={() => handleSelectMode(false)}
                  className={`rounded-xl px-3 py-2.5 text-left transition-all ${
                    !losslessMode
                      ? 'bg-[#8B72FF] text-[#101114]'
                      : 'text-[#92939D] hover:text-[#F5F5F7]'
                  }`}
                >
                  <span className="block text-sm font-semibold">Pixel processing</span>
                  <span className={`block text-[11px] mt-0.5 ${!losslessMode ? 'text-[#101114]/75' : 'text-[#92939D]'}`}>
                    Re-encodes, not exact-pixel
                  </span>
                </button>
              </div>

              {/* Drop zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-5 flex-1 rounded-3xl border-2 border-dashed px-6 py-12 text-center cursor-pointer transition-all ${
                  isDraggingOver
                    ? 'border-[#8B72FF] bg-[#8B72FF]/10'
                    : 'border-[#30313A] bg-[#101114]/60 hover:border-[#8B72FF]/60'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <div className="flex flex-col items-center gap-3">
                  <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#8B72FF]/15 text-[#B6A5FF]">
                    <UploadIcon />
                  </span>
                  <div className="text-base font-medium">
                    {processing
                      ? 'Reading your image locally...'
                      : file
                        ? file.name
                        : 'Drag and drop, or click to upload'}
                  </div>
                  <div className="text-xs text-[#92939D] max-w-xs leading-relaxed">
                    {losslessMode
                      ? 'The cleaned copy keeps the original format and every pixel. Verification runs before download.'
                      : 'This mode decodes and re-encodes the image, so output pixels will differ from the original.'}
                  </div>
                  <span className="mt-2 inline-block px-5 py-2.5 rounded-xl bg-[#8B72FF] hover:bg-[#B6A5FF] hover:text-[#101114] font-medium text-sm transition-all">
                    {file ? 'Choose a different image' : 'Upload image'}
                  </span>
                </div>
              </div>

              {/* Samples */}
              <div className="mt-6">
                <div className="text-xs font-medium text-[#92939D]">No file handy? Try a sample:</div>
                <div className="mt-3 grid grid-cols-3 gap-3">
                  {SAMPLES.map((sample) => (
                    <button
                      key={sample.path}
                      type="button"
                      onClick={() => handleSample(sample)}
                      className="group text-left rounded-2xl border border-[#30313A] bg-[#101114]/60 p-2 hover:border-[#8B72FF]/70 transition-all"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sample.path}
                        alt={sample.label}
                        className="h-16 w-full rounded-xl object-cover"
                      />
                      <span className="block mt-2 text-xs font-medium text-[#F5F5F7] group-hover:text-[#B6A5FF] transition-colors">
                        {sample.label}
                      </span>
                      <span className="block text-[11px] text-[#92939D]">{sample.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <p className="mt-6 flex items-start gap-2 text-xs text-[#92939D] leading-relaxed">
                <ShieldIcon className="h-4 w-4 shrink-0 text-[#3DDC97]" />
                Nothing is uploaded. Scanning, cleaning, and verification happen on your
                device, and closing the tab discards the file.
              </p>
            </div>

            {/* Right: result panel */}
            <div className="rounded-3xl border border-[#30313A] bg-[#191B20] p-5 md:p-7 flex flex-col">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold tracking-wide text-[#F5F5F7]">
                  <span className="text-[#8B72FF]">02</span>
                  <span className="mx-2 text-[#30313A]">/</span>
                  Evidence and result
                </h2>
                {hasResult && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs font-medium text-[#92939D] hover:text-[#F5F5F7] transition-colors"
                  >
                    Check another image
                  </button>
                )}
              </div>

              {error && (
                <div className="mt-5 rounded-2xl bg-red-950/40 border border-red-800/60 p-4 text-sm text-red-300">
                  {error}
                </div>
              )}

              {!hasResult && !error && (
                <div className="mt-5 flex-1 rounded-3xl border border-[#30313A] bg-[#101114]/60 px-6 py-12 flex flex-col items-center justify-center text-center">
                  <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#8B72FF]/12 text-[#B6A5FF]">
                    <ScanIcon />
                  </span>
                  <div className="mt-5 text-base font-medium">
                    {processing ? 'Scanning the file container...' : 'Your evidence report will appear here'}
                  </div>
                  <p className="mt-2 text-sm text-[#92939D] max-w-sm leading-relaxed">
                    Drop a file on the left, or pick a sample image to see a full report
                    in seconds.
                  </p>
                  <ul className="mt-6 space-y-2 text-left text-sm text-[#92939D]">
                    {[
                      'AI status and attributed source',
                      'Every metadata finding, listed plainly',
                      'Exact-pixel hash verification',
                      'Before and after preview with download',
                    ].map((item) => (
                      <li key={item} className="flex items-center gap-2.5">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#3DDC97]/15 text-[#3DDC97]">
                          <CheckIcon className="h-3 w-3" />
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {hasResult && metaResult && (
                <div className="mt-5 space-y-5 text-sm">
                  {attribution && (
                    <div className="rounded-2xl border border-[#8B72FF]/35 bg-[#8B72FF]/10 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#92939D]">AI status</span>
                        <span className="font-semibold text-[#B6A5FF]">{attribution.aiStatus}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#92939D]">Attributed source</span>
                        <span className="font-medium">{attribution.likelySource}</span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-[#92939D]">Found in metadata, before removal</div>
                    {metaScanResult && metaScanResult.findings.length > 0 ? (
                      <ul className="space-y-1.5">
                        {metaScanResult.findings.map((f) => (
                          <li
                            key={f.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#101114]/70 border border-[#30313A] rounded-xl px-3 py-2.5"
                          >
                            <span>
                              {f.label}
                              {f.attributedAi !== 'Unknown AI' ? `: ${f.attributedAi}` : ''}
                            </span>
                            <span className="rounded-full bg-[#3DDC97]/15 text-[#3DDC97] px-2 py-0.5 font-medium">
                              Removed
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-xs text-[#92939D] rounded-xl border border-[#30313A] bg-[#101114]/70 px-3 py-2.5">
                        No AI metadata traces found in this file. That is evidence, not
                        proof of origin.
                      </div>
                    )}
                  </div>

                  {losslessMode && (
                    <div className="rounded-2xl border border-[#3DDC97]/35 bg-[#3DDC97]/8 p-4 space-y-2">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl font-semibold text-[#3DDC97]">0</span>
                        <span className="text-sm leading-snug">
                          pixel difference
                          <span className="block text-xs text-[#92939D]">
                            {metaResult.pixelDataIdentical
                              ? 'Verified. Pixel data is byte-identical to the original.'
                              : 'Verification failed. No download was created.'}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[#92939D]">
                        Format preserved: {metaResult.format.toUpperCase()} ·{' '}
                        {(metaResult.originalSize / 1024).toFixed(1)} KB to{' '}
                        {(metaResult.cleanedSize / 1024).toFixed(1)} KB
                        {metaResult.orientationPreserved !== null &&
                          metaResult.orientationPreserved !== 1 &&
                          ` · EXIF orientation ${metaResult.orientationPreserved} kept for correct rotation`}
                      </p>
                      <p className="text-[11px] font-mono break-all text-[#92939D]">
                        SHA-256 {metaResult.pixelHashAfter}
                      </p>
                    </div>
                  )}

                  {pixelResult && (
                    <div className="rounded-2xl border border-[#30313A] bg-[#101114]/70 p-4 space-y-1.5">
                      <p>
                        <span className="text-[#92939D]">Pixel processing: </span>
                        re-encoded output, PSNR {pixelResult.psnrDb.toFixed(1)} dB · SSIM{' '}
                        {pixelResult.ssim.toFixed(4)}
                      </p>
                      <p className="text-xs text-[#92939D]">
                        This mode changes pixels by design. Use lossless mode when the
                        image must stay exact.
                      </p>
                    </div>
                  )}

                  {originalUrl && outputUrl && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[#92939D]">Before</div>
                        <div className="rounded-2xl overflow-hidden border border-[#30313A] bg-[#101114]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={originalUrl} alt="Original uploaded image" className="w-full h-36 object-contain" />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[#B6A5FF]">
                          After{losslessMode ? ' (exact pixels)' : ''}
                        </div>
                        <div className="rounded-2xl overflow-hidden border border-[#8B72FF]/50 bg-[#101114]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={outputUrl} alt="Cleaned output image" className="w-full h-36 object-contain" />
                        </div>
                      </div>
                    </div>
                  )}

                  {outputUrl && outputBlob && (
                    <a
                      href={outputUrl}
                      download={outputFilename}
                      className="flex items-center justify-center w-full px-6 py-3.5 rounded-2xl bg-[#8B72FF] hover:bg-[#B6A5FF] hover:text-[#101114] font-medium text-sm transition-all"
                    >
                      {losslessMode ? 'Download lossless image' : 'Download processed image'} (
                      {(outputBlob.size / 1024).toFixed(1)} KB)
                    </a>
                  )}

                  <details className="text-xs text-[#92939D]">
                    <summary className="cursor-pointer hover:text-[#F5F5F7] font-medium py-1">
                      Technical details
                    </summary>
                    <div className="mt-3 rounded-2xl bg-[#101114]/70 border border-[#30313A] p-4 space-y-3">
                      <div className="font-mono space-y-1.5 break-all">
                        <div>Container format: {metaResult.format.toUpperCase()}</div>
                        <div>
                          Removed segments:{' '}
                          {metaResult.removedSegments.length > 0
                            ? metaResult.removedSegments.join(', ')
                            : 'None'}
                        </div>
                        <div>Pixel hash before: {metaResult.pixelHashBefore}</div>
                        <div>Pixel hash after: {metaResult.pixelHashAfter}</div>
                        {pixelResult && (
                          <div>
                            Carrier phase coherence: {pixelResult.phaseCoherenceBefore.toFixed(3)}{' '}
                            to {pixelResult.phaseCoherenceAfter.toFixed(3)} (
                            {pixelResult.coherenceDropPercent.toFixed(1)}% drop)
                          </div>
                        )}
                      </div>
                      {!losslessMode && (
                        <label className="flex items-center gap-2.5 text-[#F5F5F7] cursor-pointer pt-2 border-t border-[#30313A]">
                          <input
                            type="checkbox"
                            checked={strongMode}
                            onChange={(e) => handleToggleStrong(e.target.checked)}
                            className="accent-[#8B72FF]"
                          />
                          <span>Strong mode (elastic warp + JPEG 90 recompression)</span>
                        </label>
                      )}
                    </div>
                  </details>
                </div>
              )}
            </div>
          </div>

          {/* Honest trust strip */}
          <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { value: '0', label: 'Pixel difference in lossless mode' },
              { value: '100%', label: 'Processed in your browser' },
              { value: '3', label: 'Formats kept native: JPEG, PNG, WebP' },
              { value: 'SHA-256', label: 'Hash check before every download' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-3xl border border-[#30313A] bg-[#191B20] px-5 py-5 text-center">
                <div className="text-2xl md:text-3xl font-semibold text-[#B6A5FF]">{stat.value}</div>
                <div className="mt-1 text-xs text-[#92939D] leading-relaxed">{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20 scroll-mt-24">
          <div className="max-w-2xl">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">How VYRA works</h2>
            <p className="mt-3 text-[#92939D] leading-relaxed">
              Three steps, all on your device. The goal is a report you can trust and a
              cleaned file that looks exactly like the one you brought in.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((step, index) => (
              <div key={step.title} className="rounded-3xl border border-[#30313A] bg-[#191B20] p-6">
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#8B72FF]/15 text-[#B6A5FF] font-semibold">
                    {index + 1}
                  </span>
                  <span className="flex gap-1" aria-hidden="true">
                    {[0, 1, 2].map((dot) => (
                      <span
                        key={dot}
                        className={`h-1.5 w-6 rounded-full ${dot <= index ? 'bg-[#8B72FF]' : 'bg-[#30313A]'}`}
                      />
                    ))}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm text-[#92939D] leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Evidence features */}
        <section id="evidence" className="border-y border-[#30313A] bg-[#14151A] scroll-mt-24">
          <div className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20">
            <div className="max-w-2xl">
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">
                Evidence first, claims second
              </h2>
              <p className="mt-3 text-[#92939D] leading-relaxed">
                VYRA separates what a file actually contains from what it might mean,
                and shows its working either way.
              </p>
            </div>
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURES.map((feature) => (
                <div key={feature.title} className="rounded-3xl border border-[#30313A] bg-[#191B20] p-6">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3DDC97]/12 text-[#3DDC97]">
                    <CheckIcon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-semibold">{feature.title}</h3>
                  <p className="mt-2 text-sm text-[#92939D] leading-relaxed">{feature.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Use cases */}
        <section className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20">
          <div className="max-w-2xl">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">
              When an image check matters
            </h2>
            <p className="mt-3 text-[#92939D] leading-relaxed">
              Anywhere an image is about to be published, sold, delivered, or shared,
              its hidden metadata goes with it. VYRA lets you look first.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {USE_CASES.map((useCase, index) => (
              <div
                key={useCase.title}
                className="rounded-3xl border border-[#30313A] bg-gradient-to-b from-[#1D1F26] to-[#191B20] p-6"
              >
                <div className="text-xs font-mono text-[#8B72FF]">
                  {String(index + 1).padStart(2, '0')}
                </div>
                <h3 className="mt-3 font-semibold">{useCase.title}</h3>
                <p className="mt-2 text-sm text-[#92939D] leading-relaxed">{useCase.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-[#30313A] bg-[#14151A] scroll-mt-24">
          <div className="max-w-4xl mx-auto px-5 md:px-8 py-16 md:py-20">
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight text-center">
              Questions, answered plainly
            </h2>
            <div className="mt-10 space-y-3">
              {FAQS.map((faq) => (
                <details
                  key={faq.q}
                  className="group rounded-2xl border border-[#30313A] bg-[#191B20] px-5 py-4"
                >
                  <summary className="cursor-pointer list-none font-medium flex items-center justify-between gap-4">
                    {faq.q}
                    <span className="text-[#8B72FF] text-lg leading-none group-open:rotate-45 transition-transform">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm text-[#92939D] leading-relaxed">{faq.a}</p>
                </details>
              ))}
            </div>

            <div className="mt-12 rounded-3xl border border-[#8B72FF]/40 bg-gradient-to-r from-[#8B72FF]/20 via-[#191B20] to-[#3DDC97]/15 p-8 text-center">
              <h3 className="text-2xl font-semibold tracking-tight">
                Your next image is carrying something. Look before you share it.
              </h3>
              <a
                href="#tool"
                className="mt-5 inline-block px-6 py-3 rounded-2xl bg-[#8B72FF] hover:bg-[#B6A5FF] hover:text-[#101114] font-medium text-sm transition-all"
              >
                Check an image now
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#30313A]">
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <VyraLogo />
          <p className="text-xs text-[#92939D] text-center">
            VYRA runs entirely in your browser. No uploads, no accounts, no tracking of
            your files.
          </p>
        </div>
      </footer>
    </div>
  );
}
