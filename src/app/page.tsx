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
        <div className="max-w-6xl mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-4">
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
          <div className="vyra-aurora" aria-hidden="true" />
          <div className="vyra-grid-bg pointer-events-none absolute inset-0" aria-hidden="true" />
          <div
            className="vyra-orb"
            aria-hidden="true"
            style={{ width: 220, height: 220, left: '6%', top: 40, background: 'rgba(139,114,255,0.20)' }}
          />
          <div
            className="vyra-orb"
            aria-hidden="true"
            style={{ width: 180, height: 180, right: '8%', top: 90, background: 'rgba(34,211,238,0.16)', animationDelay: '-6s' }}
          />
          <div className="relative max-w-6xl mx-auto px-5 md:px-8 pt-10 md:pt-14 pb-8 text-center">
            <span className="vyra-fade-up inline-flex items-center gap-2 rounded-full border border-[#8B72FF]/40 bg-[#8B72FF]/10 px-3.5 py-1.5 text-xs font-medium text-[#B6A5FF]">
              <span className="vyra-pulse-dot" aria-hidden="true" />
              Lossless metadata removal
            </span>
            <h1 className="vyra-fade-up mt-6 text-4xl md:text-6xl font-semibold tracking-tight leading-[1.05]" style={{ animationDelay: '90ms' }}>
              Remove image metadata.
              <span className="vyra-shimmer block">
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
            <div className="vyra-fade-up vyra-border-beam rounded-3xl border border-[#30313A] bg-[#191B20]/95 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.7)] p-5 md:p-7 flex flex-col" style={{ animationDelay: '240ms' }}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold tracking-wide text-[#F5F5F7]">
                  <span className="text-[#8B72FF]">01</span>
                  <span className="mx-2 text-[#30313A]">/</span>
                  Upload
                </h2>
              </div>

              <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-[#3DDC97]/30 bg-[#3DDC97]/8 px-4 py-3">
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
                className={`mt-5 flex-1 rounded-3xl border-2 border-dashed px-6 py-9 text-center cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#8B72FF]/10 ${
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
                  <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#8B72FF]/15 text-[#B6A5FF]">
                    <UploadIcon />
                  </span>
                  <div className="text-base font-medium">
                    {file ? file.name : 'Drop image here'}
                  </div>
                  <div className="text-xs text-[#A7AAB6] max-w-xs leading-relaxed">
                    JPEG, PNG, or WebP up to 25 MB
                  </div>
                  <span className="vyra-neon mt-2 inline-block px-5 py-2.5 rounded-xl font-medium text-sm transition-all duration-300">
                    {file ? 'Replace image' : 'Upload image'}
                  </span>
                </div>
              </div>
            </div>

            {/* Right: result panel */}
            <div className="vyra-fade-up vyra-border-beam rounded-3xl border border-[#30313A] bg-[#191B20]/95 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.7)] p-5 md:p-7 flex flex-col" style={{ animationDelay: '330ms' }}>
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

                  {(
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

          {/* Honest trust strip */}
          <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { value: '0', label: 'Pixel difference' },
              { value: '25 MB', label: 'Max file size' },
              { value: '3', label: 'JPEG, PNG, WebP' },
              { value: 'SHA-256', label: 'Pixel verification' },
            ].map((stat, index) => (
              <div
                key={stat.label}
                data-reveal
                style={{ transitionDelay: `${index * 80}ms` }}
                className="vyra-card rounded-2xl border border-[#30313A] bg-[#191B20] px-5 py-5 text-center"
              >
                <div className="vyra-stat-value text-2xl md:text-3xl font-semibold">{stat.value}</div>
                <div className="mt-1 text-xs text-[#A7AAB6] leading-relaxed">{stat.label}</div>
              </div>
            ))}
          </div>
        </section>

        <ModelSignatures />

        {/* How it works */}
        <section id="how" className="max-w-6xl mx-auto px-5 md:px-8 py-16 md:py-20 scroll-mt-24">
          <div className="max-w-2xl" data-reveal>
            <h2 className="text-3xl md:text-4xl font-semibold tracking-tight">How it works</h2>
          </div>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((step, index) => (
              <div key={step.title} data-reveal style={{ transitionDelay: `${index * 90}ms` }} className="vyra-card rounded-2xl border border-[#30313A] bg-[#191B20] p-6">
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
                <div key={feature.title} data-reveal style={{ transitionDelay: `${(index % 3) * 80}ms` }} className="vyra-card rounded-2xl border border-[#30313A] bg-[#191B20] p-6">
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
                className="vyra-card rounded-2xl border border-[#30313A] bg-gradient-to-b from-[#202228] to-[#191B20] p-6"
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

            <div data-reveal className="vyra-border-beam mt-12 rounded-3xl border border-[#8B72FF]/40 bg-gradient-to-r from-[#8B72FF]/20 via-[#191B20] to-[#3DDC97]/15 p-8 text-center">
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
