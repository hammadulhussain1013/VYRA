'use client';

import React, { useEffect, useRef, useState } from 'react';
import { scanContainerMetadata, type MetadataScanResult } from '@/lib/metadata/scanner';
import {
  stripContainerMetadata,
  type StripMetadataResult,
} from '@/lib/metadata/stripper';
import {
  computeSourceAttribution,
  type SourceAttributionSummary,
} from '@/lib/attribution/sourceAttribution';
import { VyraLogo } from '@/components/VyraLogo';
import { ModelSignatures } from '@/components/ModelSignatures';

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
    body: 'Output is checked with SHA-256. If pixel data changed, no download is created.',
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
    q: 'How does removal work?',
    a: 'Metadata sits in container segments around the compressed pixel data. VYRA removes those segments, copies the pixel data unchanged, and verifies it with SHA-256.',
  },
  {
    q: 'Does it remove invisible watermarks?',
    a: 'No. VYRA does not change pixels, so anything embedded in them stays.',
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

  // Lossless only. The image is never decoded or re-encoded,
  // so the visual cannot change in any case.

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

  const processFileAutomatically = async (selected: File) => {
    setFile(selected);
    setProcessing(true);
    setError(null);
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    setOriginalUrl(URL.createObjectURL(selected));
    setOutputUrl(null);
    setOutputBlob(null);

    try {
      if (selected.size > 25 * 1024 * 1024) {
        throw new Error('That file is over 25 MB. Please choose a smaller image.');
      }
      const buf = await selected.arrayBuffer();

      const mScan = scanContainerMetadata(buf);
      setMetaScanResult(mScan);

      // Container metadata only. Pixel data is copied byte for byte.
      // The image is never decoded, warped, or re-encoded.
      const stripRes = await stripContainerMetadata(buf, { removeAllMetadata: true });
      setMetaResult(stripRes);

      if (!stripRes.pixelDataIdentical) {
        throw new Error(
          'Verification failed: the pixel data changed, so no download was created.'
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
      processFileAutomatically(selected);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      processFileAutomatically(dropped);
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
    setError(null);
  };

  const hasResult = metaResult !== null && !processing;

  return (
    <div className="vyra-page-bg min-h-screen text-[#F5F5F7] flex flex-col">
      {/* Header */}
      <header className="vyra-header-in sticky top-0 z-20 border-b border-[#30313A] bg-[#191B20]/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 h-16 flex items-center justify-between gap-4">
          <VyraLogo />
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A7AAB6]">
            <a href="#tool" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">Tool</a>
            <a href="#signatures" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">Signatures</a>
            <a href="#how" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">How it works</a>
            <a href="#evidence" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">Evidence</a>
            <a href="#faq" className="vyra-nav-link hover:text-[#F5F5F7] transition-colors">FAQ</a>
          </nav>
          <div className="flex items-center gap-3">
            <a
              href="#tool"
              className="vyra-neon inline-flex min-h-11 items-center justify-center whitespace-nowrap px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0"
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
          <div className="vyra-aurora" aria-hidden="true" />
          <div className="vyra-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
          <div className="vyra-orb" aria-hidden="true" style={{ width: 240, height: 240, left: '-4%', top: 30, background: 'rgba(139,114,255,0.20)' }} />
          <div className="vyra-orb" aria-hidden="true" style={{ width: 180, height: 180, right: '4%', top: 120, background: 'rgba(34,211,238,0.15)', animationDelay: '-6s' }} />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-5 md:px-8 pt-10 sm:pt-12 md:pt-20 pb-12 sm:pb-14 grid grid-cols-1 lg:grid-cols-[1.02fr_0.98fr] gap-10 lg:gap-16 items-center">
            <div>
              <span className="vyra-fade-up inline-flex items-center gap-2 rounded-full border border-[#8B72FF]/40 bg-[#8B72FF]/10 px-3.5 py-1.5 text-xs font-medium text-[#B6A5FF]">
                <span className="vyra-pulse-dot" aria-hidden="true" />
                Lossless metadata removal
              </span>
              <h1 className="vyra-fade-up mt-6 text-[2.6rem] leading-[1.02] sm:mt-7 sm:text-5xl md:text-7xl font-semibold tracking-tight leading-[0.98]" style={{ animationDelay: '90ms' }}>
                Remove image metadata.
                <span className="vyra-shimmer block">Keep every pixel.</span>
              </h1>
              <p className="vyra-fade-up mt-6 text-base md:text-lg text-[#A7AAB6] max-w-xl leading-relaxed" style={{ animationDelay: '180ms' }}>
                Upload a JPEG, PNG, or WebP. VYRA shows the AI tags, C2PA, and EXIF
                inside, removes them, and verifies the pixels did not change.
              </p>
              <div className="vyra-fade-up mt-9 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[#A7AAB6]" style={{ animationDelay: '270ms' }}>
                <span><span className="text-[#F5F5F7] font-semibold">JPEG · PNG · WebP</span></span>
                <span className="h-4 w-px bg-[#30313A]" aria-hidden="true" />
                <span>Up to <span className="text-[#F5F5F7] font-semibold">25 MB</span></span>
                <span className="h-4 w-px bg-[#30313A]" aria-hidden="true" />
                <span><span className="text-[#3DDC97] font-semibold">SHA-256</span> verified</span>
                <span className="h-4 w-px bg-[#30313A]" aria-hidden="true" />
                <span><span className="text-[#F5F5F7] font-semibold">0</span> pixels changed</span>
              </div>
              <a href="#tool" className="vyra-neon vyra-fade-up mt-8 flex min-h-12 w-full items-center justify-center px-6 py-3.5 rounded-2xl font-medium text-base sm:mt-9 sm:inline-flex sm:w-auto sm:text-sm transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0" style={{ animationDelay: '360ms' }}>
                Check image
              </a>
            </div>

            {/* Metadata X-ray */}
            <div className="vyra-xray vyra-fade-up relative" style={{ animationDelay: '220ms' }} aria-hidden="true">
              <div className="relative overflow-hidden rounded-[2rem] border border-[#30313A] bg-[#14151A] shadow-[0_40px_90px_-30px_rgba(0,0,0,0.85)]">
                <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[#30313A] text-xs">
                  <span className="flex gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#F472B6]/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#B6A5FF]/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#22D3EE]/70" />
                  </span>
                  <span className="font-mono text-[#A7AAB6]">image.jpg</span>
                  <span className="text-[#3DDC97] font-medium">Lossless</span>
                </div>
                <div className="relative aspect-[4/3] overflow-hidden">
                  <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,#1B2A52 0%,#3B2A6E 42%,#8B72FF 68%,#F472B6 100%)' }} />
                  <div className="absolute rounded-full" style={{ width: 92, height: 92, right: '16%', top: '14%', background: 'radial-gradient(circle,#FFE9A8,#F59E0B 70%)', boxShadow: '0 0 60px rgba(245,158,11,0.55)' }} />
                  <svg className="absolute bottom-0 left-0 w-full" viewBox="0 0 400 150" preserveAspectRatio="none" style={{ height: '52%' }}>
                    <path d="M0 150 L90 55 L160 110 L245 30 L330 105 L400 60 L400 150 Z" fill="#141B38" opacity="0.92" />
                    <path d="M0 150 L70 95 L150 135 L240 80 L320 130 L400 100 L400 150 Z" fill="#0D0E18" />
                  </svg>
                  <div className="absolute inset-0 opacity-25" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.16) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.16) 1px,transparent 1px)', backgroundSize: '18px 18px' }} />
                  <span className="vyra-xray-beam" />
                  {[
                    { label: 'EXIF', left: '7%', top: '12%', delay: '0s' },
                    { label: 'C2PA', right: '7%', top: '38%', delay: '-1.2s' },
                    { label: 'Prompt', left: '10%', bottom: '30%', delay: '-2.1s' },
                    { label: 'GPS', right: '12%', bottom: '18%', delay: '-0.6s' },
                    { label: 'XMP', left: '42%', top: '8%', delay: '-1.7s' },
                  ].map((tag) => (
                    <span key={tag.label} className="vyra-tag-float vyra-tag-strike absolute rounded-full border border-white/25 bg-black/45 backdrop-blur px-2 py-1 text-[11px] sm:px-3 sm:text-xs font-mono text-white" style={{ left: tag.left, right: tag.right, top: tag.top, bottom: tag.bottom, animationDelay: tag.delay }}>
                      {tag.label}
                    </span>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-t border-[#30313A] text-xs">
                  <span className="text-[#A7AAB6]">Pixel hash</span>
                  <span className="vyra-hash-ticker font-mono text-[#3DDC97] truncate">a297deaf 93385fa2 · identical</span>
                </div>
              </div>
              <div className="absolute -bottom-5 left-3 sm:-left-3 md:-left-8 rounded-2xl border border-[#3DDC97]/35 bg-[#191B20] px-4 py-3 shadow-2xl">
                <span className="text-2xl font-semibold text-[#3DDC97]">0</span>
                <span className="ml-2 text-xs text-[#A7AAB6]">pixels changed</span>
              </div>
            </div>
          </div>
        </section>

        {/* Workspace */}
        <section id="tool" className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 pb-6 scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* Left: upload panel */}
            <div className="vyra-fade-up vyra-border-beam rounded-3xl border border-[#30313A] bg-[#191B20]/95 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.7)] p-4 sm:p-5 md:p-7 flex flex-col" style={{ animationDelay: '240ms' }}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold tracking-wide text-[#F5F5F7]">
                  <span className="text-[#8B72FF]">01</span>
                  <span className="mx-2 text-[#30313A]">/</span>
                  Upload
                </h2>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-2xl border border-[#3DDC97]/30 bg-[#3DDC97]/8 px-4 py-3">
                <span className="vyra-pulse-dot" aria-hidden="true" />
                <span className="text-sm font-medium">Lossless only</span>
                <span className="text-xs text-[#A7AAB6]">
                  Pixels are never decoded, re-encoded, or changed.
                </span>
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
                className={`mt-5 flex-1 rounded-3xl border-2 border-dashed px-4 py-8 sm:px-6 sm:py-9 text-center cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#8B72FF]/10 ${
                  isDraggingOver
                    ? 'vyra-dragging vyra-dropzone-glow border-[#8B72FF] bg-[#8B72FF]/10 scale-[1.01]'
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
                  <span className="vyra-radar relative flex h-20 w-20 items-center justify-center">
                    <span className="vyra-radar-ring absolute inset-0 rounded-full border border-[#8B72FF]/40" aria-hidden="true" />
                    <span className="vyra-radar-ring absolute inset-3 rounded-full border border-[#22D3EE]/35" style={{ animationDelay: '-0.9s' }} aria-hidden="true" />
                    <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-[#8B72FF]/15 text-[#B6A5FF]">
                      <UploadIcon />
                    </span>
                  </span>
                  <div className="text-base font-medium">
                    {file ? file.name : 'Drop image here'}
                  </div>
                  <div className="text-xs text-[#A7AAB6] max-w-xs leading-relaxed">
                    JPEG, PNG, or WebP up to 25 MB
                  </div>
                  <span className="vyra-neon mt-2 flex min-h-12 w-full items-center justify-center px-5 py-3 rounded-xl font-medium text-base sm:inline-flex sm:w-auto sm:text-sm transition-all duration-300">
                    {file ? 'Replace image' : 'Upload image'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: result panel */}
            <div className="vyra-fade-up vyra-border-beam rounded-3xl border border-[#30313A] bg-[#191B20]/95 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.7)] p-4 sm:p-5 md:p-7 flex flex-col" style={{ animationDelay: '330ms' }}>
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
                <div className="vyra-pop mt-5 rounded-2xl bg-[#2A1215] border border-[#5C2329] p-4 text-sm text-[#FFA4A4]">
                  {error}
                </div>
              )}

              {!hasResult && !error && (
                <div className="relative overflow-hidden mt-5 flex-1 rounded-3xl border border-[#30313A] bg-[#101114]/60 px-4 py-10 sm:px-6 sm:py-12 flex flex-col items-center justify-center text-center">
                  {processing && <span className="vyra-scan-line" aria-hidden="true" />}
                  <span className="vyra-radar relative flex h-24 w-24 items-center justify-center">
                    <span className="vyra-radar-ring absolute inset-0 rounded-full border border-[#8B72FF]/35" aria-hidden="true" />
                    <span className="vyra-radar-ring absolute inset-4 rounded-full border border-[#22D3EE]/30" style={{ animationDelay: '-0.9s' }} aria-hidden="true" />
                    <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#8B72FF]/12 text-[#B6A5FF]">
                      <ScanIcon />
                    </span>
                  </span>
                  <div className="mt-5 text-base font-medium">
                    {processing ? 'Scanning...' : 'No result yet'}
                  </div>
                  <p className="mt-2 text-sm text-[#A7AAB6] max-w-sm leading-relaxed">
                    Upload an image to see its metadata.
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

                  {(
                    <div className="vyra-pop rounded-2xl border border-[#3DDC97]/35 bg-[#3DDC97]/8 p-4 space-y-2" style={{ animationDelay: '120ms' }}>
                      <div className="flex items-center gap-3">
                        <span className="vyra-verify-ring relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-[#3DDC97]/50 text-3xl font-semibold text-[#3DDC97]">0</span>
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

                  {originalUrl && outputUrl && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[#A7AAB6]">Before</div>
                        <div className="rounded-2xl overflow-hidden border border-[#30313A] bg-[#101114]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={originalUrl} alt="Original uploaded image" className="vyra-fade-up w-full h-28 sm:h-36 object-contain" />
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-[#B6A5FF]">
                          After
                        </div>
                        <div className="rounded-2xl overflow-hidden border border-[#8B72FF]/50 bg-[#101114]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={outputUrl} alt="Cleaned output image" className="vyra-fade-up w-full h-28 sm:h-36 object-contain" style={{ animationDelay: '90ms' }} />
                        </div>
                      </div>
                    </div>
                  )}

                  {outputUrl && outputBlob && (
                    <a
                      href={outputUrl}
                      download={outputFilename}
                      className="vyra-neon flex min-h-12 items-center justify-center w-full px-4 sm:px-6 py-3.5 rounded-2xl font-medium text-base sm:text-sm text-center transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0"
                    >
                      Download cleaned image (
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
                      </div>
                    </div>
                  </details>
                </div>
              )}
            </div>
          </div>

          {/* Pipeline */}
          <div className="vyra-pipeline relative mt-8 rounded-3xl border border-[#30313A] bg-[#14151A] px-3 py-7 sm:px-6 sm:py-8 md:px-10" aria-hidden="true">
            <div className="relative flex items-start justify-between">
              <span className="absolute left-10 right-10 top-5 h-px bg-[#30313A]" />
              <span className="vyra-pipeline-line absolute left-10 top-5 h-px transition-all duration-1000" style={{ width: hasResult ? 'calc(100% - 5rem)' : processing ? '48%' : '0%' }} />
              {[
                { label: 'Scan', sub: 'Read container', state: hasResult ? 'is-done' : processing ? 'is-active' : '' },
                { label: 'Strip', sub: 'Remove metadata', state: hasResult ? 'is-done' : processing ? 'is-active' : '' },
                { label: 'Verify', sub: 'SHA-256 check', state: hasResult ? 'is-done' : '' },
              ].map((node) => (
                <div key={node.label} className="relative z-10 flex min-w-0 flex-1 flex-col items-center text-center">
                  <span className={`flex h-10 items-center gap-1.5 bg-[#14151A] px-2 text-xs font-semibold sm:gap-2 sm:px-3 sm:text-sm transition-colors duration-500 ${node.state === 'is-done' ? 'text-[#3DDC97]' : node.state === 'is-active' ? 'text-[#B6A5FF]' : 'text-[#F5F5F7]'}`}>
                    <span className={`h-2.5 w-2.5 flex-none rounded-full transition-all duration-500 ${node.state === 'is-done' ? 'bg-[#3DDC97] shadow-[0_0_12px_rgba(61,220,151,0.8)]' : node.state === 'is-active' ? 'animate-pulse bg-[#8B72FF] shadow-[0_0_12px_rgba(139,114,255,0.9)]' : 'bg-[#454959]'}`} />
                    {node.label}
                    {node.state === 'is-done' && <CheckIcon />}
                  </span>
                  <span className="mt-1 px-1 text-[11px] leading-tight text-[#A7AAB6] sm:text-xs">{node.sub}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Stats strip */}
          <div className="mt-10 grid grid-cols-2 border-y border-[#30313A] lg:grid-cols-4" data-reveal>
            {[
              { value: '0', label: 'Pixel difference' },
              { value: '25 MB', label: 'Max file size' },
              { value: '3', label: 'JPEG, PNG, WebP' },
              { value: 'SHA-256', label: 'Pixel verification' },
            ].map((stat, index) => (
              <div key={stat.label} className={`px-4 py-5 sm:px-6 sm:py-6 ${index % 2 === 0 ? 'border-r border-[#30313A]' : ''} ${index < 2 ? 'border-b border-[#30313A] lg:border-b-0' : ''} ${index === 1 ? 'lg:border-r lg:border-[#30313A]' : ''}`}>
                <div className="vyra-stat-value text-2xl sm:text-3xl md:text-4xl font-semibold tracking-tight">{stat.value}</div>
                <div className="mt-1.5 text-xs uppercase tracking-[0.14em] text-[#A7AAB6]">{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        <ModelSignatures />

        {/* How it works */}
        <section id="how" className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 py-14 sm:py-20 md:py-28 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4" data-reveal>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-semibold tracking-tight">How it works</h2>
            <span className="font-mono text-xs text-[#8B72FF]">01 / 02 / 03</span>
          </div>
          <div className="relative mt-14 grid grid-cols-1 md:grid-cols-3 gap-10 md:gap-8">
            <span className="vyra-timeline-line absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-[#22D3EE] via-[#8B72FF] to-[#3DDC97] md:block" aria-hidden="true" />
            {STEPS.map((step, index) => (
              <div key={step.title} data-reveal style={{ transitionDelay: `${index * 120}ms` }} className="relative">
                <span className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full border border-[#8B72FF]/50 bg-[#101114] text-base font-semibold text-[#B6A5FF] shadow-[0_0_30px_rgba(139,114,255,0.25)]">
                  {index + 1}
                </span>
                <h3 className="mt-6 text-xl font-semibold">{step.title}</h3>
                <p className="mt-2.5 text-sm text-[#A7AAB6] leading-relaxed max-w-xs">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Evidence features */}
        <section id="evidence" className="relative overflow-hidden border-y border-[#30313A] bg-[#14151A] scroll-mt-24">
          <div className="vyra-grid-bg pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-5 md:px-8 py-14 sm:py-20 md:py-28">
            <div className="flex flex-wrap items-end justify-between gap-4" data-reveal>
              <h2 className="text-3xl sm:text-4xl md:text-5xl font-semibold tracking-tight">What VYRA checks</h2>
              <span className="font-mono text-xs text-[#22D3EE]">EXIF · XMP · C2PA · PNG · WebP</span>
            </div>
            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURES.map((feature, index) => (
                <div key={feature.title} data-reveal style={{ transitionDelay: `${(index % 3) * 90}ms` }} className={`vyra-card relative overflow-hidden rounded-3xl border border-[#30313A] bg-[#191B20]/95 p-5 sm:p-7 ${index === 0 ? 'lg:col-span-2' : ''} ${index === 3 ? 'lg:col-span-2' : ''}`}>
                  {index === 0 && (
                    <div className="vyra-scan-bars mb-8 flex h-24 items-end gap-1.5" aria-hidden="true">
                      {[34,58,42,78,52,92,64,100,48,84,60,72,40,88,56,68].map((h,i)=>(
                        <span key={i} className="flex-1 rounded-t-md bg-gradient-to-t from-[#8B72FF]/25 to-[#22D3EE]" style={{ height: `${h}%`, animationDelay: `${i*90}ms` }} />
                      ))}
                    </div>
                  )}
                  {index === 1 && (
                    <div className="mb-8 flex flex-wrap items-center gap-2" aria-hidden="true">
                      {['C2PA','XMP','DigitalSourceType'].map((chip)=>(
                        <span key={chip} className="rounded-full border border-[#8B72FF]/40 bg-[#8B72FF]/10 px-3 py-1.5 font-mono text-xs text-[#B6A5FF]">{chip}</span>
                      ))}
                      <span className="text-[#3DDC97]">→</span>
                      <span className="rounded-full bg-[#3DDC97]/15 px-3 py-1.5 text-xs font-medium text-[#3DDC97]">Removed</span>
                    </div>
                  )}
                  {index === 2 && (
                    <div className="vyra-compass relative mb-8 h-24 w-24 rounded-full border border-[#30313A]" aria-hidden="true">
                      <span className="absolute left-1/2 top-2 -translate-x-1/2 text-xs font-semibold text-[#22D3EE]">N</span>
                      <span className="vyra-spin-slow absolute left-1/2 top-1/2 h-16 w-0.5 origin-bottom bg-gradient-to-t from-transparent to-[#F472B6]" style={{ transform: 'translate(-50%,-100%)' }} />
                      <span className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F5F5F7]" />
                    </div>
                  )}
                  {index === 3 && (
                    <div className="mb-8 overflow-hidden rounded-2xl border border-[#30313A] bg-[#101114] px-4 py-3.5" aria-hidden="true">
                      <span className="vyra-hash-ticker block truncate font-mono text-sm text-[#3DDC97]">SHA-256 a297deaf93385fa2 · before = after · identical</span>
                    </div>
                  )}
                  <h3 className="text-xl font-semibold">{feature.title}</h3>
                  <p className="mt-2.5 text-sm text-[#A7AAB6] leading-relaxed max-w-md">{feature.body}</p>
                </div>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-2.5" data-reveal aria-hidden="true">
              {['JPEG','PNG','WebP'].map((f)=>(
                <span key={f} className="rounded-full border border-[#30313A] px-4 py-2 font-mono text-xs text-[#A7AAB6]">{f} <span className="text-[#3DDC97]">format kept</span></span>
              ))}
            </div>
          </div>
        </section>

        {/* Use cases */}
        <section className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 py-14 sm:py-20 md:py-28">
          <div className="flex flex-wrap items-end justify-between gap-4" data-reveal>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-semibold tracking-tight">Use cases</h2>
            <span className="font-mono text-xs text-[#F472B6]">Before you send it out</span>
          </div>
          <div className="mt-12 border-t border-[#30313A]">
            {USE_CASES.map((useCase, index) => (
              <a key={useCase.title} href="#tool" data-reveal style={{ transitionDelay: `${index * 90}ms` }} className="vyra-editorial-row group grid grid-cols-[auto_1fr_auto] items-center gap-4 sm:gap-5 md:gap-10 border-b border-[#30313A] py-8 md:py-10">
                <span className="font-mono text-sm text-[#8B72FF]">{String(index + 1).padStart(2, '0')}</span>
                <span>
                  <span className="block text-xl sm:text-2xl md:text-4xl font-semibold tracking-tight transition-colors group-hover:text-[#B6A5FF]">{useCase.title}</span>
                  <span className="mt-2 block max-w-xl text-sm text-[#A7AAB6] leading-relaxed">{useCase.body}</span>
                </span>
                <span className="flex h-10 w-10 shrink-0 sm:h-12 sm:w-12 items-center justify-center rounded-full border border-[#30313A] text-lg sm:text-xl transition-all duration-300 group-hover:border-[#8B72FF] group-hover:bg-[#8B72FF]/15 group-hover:translate-x-1 group-hover:-translate-y-1" aria-hidden="true">↗</span>
              </a>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-[#30313A] bg-[#14151A] scroll-mt-24">
          <div className="max-w-4xl mx-auto px-4 sm:px-5 md:px-8 py-14 sm:py-20 md:py-28">
            <h2 data-reveal className="text-3xl md:text-4xl font-semibold tracking-tight text-center">
              FAQ
            </h2>
            <div className="mt-10 space-y-3">
              {FAQS.map((faq, index) => (
                <details
                  key={faq.q}
                  data-reveal
                  style={{ transitionDelay: `${index * 60}ms` }}
                  className="group rounded-2xl border border-[#30313A] bg-[#191B20] px-4 py-4 sm:px-5 hover:border-[#8B72FF]/40"
                >
                  <summary className="cursor-pointer list-none font-medium flex min-h-11 items-center justify-between gap-4">
                    {faq.q}
                    <span className="text-[#8B72FF] text-lg leading-none group-open:rotate-45 transition-transform">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 text-sm text-[#A7AAB6] leading-relaxed">{faq.a}</p>
                </details>
              ))}
            </div>

            <div data-reveal className="vyra-border-beam mt-12 rounded-3xl border border-[#8B72FF]/40 bg-gradient-to-r from-[#8B72FF]/20 via-[#191B20] to-[#3DDC97]/15 p-6 sm:p-8 text-center">
              <h3 className="text-3xl md:text-4xl font-semibold tracking-tight">
                See what is in <span className="vyra-shimmer">your image file.</span>
              </h3>
              <a
                href="#tool"
                className="vyra-neon mt-5 flex min-h-12 w-full items-center justify-center px-6 py-3.5 rounded-2xl font-medium text-base sm:inline-flex sm:w-auto sm:text-sm transition-all duration-300 hover:-translate-y-0.5 active:translate-y-0"
              >
                Upload image
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-[#30313A]">
        <div className="max-w-6xl mx-auto px-4 sm:px-5 md:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <VyraLogo />
          <nav className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-[#A7AAB6]">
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
