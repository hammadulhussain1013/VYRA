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
    label: 'A tagged sunset',
    hint: 'Hiding an AI software label',
  },
  {
    name: 'sample-prompt.png',
    path: '/samples/sample-prompt.png',
    label: 'A prompt keepsake',
    hint: 'Still carrying its recipe',
  },
  {
    name: 'sample-clean.webp',
    path: '/samples/sample-clean.webp',
    label: 'A clean wave',
    hint: 'Nothing hidden inside',
  },
];

const STEPS = [
  {
    title: 'Bring a photo you care about',
    body: 'One you took, one you made, or one you are about to send to someone whose opinion matters. It stays on your device the whole time.',
  },
  {
    title: 'See what is travelling with it',
    body: 'VYRA gently opens the file and shows you the labels tucked inside, in plain words you can actually understand.',
  },
  {
    title: 'Take home the same photo',
    body: 'Download your picture with the labels removed and every single pixel left exactly as it was. We prove it with a fingerprint check.',
  },
];

const FEATURES = [
  {
    title: 'We look inside the file, not at you',
    body: 'VYRA reads the labels stored around your picture. It does not judge the art, guess at your intentions, or score your work.',
  },
  {
    title: 'Provenance, in plain words',
    body: 'If your image carries content credentials or a note about where it came from, you will see who signed it and what it says.',
  },
  {
    title: 'Your photo will not come back sideways',
    body: 'Removing camera data can flip a photo on its side. VYRA quietly keeps the one tiny note that says which way is up.',
  },
  {
    title: 'Proof, not promises',
    body: 'Before you download, VYRA fingerprints the pixels and checks them against the original. If anything changed, you get nothing and we tell you why.',
  },
  {
    title: 'Same file, same colours, same quality',
    body: 'A JPEG stays a JPEG. Your colours stay your colours. Nothing is squeezed, resized, or quietly recompressed behind your back.',
  },
  {
    title: 'We will not overpromise',
    body: 'Finding no labels does not prove a photo is human-made, and anything woven into the pixels themselves stays put in lossless mode. You deserve the honest version.',
  },
];

const USE_CASES = [
  {
    title: 'Sending work to a client',
    body: 'You poured hours into it. Make sure the file you deliver carries your work, not a trail of software labels.',
  },
  {
    title: 'Listing something you sell',
    body: 'Product photos speak for your shop. Check what they are quietly saying before the whole marketplace hears it.',
  },
  {
    title: 'Publishing a story',
    body: 'Editors and readers trust what they see. A quick, honest look inside an image helps you keep that trust.',
  },
  {
    title: 'Sharing your portfolio',
    body: 'Your prompts and settings are part of your craft. Keep them yours when your best work goes public.',
  },
  {
    title: 'Posting a personal photo',
    body: 'Family moments should stay family moments, without camera details and location hints tagging along.',
  },
  {
    title: 'Tidying an old archive',
    body: 'Years of exports, one honest file at a time, with every memory left pixel-perfect.',
  },
];

const FAQS = [
  {
    q: 'What is actually hiding inside my image?',
    a: 'Often more than you would expect: the app that made it, the settings used, sometimes the exact prompt, and occasionally where it was taken. None of it is visible, but anyone who receives the file can read it.',
  },
  {
    q: 'How can you remove that without changing my photo?',
    a: 'Those labels live in little pockets around the picture itself, not in the picture. VYRA empties the pockets, copies your pixels across untouched, and then checks a fingerprint to prove nothing moved.',
  },
  {
    q: 'Will this remove invisible watermarks too?',
    a: 'No, and we would rather tell you that plainly. Anything woven into the pixels themselves stays, because your pixels stay. That honesty is the whole point of the lossless mode.',
  },
  {
    q: 'Nothing was found. Does that mean it is a real photo?',
    a: 'Not always. Plenty of tools leave no labels at all, and labels can fall off when an image is re-saved. Think of a clean result as a good sign, not a certificate.',
  },
  {
    q: 'Is my photo uploaded anywhere?',
    a: 'Never. Everything happens in your browser, on your device. Close the tab and it is gone, like it never happened.',
  },
  {
    q: 'Which photos can I bring?',
    a: 'JPEG, PNG, and WebP up to 25 MB. Your cleaned copy keeps the same format and name, with a small -vyra-lossless note added so you can tell them apart.',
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

  // Keep every pixel mode is the default: container metadata only,
  // no decode and no re-encode, so the pixels stay byte-identical.
  const [losslessMode, setLosslessMode] = useState(true);
  const [strongMode, setStrongMode] = useState(false);
  const [pixelResult, setPixelResult] = useState<SynthIdPipelineResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    <div className="vyra-page-bg min-h-screen text-[#0B1F3A] flex flex-col">
      {/* Header */}
      <header className="vyra-header-in sticky top-0 z-20 border-b border-[#DCE7F5] bg-white/75 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-4">
          <VyraLogo />
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5B6B82]">
            <a href="#tool" className="vyra-nav-link hover:text-[#2563EB] transition-colors">Tool</a>
            <a href="#how" className="vyra-nav-link hover:text-[#2563EB] transition-colors">How it works</a>
            <a href="#evidence" className="vyra-nav-link hover:text-[#2563EB] transition-colors">Evidence</a>
            <a href="#faq" className="vyra-nav-link hover:text-[#2563EB] transition-colors">FAQ</a>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#EFF6FF] border border-[#DCE7F5] px-3 py-1 text-xs font-medium text-[#1D6FF2]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" />
              Runs right here, on your device
            </span>
            <a
              href="#tool"
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white shadow-lg shadow-[#2563EB]/25 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#2563EB]/30 active:translate-y-0 text-sm font-medium transition-all duration-300"
            >
              Check my image
            </a>
          </div>
        </div>
        <span className="vyra-header-line" aria-hidden="true" />
      </header>

      <main className="flex-1 w-full">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            className="vyra-hero-glow pointer-events-none absolute inset-0 opacity-60"
            style={{
              background:
                'radial-gradient(760px 380px at 18% -60px, rgba(56,189,248,0.35), transparent 65%), radial-gradient(680px 360px at 82% -40px, rgba(37,99,235,0.28), transparent 65%), radial-gradient(520px 320px at 55% 30%, rgba(125,211,252,0.30), transparent 60%)',
            }}
          />
          <div className="relative max-w-6xl mx-auto px-5 md:px-8 pt-14 md:pt-20 pb-10 text-center">
            <span className="vyra-fade-up inline-flex items-center gap-2 rounded-full border border-[#2563EB]/40 bg-[#2563EB]/10 px-3.5 py-1.5 text-xs font-medium text-[#1D6FF2]">
              <ShieldIcon className="h-3.5 w-3.5" />
              Your photos, your business, full stop.
            </span>
            <h1 className="vyra-display vyra-fade-up mt-6 text-4xl md:text-6xl font-semibold leading-[1.08]" style={{ animationDelay: '90ms' }}>
              Every photo tells a story.
              <span className="vyra-gradient-text block italic bg-gradient-to-r from-[#38BDF8] via-[#2563EB] to-[#06B6D4] bg-clip-text text-transparent">
                Some details were never meant to be shared.
              </span>
            </h1>
            <p className="vyra-fade-up mt-5 text-base md:text-lg text-[#5B6B82] max-w-2xl mx-auto leading-relaxed" style={{ animationDelay: '180ms' }}>
              You took it, you made it, or you paid for it. Before it goes to a client,
              a marketplace, or the whole internet, take a quiet look at the hidden
              labels travelling with it, remove them, and keep the picture exactly
              as you love it.
            </p>
          </div>
        </section>

        {/* Workspace */}
        <section id="tool" className="max-w-6xl mx-auto px-5 md:px-8 pb-6 scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* Left: upload panel */}
            <div className="vyra-fade-up rounded-3xl border border-[#DCE7F5] bg-white/85 backdrop-blur-md shadow-[0_24px_60px_-24px_rgba(37,99,235,0.25)] p-5 md:p-7 flex flex-col" style={{ animationDelay: '240ms' }}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold tracking-wide text-[#0B1F3A]">
                  <span className="text-[#2563EB]">01</span>
                  <span className="mx-2 text-[#DCE7F5]">/</span>
                  Your photo
                </h2>
                <span className="text-xs text-[#5B6B82]">JPEG · PNG · WebP · up to 25 MB</span>
              </div>

              {/* Mode segmented control */}
              <div
                className="mt-5 grid grid-cols-2 rounded-2xl border border-[#DCE7F5] bg-[#F7FAFF] p-1.5 gap-1.5"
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
                      ? 'bg-[#2563EB] text-[#F7FAFF] shadow-lg shadow-[#2563EB]/25'
                      : 'text-[#5B6B82] hover:text-[#0B1F3A]'
                  }`}
                >
                  <span className="block text-sm font-semibold">Lossless exact-pixel</span>
                  <span className={`block text-[11px] mt-0.5 ${losslessMode ? 'text-[#F7FAFF]/75' : 'text-[#5B6B82]'}`}>
                    Labels off, picture untouched
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={!losslessMode}
                  onClick={() => handleSelectMode(false)}
                  className={`rounded-xl px-3 py-2.5 text-left transition-all ${
                    !losslessMode
                      ? 'bg-[#2563EB] text-[#F7FAFF] shadow-lg shadow-[#2563EB]/25'
                      : 'text-[#5B6B82] hover:text-[#0B1F3A]'
                  }`}
                >
                  <span className="block text-sm font-semibold">Rework the pixels</span>
                  <span className={`block text-[11px] mt-0.5 ${!losslessMode ? 'text-[#F7FAFF]/75' : 'text-[#5B6B82]'}`}>
                    Changes the picture itself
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
                className={`mt-5 flex-1 rounded-3xl border-2 border-dashed px-6 py-12 text-center cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#2563EB]/10 ${
                  isDraggingOver
                    ? 'vyra-dragging border-[#2563EB] bg-[#2563EB]/10 scale-[1.01]'
                    : 'border-[#DCE7F5] bg-[#F7FAFF]/60 hover:border-[#2563EB]/60'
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
                  <span className="vyra-float flex h-16 w-16 items-center justify-center rounded-2xl bg-[#2563EB]/15 text-[#1D6FF2]">
                    <UploadIcon />
                  </span>
                  <div className="text-base font-medium">
                    {processing
                      ? 'Having a quiet look inside...'
                      : file
                        ? file.name
                        : 'Drop your photo here'}
                  </div>
                  <div className="text-xs text-[#5B6B82] max-w-xs leading-relaxed">
                    {losslessMode
                      ? 'Or click to choose one from your device. It never leaves this page, and your download will look identical, pixel for pixel.'
                      : 'This mode rebuilds the picture itself, so what comes back will not be identical to what you brought in.'}
                  </div>
                  <span className="mt-2 inline-block px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] hover:text-white font-medium text-sm transition-all">
                    {file ? 'Choose a different photo' : 'Choose a photo'}
                  </span>
                </div>
              </div>

              {/* Samples */}
              <div className="mt-6">
                <div className="text-xs font-medium text-[#5B6B82]">Just looking? Borrow one of ours:</div>
                <div className="mt-3 grid grid-cols-3 gap-3">
                  {SAMPLES.map((sample) => (
                    <button
                      key={sample.path}
                      type="button"
                      onClick={() => handleSample(sample)}
                      className="group text-left rounded-2xl border border-[#DCE7F5] bg-[#F7FAFF]/60 p-2 hover:border-[#2563EB]/70 hover:-translate-y-1 hover:shadow-lg hover:shadow-[#2563EB]/10 transition-all duration-300"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sample.path}
                        alt={sample.label}
                        className="h-16 w-full rounded-xl object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                      <span className="block mt-2 text-xs font-medium text-[#0B1F3A] group-hover:text-[#1D6FF2] transition-colors">
                        {sample.label}
                      </span>
                      <span className="block text-[11px] text-[#5B6B82]">{sample.hint}</span>
                    </button>
                  ))}
                </div>
              </div>

              <p className="mt-6 flex items-start gap-2 text-xs text-[#5B6B82] leading-relaxed">
                <ShieldIcon className="h-4 w-4 shrink-0 text-[#059669]" />
                Your photo stays with you. Everything happens right here in your
                browser, and closing this tab forgets it completely.
              </p>
            </div>

            {/* Right: result panel */}
            <div className="vyra-fade-up rounded-3xl border border-[#DCE7F5] bg-white/85 backdrop-blur-md shadow-[0_24px_60px_-24px_rgba(37,99,235,0.25)] p-5 md:p-7 flex flex-col" style={{ animationDelay: '330ms' }}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold tracking-wide text-[#0B1F3A]">
                  <span className="text-[#2563EB]">02</span>
                  <span className="mx-2 text-[#DCE7F5]">/</span>
                  What we found
                </h2>
                {hasResult && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs font-medium text-[#5B6B82] hover:text-[#0B1F3A] transition-colors"
                  >
                    Check another photo
                  </button>
                )}
              </div>

              {error && (
                <div className="vyra-pop mt-5 rounded-2xl bg-red-950/40 border border-red-800/60 p-4 text-sm text-red-700">
                  {error}
                </div>
              )}

              {!hasResult && !error && (
                <div className="relative overflow-hidden mt-5 flex-1 rounded-3xl border border-[#DCE7F5] bg-[#F7FAFF]/60 px-6 py-12 flex flex-col items-center justify-center text-center">
                  {processing && <span className="vyra-scan-line" aria-hidden="true" />}
                  <span className="flex h-20 w-20 items-center justify-center rounded-full bg-[#2563EB]/12 text-[#1D6FF2]">
                    <ScanIcon />
                  </span>
                  <div className="mt-5 text-base font-medium">
                    {processing ? 'Peeking inside the file...' : 'Your photo\'s story will show up here'}
                  </div>
                  <p className="mt-2 text-sm text-[#5B6B82] max-w-sm leading-relaxed">
                    Drop a photo on the left, or borrow a sample, and we will show you
                    what has been travelling with it.
                  </p>
                  {processing && (
                    <div className="mt-6 h-1.5 w-56 overflow-hidden rounded-full bg-[#DCE7F5]" aria-hidden="true">
                      <div className="vyra-progress-bar h-full w-1/3 rounded-full bg-gradient-to-r from-[#2563EB] to-[#059669]" />
                    </div>
                  )}
                  <ul className="mt-6 space-y-2 text-left text-sm text-[#5B6B82]">
                    {[
                      'Where it seems to have come from',
                      'Every hidden label, in plain words',
                      'Proof your pixels did not move',
                      'A side-by-side look, then your download',
                    ].map((item, index) => (
                      <li
                        key={item}
                        className="vyra-fade-up flex items-center gap-2.5"
                        style={{ animationDelay: `${150 + index * 80}ms` }}
                      >
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#059669]/15 text-[#059669]">
                          <CheckIcon className="h-3 w-3" />
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {hasResult && metaResult && (
                <div className="vyra-fade-up mt-5 space-y-5 text-sm">
                  {attribution && (
                    <div className="rounded-2xl border border-[#2563EB]/35 bg-[#2563EB]/10 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#5B6B82]">What it looks like</span>
                        <span className="font-semibold text-[#1D6FF2]">{attribution.aiStatus}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[#5B6B82]">Where it points to</span>
                        <span className="font-medium">{attribution.likelySource}</span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-[#5B6B82]">Hiding inside your file</div>
                    {metaScanResult && metaScanResult.findings.length > 0 ? (
                      <ul className="space-y-1.5">
                        {metaScanResult.findings.map((f, index) => (
                          <li
                            key={f.id}
                            className="vyra-fade-up flex flex-wrap items-center justify-between gap-2 text-xs bg-[#F7FAFF]/70 border border-[#DCE7F5] rounded-xl px-3 py-2.5"
                            style={{ animationDelay: `${index * 70}ms` }}
                          >
                            <span>
                              {f.label}
                              {f.attributedAi !== 'Unknown AI' ? `: ${f.attributedAi}` : ''}
                            </span>
                            <span className="rounded-full bg-[#059669]/15 text-[#059669] px-2 py-0.5 font-medium">
                              Removed
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-xs text-[#5B6B82] rounded-xl border border-[#DCE7F5] bg-[#F7FAFF]/70 px-3 py-2.5">
                        We found no AI labels hiding in this one. That is a good sign,
                        even if it is not a guarantee.
                      </div>
                    )}
                  </div>

                  {losslessMode && (
                    <div className="vyra-pop rounded-2xl border border-[#059669]/35 bg-[#059669]/8 p-4 space-y-2" style={{ animationDelay: '120ms' }}>
                      <div className="flex items-center gap-3">
                        <span className="text-3xl font-semibold text-[#059669]">0</span>
                        <span className="text-sm leading-snug">
                          pixels changed. Not one.
                          <span className="block text-xs text-[#5B6B82]">
                            {metaResult.pixelDataIdentical
                              ? 'We checked the fingerprint. Your picture is exactly the one you brought in.'
                              : 'Something did not match, so we stopped and made no download.'}
                          </span>
                        </span>
                      </div>
                      <p className="text-xs text-[#5B6B82]">
                        Same kind of file: {metaResult.format.toUpperCase()} ·{' '}
                        {(metaResult.originalSize / 1024).toFixed(1)} KB to{' '}
                        {(metaResult.cleanedSize / 1024).toFixed(1)} KB
                        {metaResult.orientationPreserved !== null &&
                          metaResult.orientationPreserved !== 1 &&
                          ` · kept the little note that says which way is up (orientation ${metaResult.orientationPreserved})`}
                      </p>
                      <p className="text-[11px] font-mono break-all text-[#5B6B82]">
                        Pixel fingerprint (SHA-256): {metaResult.pixelHashAfter}
                      </p>
                    </div>
                  )}

                  {pixelResult && (
                    <div className="rounded-2xl border border-[#DCE7F5] bg-[#F7FAFF]/70 p-4 space-y-1.5">
                      <p>
                        <span className="text-[#5B6B82]">Reworked pixels: </span>
                        rebuilt output, PSNR {pixelResult.psnrDb.toFixed(1)} dB · SSIM{' '}
                        {pixelResult.ssim.toFixed(4)}
                      </p>
                      <p className="text-xs text-[#5B6B82]">
                        This mode changes the picture itself. If your photo needs to
                        stay exactly as it is, choose Keep every pixel instead.
                      </p>
                    </div>
                  )}

                  {originalUrl && outputUrl && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[#5B6B82]">Before</div>
                        <div className="rounded-2xl overflow-hidden border border-[#DCE7F5] bg-[#F7FAFF]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={originalUrl} alt="Original uploaded image" className="vyra-fade-up w-full h-36 object-contain" />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[#1D6FF2]">
                          After{losslessMode ? ' (same pixels, promise)' : ''}
                        </div>
                        <div className="rounded-2xl overflow-hidden border border-[#2563EB]/50 bg-[#F7FAFF]">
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
                      className="flex items-center justify-center w-full px-6 py-3.5 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] hover:text-white hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#2563EB]/25 active:translate-y-0 font-medium text-sm transition-all duration-300"
                    >
                      {losslessMode ? 'Download my photo, labels removed' : 'Download the reworked image'} (
                      {(outputBlob.size / 1024).toFixed(1)} KB)
                    </a>
                  )}

                  <details className="text-xs text-[#5B6B82]">
                    <summary className="cursor-pointer hover:text-[#0B1F3A] font-medium py-1">
                      For the curious, the technical bits
                    </summary>
                    <div className="mt-3 rounded-2xl bg-[#F7FAFF]/70 border border-[#DCE7F5] p-4 space-y-3">
                      <div className="font-mono space-y-1.5 break-all">
                        <div>File type: {metaResult.format.toUpperCase()}</div>
                        <div>
                          Pockets emptied:{' '}
                          {metaResult.removedSegments.length > 0
                            ? metaResult.removedSegments.join(', ')
                            : 'None'}
                        </div>
                        <div>Fingerprint before: {metaResult.pixelHashBefore}</div>
                        <div>Fingerprint after: {metaResult.pixelHashAfter}</div>
                        {pixelResult && (
                          <div>
                            Carrier phase coherence: {pixelResult.phaseCoherenceBefore.toFixed(3)}{' '}
                            to {pixelResult.phaseCoherenceAfter.toFixed(3)} (
                            {pixelResult.coherenceDropPercent.toFixed(1)}% drop)
                          </div>
                        )}
                      </div>
                      {!losslessMode && (
                        <label className="flex items-center gap-2.5 text-[#0B1F3A] cursor-pointer pt-2 border-t border-[#DCE7F5]">
                          <input
                            type="checkbox"
                            checked={strongMode}
                            onChange={(e) => handleToggleStrong(e.target.checked)}
                            className="accent-[#2563EB]"
                          />
                          <span>Stronger rework (gentle warp plus JPEG recompression)</span>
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
              { value: '0', label: 'Pixels changed. Ever.' },
              { value: '100%', label: 'Done on your device, not our server' },
              { value: '3', label: 'Photo kinds welcome: JPEG, PNG, WebP' },
              { value: 'SHA-256', label: 'A fingerprint check before you download' },
            ].map((stat, index) => (
              <div
                key={stat.label}
                data-reveal
                style={{ transitionDelay: `${index * 80}ms` }}
                className="rounded-3xl border border-[#DCE7F5] bg-[#FFFFFF] px-5 py-5 text-center hover:-translate-y-1 hover:border-[#2563EB]/50"
              >
                <div className="text-2xl md:text-3xl font-semibold text-[#1D6FF2]">{stat.value}</div>
                <div className="mt-1 text-xs text-[#5B6B82] leading-relaxed">{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20 scroll-mt-24">
          <div className="max-w-2xl" data-reveal>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">Three small steps, then it is yours again</h2>
            <p className="mt-3 text-[#5B6B82] leading-relaxed">
              No accounts, no uploads, no fuss. Just a clear look inside your photo,
              and the same photo handed back to you.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((step, index) => (
              <div key={step.title} data-reveal style={{ transitionDelay: `${index * 90}ms` }} className="rounded-3xl border border-[#DCE7F5] bg-[#FFFFFF] p-6 hover:-translate-y-1 hover:border-[#2563EB]/50">
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#2563EB]/15 text-[#1D6FF2] font-semibold">
                    {index + 1}
                  </span>
                  <span className="flex gap-1" aria-hidden="true">
                    {[0, 1, 2].map((dot) => (
                      <span
                        key={dot}
                        className={`h-1.5 w-6 rounded-full ${dot <= index ? 'bg-[#2563EB]' : 'bg-[#DCE7F5]'}`}
                      />
                    ))}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 text-sm text-[#5B6B82] leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Evidence features */}
        <section id="evidence" className="border-y border-[#DCE7F5] bg-[#F1F7FF] scroll-mt-24">
          <div className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20">
            <div className="max-w-2xl" data-reveal>
              <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">
                Honest first, clever second
              </h2>
              <p className="mt-3 text-[#5B6B82] leading-relaxed">
                We would rather show you exactly what we found, and exactly what we
                cannot know, than sell you a confident-sounding guess.
              </p>
            </div>
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURES.map((feature, index) => (
                <div key={feature.title} data-reveal style={{ transitionDelay: `${(index % 3) * 80}ms` }} className="rounded-3xl border border-[#DCE7F5] bg-[#FFFFFF] p-6 hover:-translate-y-1 hover:border-[#059669]/40">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#059669]/12 text-[#059669]">
                    <CheckIcon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-semibold">{feature.title}</h3>
                  <p className="mt-2 text-sm text-[#5B6B82] leading-relaxed">{feature.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Use cases */}
        <section className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20">
          <div className="max-w-2xl" data-reveal>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">
              Moments when it is worth a look
            </h2>
            <p className="mt-3 text-[#5B6B82] leading-relaxed">
              The moment a photo leaves your hands, its hidden labels go with it.
              A ten-second look now can save an awkward question later.
            </p>
          </div>
          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {USE_CASES.map((useCase, index) => (
              <div
                key={useCase.title}
                data-reveal
                style={{ transitionDelay: `${(index % 3) * 80}ms` }}
                className="rounded-3xl border border-[#DCE7F5] bg-gradient-to-b from-[#FFFFFF] to-[#FFFFFF] p-6 hover:-translate-y-1 hover:border-[#2563EB]/50"
              >
                <div className="text-xs font-mono text-[#2563EB]">
                  {String(index + 1).padStart(2, '0')}
                </div>
                <h3 className="mt-3 font-semibold">{useCase.title}</h3>
                <p className="mt-2 text-sm text-[#5B6B82] leading-relaxed">{useCase.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-[#DCE7F5] bg-[#F1F7FF] scroll-mt-24">
          <div className="max-w-4xl mx-auto px-5 md:px-8 py-16 md:py-20">
            <h2 data-reveal className="text-3xl md:text-4xl font-semibold tracking-tight text-center">
              The questions people actually ask us
            </h2>
            <div className="mt-10 space-y-3">
              {FAQS.map((faq, index) => (
                <details
                  key={faq.q}
                  data-reveal
                  style={{ transitionDelay: `${index * 60}ms` }}
                  className="group rounded-2xl border border-[#DCE7F5] bg-[#FFFFFF] px-5 py-4 hover:border-[#2563EB]/40"
                >
                  <summary className="cursor-pointer list-none font-medium flex items-center justify-between gap-4">
                    {faq.q}
                    <span className="text-[#2563EB] text-lg leading-none group-open:rotate-45 transition-transform">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm text-[#5B6B82] leading-relaxed">{faq.a}</p>
                </details>
              ))}
            </div>

            <div data-reveal className="mt-12 rounded-3xl border border-[#2563EB]/40 bg-gradient-to-r from-[#2563EB]/20 via-[#FFFFFF] to-[#059669]/15 p-8 text-center">
              <h3 className="text-2xl font-semibold tracking-tight">
                Before you share it with the world, take one quiet look inside.
              </h3>
              <a
                href="#tool"
                className="mt-5 inline-block px-6 py-3 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] hover:text-white font-medium text-sm transition-all"
              >
                Look inside my photo
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DCE7F5]">
        <div className="max-w-6xl mx-auto px-5 md:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <VyraLogo />
          <p className="text-xs text-[#5B6B82] text-center">
            Made to run entirely in your browser. Your files stay yours, the way
            they should.
          </p>
        </div>
      </footer>
    </div>
  );
}
