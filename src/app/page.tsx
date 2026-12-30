'use client';

import React, { useEffect, useRef, useState } from 'react';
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
    hint: 'EXIF software tag',
  },
  {
    name: 'sample-prompt.png',
    path: '/samples/sample-prompt.png',
    label: 'PNG prompt data',
    hint: 'Generation parameters',
  },
  {
    name: 'sample-clean.webp',
    path: '/samples/sample-clean.webp',
    label: 'Clean WebP',
    hint: 'No metadata',
  },
];

const STEPS = [
  {
    title: 'Upload image',
    body: 'JPEG, PNG, or WebP up to 25 MB.',
  },
  {
    title: 'Review findings',
    body: 'AI tags, C2PA, EXIF, and generation parameters, listed as found.',
  },
  {
    title: 'Download cleaned copy',
    body: 'Metadata removed. Pixel hash verified before download.',
  },
];

const FEATURES = [
  {
    title: 'Metadata scan',
    body: 'EXIF, XMP, PNG text, and WebP metadata read directly from the file container.',
  },
  {
    title: 'C2PA and XMP',
    body: 'Content credentials and source data listed when present.',
  },
  {
    title: 'Orientation preserved',
    body: 'EXIF is removed. The orientation value is kept so the image does not rotate.',
  },
  {
    title: 'Hash verified',
    body: 'Lossless output is checked with SHA-256. If pixel data changed, no download is created.',
  },
];

const USE_CASES = [
  {
    title: 'Client delivery',
    body: 'Remove generation tags and prompt data before sending final files.',
  },
  {
    title: 'Marketplace listings',
    body: 'Check product images for AI and provenance metadata before publishing.',
  },
  {
    title: 'Editorial review',
    body: 'Inspect contributor images for metadata evidence before approval.',
  },
];

const FAQS = [
  {
    q: 'What metadata does VYRA find?',
    a: 'EXIF, XMP, C2PA credentials, PNG text chunks, WebP metadata, and known AI software or generation-parameter patterns.',
  },
  {
    q: 'How does lossless removal work?',
    a: 'Metadata sits in container segments around the compressed pixel data. VYRA removes those segments, copies the pixel data unchanged, and verifies it with SHA-256.',
  },
  {
    q: 'Does it remove invisible watermarks?',
    a: 'No. Lossless mode does not change pixels, so anything embedded in them stays.',
  },
  {
    q: 'Does no metadata mean the image is human-made?',
    a: 'No. Many tools embed no metadata, and it can be lost when an image is re-saved.',
  },
  {
    q: 'Are images uploaded?',
    a: 'No. Processing runs locally in your browser.',
  },
  {
    q: 'What formats are supported?',
    a: 'JPEG, PNG, and WebP up to 25 MB. Output keeps the original format.',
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

  // Lossless mode is the default: container metadata only,
  // no decode and no re-encode, so the pixels stay byte-identical.
  const [losslessMode, setLosslessMode] = useState(true);
  const [strongMode, setStrongMode] = useState(false);
  const [pixelResult, setPixelResult] = useState<SynthIdPipelineResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);

  // Background gradient follows the cursor with a soft lag.
  // Transform only, CSS variables, no React state per frame.
  useEffect(() => {
    const glow = glowRef.current;
    if (!glow) return;
    if (
      window.matchMedia('(hover: none), (pointer: coarse)').matches ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 3;
    let violetX = targetX;
    let violetY = targetY;
    let cyanX = targetX;
    let cyanY = targetY;
    let raf = 0;
    let running = false;

    const tick = () => {
      violetX += (targetX - violetX) * 0.08;
      violetY += (targetY - violetY) * 0.08;
      cyanX += (targetX - cyanX) * 0.04;
      cyanY += (targetY - cyanY) * 0.04;
      glow.style.setProperty('--gx', `${violetX}px`);
      glow.style.setProperty('--gy', `${violetY}px`);
      glow.style.setProperty('--cx', `${cyanX}px`);
      glow.style.setProperty('--cy', `${cyanY}px`);
      const settled =
        Math.abs(targetX - cyanX) < 0.5 && Math.abs(targetY - cyanY) < 0.5;
      if (settled) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    const start = () => {
      if (!running && !document.hidden) {
        running = true;
        raf = requestAnimationFrame(tick);
      }
    };
    const onMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      start();
    };
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        running = false;
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    start();
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVisibility);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Scroll-reveal for marketing sections and cards.
  useEffect(() => {
    const elements = document.querySelectorAll<HTMLElement>(
      '[data-reveal]:not(.is-visible)'
    );
    if (!('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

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

      const stripRes = await stripContainerMetadata(buf, { removeAllMetadata: mode.lossless });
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
    <div className="vyra-page-bg min-h-screen text-[#F5F5F7] flex flex-col">
      <div ref={glowRef} className="vyra-mouse-glow" aria-hidden="true">
        <div className="vyra-glow-blob vyra-glow-violet" />
        <div className="vyra-glow-blob vyra-glow-cyan" />
      </div>
      {/* Header */}
      <header className="vyra-header-in sticky top-0 z-20 border-b border-[#30313A] bg-[#191B20]/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-4">
          <VyraLogo />
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A7AAB6]">
            <a href="#tool" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">Tool</a>
            <a href="#how" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">How it works</a>
            <a href="#evidence" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">Evidence</a>
            <a href="#faq" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">FAQ</a>
          </nav>
          <div className="flex items-center gap-3">
            <a
              href="#tool"
              className="vyra-neon px-4 py-2 rounded-xl text-sm font-medium transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0"
            >
              Check image
            </a>
          </div>
        </div>
        <span className="vyra-header-line" aria-hidden="true" />
      </header>

      <main className="relative z-10 flex-1 w-full">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 opacity-60"
            style={{
              background:
                'radial-gradient(760px 380px at 18% -60px, rgba(56,189,248,0.35), transparent 65%), radial-gradient(680px 360px at 82% -40px, rgba(37,99,235,0.28), transparent 65%), radial-gradient(520px 320px at 55% 30%, rgba(139,114,255,0.10), transparent 60%)',
            }}
          />
          <div className="relative max-w-6xl mx-auto px-5 md:px-8 pt-10 md:pt-14 pb-8 text-center">
            <span className="vyra-fade-up inline-flex items-center gap-2 rounded-full border border-[#8B72FF]/40 bg-[#8B72FF]/10 px-3.5 py-1.5 text-xs font-medium text-[#B6A5FF]">
              <ShieldIcon className="h-3.5 w-3.5" />
              Lossless metadata removal
            </span>
            <h1 className="vyra-fade-up mt-6 text-4xl md:text-6xl font-semibold tracking-tight leading-[1.05]" style={{ animationDelay: '90ms' }}>
              Remove image metadata.
              <span className="block bg-gradient-to-r from-[#B6A5FF] via-[#8B72FF] to-[#22D3EE] bg-clip-text text-transparent">
                Keep every pixel.
              </span>
            </h1>
            <p className="vyra-fade-up mt-5 text-base md:text-lg text-[#A7AAB6] max-w-2xl mx-auto leading-relaxed" style={{ animationDelay: '180ms' }}>
              Upload a JPEG, PNG, or WebP. VYRA shows the AI tags, C2PA, and EXIF
              inside, removes them, and verifies the pixels did not change.
            </p>
          </div>
        </section>

        {/* Workspace */}
        <section id="tool" className="max-w-6xl mx-auto px-5 md:px-8 pb-6 scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* Left: upload panel */}
            <div className="vyra-fade-up rounded-3xl border border-[#30313A] bg-[#191B20]/95 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.7)] p-5 md:p-7 flex flex-col" style={{ animationDelay: '240ms' }}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold tracking-wide text-[#F5F5F7]">
                  <span className="text-[#8B72FF]">01</span>
                  <span className="mx-2 text-[#30313A]">/</span>
                  Upload
                </h2>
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
                      ? 'bg-[#6547E8] text-white shadow-lg shadow-[#6547E8]/30'
                      : 'text-[#A7AAB6] hover:text-[#F5F5F7]'
                  }`}
                >
                  <span className="block text-sm font-semibold">Lossless exact-pixel</span>
                  <span className={`block text-xs mt-0.5 ${losslessMode ? 'text-white/85' : 'text-[#A7AAB6]'}`}>
                    Metadata only
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!losslessMode}
                  onClick={() => handleSelectMode(false)}
                  className={`rounded-xl px-3 py-2.5 text-left transition-all ${
                    !losslessMode
                      ? 'bg-[#6547E8] text-white shadow-lg shadow-[#6547E8]/30'
                      : 'text-[#A7AAB6] hover:text-[#F5F5F7]'
                  }`}
                >
                  <span className="block text-sm font-semibold">Pixel processing</span>
                  <span className={`block text-xs mt-0.5 ${!losslessMode ? 'text-white/85' : 'text-[#A7AAB6]'}`}>
                    Re-encodes image
                  </span>
                </button>
              </div>

              {/* Drop zone */}
              <div
                role="button"
                tabIndex={0}
                aria-label="Upload image"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`mt-5 flex-1 rounded-3xl border-2 border-dashed px-6 py-9 text-center cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#8B72FF]/10 ${
                  isDraggingOver
                    ? 'vyra-dragging border-[#8B72FF] bg-[#8B72FF]/10 scale-[1.01]'
                    : 'border-[#6B7085] bg-[#101114]/60 hover:border-[#8B72FF]'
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
                    {file ? file.name : 'Drop image here'}
                  </div>
                  <div className="text-xs text-[#A7AAB6] max-w-xs leading-relaxed">
                    {losslessMode
                      ? 'JPEG, PNG, or WebP up to 25 MB'
                      : 'Output will be re-encoded. Pixels will change.'}
                  </div>
                  <span className="vyra-neon mt-2 inline-block px-5 py-2.5 rounded-xl font-medium text-sm transition-all duration-300">
                    {file ? 'Replace image' : 'Upload image'}
                  </span>
                </div>
              </div>

              {/* Samples */}
              <div className="mt-6">
                <div className="text-xs font-medium text-[#A7AAB6]">Try a sample</div>
                <div className="mt-3 grid grid-cols-3 gap-3">
                  {SAMPLES.map((sample) => (
                    <button
                      key={sample.path}
                      type="button"
                      onClick={() => handleSample(sample)}
                      className="group text-left rounded-2xl border border-[#30313A] bg-[#101114]/60 p-2 hover:border-[#8B72FF]/70 hover:-translate-y-1 hover:shadow-lg hover:shadow-[#8B72FF]/10 transition-all duration-300"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sample.path}
                        alt={sample.label}
                        className="h-16 w-full rounded-xl object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      <span className="block mt-2 text-xs font-medium text-[#F5F5F7] group-hover:text-[#B6A5FF] transition-colors">
                        {sample.label}
                      </span>
                      <span className="block text-xs text-[#A7AAB6]">{sample.hint}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: result panel */}
            <div className="vyra-fade-up rounded-3xl border border-[#30313A] bg-[#191B20]/95 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.7)] p-5 md:p-7 flex flex-col" style={{ animationDelay: '330ms' }}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold tracking-wide text-[#F5F5F7]">
                  <span className="text-[#8B72FF]">02</span>
                  <span className="mx-2 text-[#30313A]">/</span>
                  Result
                </h2>
                {hasResult && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs font-medium text-[#A7AAB6] hover:text-[#F5F5F7] transition-colors"
                  >
                    New image
                  </button>
                )}
              </div>

              {error && (
                <div className="vyra-pop mt-5 rounded-2xl bg-red-950/40 border border-red-800/60 p-4 text-sm text-[#FFA4A4]">
                  {error}
                </div>
              )}

              {!hasResult && !error && (
                <div className="relative overflow-hidden mt-5 flex-1 rounded-3xl border border-[#30313A] bg-[#101114]/60 px-6 py-12 flex flex-col items-center justify-center text-center">
                  {processing && <span className="vyra-scan-line" aria-hidden="true" />}
                  <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#8B72FF]/12 text-[#B6A5FF]">
                    <ScanIcon />
                  </span>
                  <div className="mt-5 text-base font-medium">
                    {processing ? 'Scanning...' : 'No result yet'}
                  </div>
                  <p className="mt-2 text-sm text-[#A7AAB6] max-w-sm leading-relaxed">
                    Upload an image or choose a sample.
                  </p>
                </div>
              )}

              {hasResult && metaResult && (
                <div className="vyra-fade-up mt-5 space-y-5 text-sm">
                  {attribution && (
                    <div className="rounded-2xl border border-[#8B72FF]/35 bg-[#8B72FF]/10 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#A7AAB6]">AI status</span>
                        <span className="font-semibold text-[#B6A5FF]">{attribution.aiStatus}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#A7AAB6]">Source</span>
                        <span className="font-medium">{attribution.likelySource}</span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-[#A7AAB6]">Metadata found</div>
                    {metaScanResult && metaScanResult.findings.length > 0 ? (
                      <ul className="space-y-1.5">
                        {metaScanResult.findings.map((f, index) => (
                          <li
                            key={f.id}
                            className="vyra-fade-up flex flex-wrap items-center justify-between gap-2 text-xs bg-[#101114]/70 border border-[#30313A] rounded-xl px-3 py-2.5"
                            style={{ animationDelay: `${Math.min(index * 50, 300)}ms` }}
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
                      <div className="text-xs text-[#A7AAB6] rounded-xl border border-[#30313A] bg-[#101114]/70 px-3 py-2.5">
                        No metadata found.
                      </div>
                    )}
                  </div>

                  {losslessMode && (
                    <div className="vyra-pop rounded-2xl border border-[#3DDC97]/35 bg-[#3DDC97]/8 p-4 space-y-2" style={{ animationDelay: '120ms' }}>
                      <div className="flex items-center gap-3">
                        <span className="text-3xl font-semibold text-[#3DDC97]">0</span>
                        <span className="text-sm leading-snug">
                          pixels changed
                          <span className="block text-xs text-[#A7AAB6]">
                            {metaResult.pixelDataIdentical
                              ? 'SHA-256 verified. Pixel data is identical to the original.'
                              : 'Verification failed. No download was created.'}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[#A7AAB6]">
                        Format: {metaResult.format.toUpperCase()} ·{' '}
                        {(metaResult.originalSize / 1024).toFixed(1)} KB to{' '}
                        {(metaResult.cleanedSize / 1024).toFixed(1)} KB
                        {metaResult.orientationPreserved !== null &&
                          metaResult.orientationPreserved !== 1 &&
                          ` · Orientation preserved (${metaResult.orientationPreserved})`}
                      </p>
                      <p className="text-xs font-mono break-all text-[#A7AAB6]">
                        SHA-256: {metaResult.pixelHashAfter}
                      </p>
                    </div>
                  )}

                  {pixelResult && (
                    <div className="rounded-2xl border border-[#30313A] bg-[#101114]/70 p-4 space-y-1.5">
                      <p>
                        <span className="text-[#A7AAB6]">Pixel processing: </span>
                        re-encoded output, PSNR {pixelResult.psnrDb.toFixed(1)} dB · SSIM{' '}
                        {pixelResult.ssim.toFixed(4)}
                      </p>
                      <p className="text-xs text-[#A7AAB6]">
                        This mode re-encodes the image. Use Lossless to keep pixels unchanged.
                      </p>
                    </div>
                  )}

                  {originalUrl && outputUrl && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[#A7AAB6]">Before</div>
                        <div className="rounded-2xl overflow-hidden border border-[#30313A] bg-[#101114]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={originalUrl} alt="Original uploaded image" className="vyra-fade-up w-full h-36 object-contain" />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[#B6A5FF]">
                          After
                        </div>
                        <div className="rounded-2xl overflow-hidden border border-[#8B72FF]/50 bg-[#101114]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={outputUrl} alt="Cleaned output image" className="vyra-fade-up w-full h-36 object-contain" style={{ animationDelay: '90ms' }} />
                        </div>
                      </div>
                    </div>
                  )}

                  {outputUrl && outputBlob && (
                    <a
                      href={outputUrl}
                      download={outputFilename}
                      className="vyra-neon flex items-center justify-center w-full px-6 py-3.5 rounded-2xl font-medium text-sm transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0"
                    >
                      {losslessMode ? 'Download cleaned image' : 'Download processed image'} (
                      {(outputBlob.size / 1024).toFixed(1)} KB)
                    </a>
                  )}

                  <details className="text-xs text-[#A7AAB6]">
                    <summary className="cursor-pointer hover:text-[#F5F5F7] font-medium py-1">
                      Technical details
                    </summary>
                    <div className="mt-3 rounded-2xl bg-[#101114]/70 border border-[#30313A] p-4 space-y-3">
                      <div className="font-mono space-y-1.5 break-all">
                        <div>Container format: {metaResult.format.toUpperCase()}</div>
                        <div>
                          Segments removed:{' '}
                          {metaResult.removedSegments.length > 0
                            ? metaResult.removedSegments.join(', ')
                            : 'None'}
                        </div>
                        <div>Hash before: {metaResult.pixelHashBefore}</div>
                        <div>Hash after: {metaResult.pixelHashAfter}</div>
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
                          <span>Strong mode (warp + JPEG 90)</span>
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
              { value: '25 MB', label: 'Max file size' },
              { value: '3', label: 'JPEG, PNG, WebP' },
              { value: 'SHA-256', label: 'Pixel verification' },
            ].map((stat, index) => (
              <div
                key={stat.label}
                data-reveal
                style={{ transitionDelay: `${index * 80}ms` }}
                className="rounded-2xl border border-[#30313A] bg-[#191B20] px-5 py-5 text-center"
              >
                <div className="text-2xl md:text-3xl font-semibold text-[#B6A5FF]">{stat.value}</div>
                <div className="mt-1 text-xs text-[#A7AAB6] leading-relaxed">{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20 scroll-mt-24">
          <div className="max-w-2xl" data-reveal>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">How it works</h2>
          </div>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((step, index) => (
              <div key={step.title} data-reveal style={{ transitionDelay: `${index * 90}ms` }} className="rounded-2xl border border-[#30313A] bg-[#191B20] p-6">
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
                <p className="mt-2 text-sm text-[#A7AAB6] leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Evidence features */}
        <section id="evidence" className="border-y border-[#30313A] bg-[#14151A] scroll-mt-24">
          <div className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20">
            <div className="max-w-2xl" data-reveal>
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">
                What VYRA checks
              </h2>
            </div>
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {FEATURES.map((feature, index) => (
                <div key={feature.title} data-reveal style={{ transitionDelay: `${(index % 3) * 80}ms` }} className="rounded-2xl border border-[#30313A] bg-[#191B20] p-6">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#3DDC97]/12 text-[#3DDC97]">
                    <CheckIcon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-semibold">{feature.title}</h3>
                  <p className="mt-2 text-sm text-[#A7AAB6] leading-relaxed">{feature.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Use cases */}
        <section className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20">
          <div className="max-w-2xl" data-reveal>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">
              Use cases
            </h2>
          </div>
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {USE_CASES.map((useCase, index) => (
              <div
                key={useCase.title}
                data-reveal
                style={{ transitionDelay: `${(index % 3) * 80}ms` }}
                className="rounded-2xl border border-[#30313A] bg-gradient-to-b from-[#202228] to-[#191B20] p-6"
              >
                <div className="text-xs font-mono text-[#8B72FF]">
                  {String(index + 1).padStart(2, '0')}
                </div>
                <h3 className="mt-3 font-semibold">{useCase.title}</h3>
                <p className="mt-2 text-sm text-[#A7AAB6] leading-relaxed">{useCase.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-[#30313A] bg-[#14151A] scroll-mt-24">
          <div className="max-w-4xl mx-auto px-5 md:px-8 py-16 md:py-20">
            <h2 data-reveal className="text-3xl md:text-4xl font-semibold tracking-tight text-center">
              FAQ
            </h2>
            <div className="mt-10 space-y-3">
              {FAQS.map((faq, index) => (
                <details
                  key={faq.q}
                  data-reveal
                  style={{ transitionDelay: `${index * 60}ms` }}
                  className="group rounded-2xl border border-[#30313A] bg-[#191B20] px-5 py-4 hover:border-[#8B72FF]/40"
                >
                  <summary className="cursor-pointer list-none font-medium flex items-center justify-between gap-4">
                    {faq.q}
                    <span className="text-[#8B72FF] text-lg leading-none group-open:rotate-45 transition-transform">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm text-[#A7AAB6] leading-relaxed">{faq.a}</p>
                </details>
              ))}
            </div>

            <div data-reveal className="mt-12 rounded-3xl border border-[#8B72FF]/40 bg-gradient-to-r from-[#8B72FF]/20 via-[#191B20] to-[#3DDC97]/15 p-8 text-center">
              <h3 className="text-2xl font-semibold tracking-tight">
                See what is in your image file.
              </h3>
              <a
                href="#tool"
                className="vyra-neon mt-5 inline-block px-6 py-3 rounded-2xl font-medium text-sm transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0"
              >
                Upload image
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[#30313A]">
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <VyraLogo />
          <nav className="flex items-center gap-6 text-sm text-[#A7AAB6]">
            <a href="#tool" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">Tool</a>
            <a href="#how" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">How it works</a>
            <a href="#evidence" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">Evidence</a>
            <a href="#faq" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">FAQ</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
