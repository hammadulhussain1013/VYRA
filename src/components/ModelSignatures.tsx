type Signature = {
  name: string;
  signature: string;
  accent: string;
};

/**
 * Names and signatures map to the patterns VYRA actually recognizes in
 * src/lib/metadata/scanner.ts. Text names only, no brand artwork.
 */
const SIGNATURES: Signature[] = [
  { name: 'OpenAI DALL-E', signature: 'C2PA manifest and source tags', accent: '#B6A5FF' },
  { name: 'ChatGPT Images', signature: 'C2PA manifest, gpt-image source tags', accent: '#B6A5FF' },
  { name: 'Google Gemini', signature: 'C2PA and XMP source tags', accent: '#B6A5FF' },
  { name: 'Google Imagen', signature: 'C2PA and XMP source tags', accent: '#B6A5FF' },
  { name: 'Midjourney', signature: 'EXIF software and prompt tags', accent: '#B6A5FF' },
  { name: 'Flux', signature: 'EXIF and XMP software tags, PNG parameters', accent: '#B6A5FF' },
  { name: 'Meta AI', signature: 'XMP DigitalSourceType, C2PA when present', accent: '#B6A5FF' },
  { name: 'Microsoft MAI', signature: 'C2PA and XMP source tags', accent: '#B6A5FF' },
  { name: 'Adobe Firefly', signature: 'C2PA Content Credentials and XMP', accent: '#22D3EE' },
  { name: 'Leonardo AI', signature: 'EXIF and XMP software tags', accent: '#22D3EE' },
  { name: 'NovelAI', signature: 'PNG text metadata and software tag', accent: '#22D3EE' },
  { name: 'Stable Diffusion', signature: 'PNG parameters: prompt, steps, sampler, seed', accent: '#F472B6' },
  { name: 'ComfyUI', signature: 'PNG prompt and workflow text chunks', accent: '#F472B6' },
  { name: 'Automatic1111', signature: 'PNG parameters block', accent: '#F472B6' },
  { name: 'InvokeAI', signature: 'PNG text metadata and EXIF tags', accent: '#F472B6' },
  { name: 'C2PA credentials', signature: 'JPEG APP11, PNG caBX, WebP JUMB manifest', accent: '#3DDC97' },
  { name: 'XMP source type', signature: 'DigitalSourceType, trainedAlgorithmicMedia', accent: '#3DDC97' },
];

/** Major names carried on the outer orbit. Every name appears in the ledger. */
const ORBIT_MODELS = [
  'OpenAI DALL-E',
  'ChatGPT Images',
  'Google Gemini',
  'Google Imagen',
  'Midjourney',
  'Flux',
  'Adobe Firefly',
  'Stable Diffusion',
  'Leonardo AI',
  'Meta AI',
];

/** Container signature types carried on the inner orbit. */
const ORBIT_TYPES = ['EXIF', 'XMP', 'C2PA', 'PNG text', 'WebP meta'];

function orbitPoint(index: number, total: number, radiusPercent: number) {
  const angle = (index / total) * Math.PI * 2 - Math.PI / 2;
  return {
    left: `${50 + Math.cos(angle) * radiusPercent}%`,
    top: `${50 + Math.sin(angle) * radiusPercent}%`,
  };
}

function OrbitLabel({ label, accent }: { label: string; accent: string }) {
  return (
    <span
      className="block -translate-x-1/2 -translate-y-1/2 max-w-[27vw] truncate whitespace-nowrap rounded-full sm:max-w-none border bg-[#101114]/90 px-1.5 py-1 text-[9px] font-medium leading-none text-[#F5F5F7] shadow-[0_6px_20px_rgba(0,0,0,0.45)] backdrop-blur-sm sm:px-2.5 sm:text-xs"
      style={{ borderColor: `${accent}66` }}
    >
      <span
        className="mr-1 inline-block h-1.5 w-1.5 sm:mr-1.5 rounded-full align-middle"
        style={{ background: accent }}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}

function CoreMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-12 w-12 sm:h-14 sm:w-14" aria-hidden="true">
      <defs>
        <linearGradient id="vyra-orbit-core-gradient" x1="6" y1="8" x2="42" y2="42">
          <stop offset="0%" stopColor="#22D3EE" />
          <stop offset="52%" stopColor="#8B72FF" />
          <stop offset="100%" stopColor="#F472B6" />
        </linearGradient>
      </defs>
      <path
        d="M8 10 L21 38 L24 30 L27 38 L40 10 L31 10 L24 25 L17 10 Z"
        fill="url(#vyra-orbit-core-gradient)"
      />
    </svg>
  );
}

export function ModelSignatures() {
  return (
    <section id="signatures" className="relative overflow-hidden">
      <div
        className="pointer-events-none absolute left-1/2 top-24 h-[420px] w-[720px] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
        style={{
          background:
            'radial-gradient(closest-side, rgba(139,114,255,0.16), rgba(34,211,238,0.07), transparent)',
        }}
        aria-hidden="true"
      />
      <div className="relative mx-auto w-full min-w-0 max-w-6xl px-4 py-14 sm:px-5 sm:py-16 md:px-8 md:py-24">
        <div data-reveal className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#B6A5FF]">
            Signature coverage
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#F5F5F7] md:text-4xl">
            Every signature. One clean file.
          </h2>
          <p className="mt-3 leading-relaxed text-[#A7AAB6]">
            AI software tags, generation parameters, and provenance manifests,
            matched directly in the file container and removed.
          </p>
        </div>

        <ul className="sr-only">
          {SIGNATURES.map((item) => (
            <li key={item.name}>
              {item.name}: {item.signature}. Removed.
            </li>
          ))}
        </ul>

        <div className="mt-10 grid grid-cols-1 min-w-0 items-center gap-10 sm:mt-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-10">
          {/* Orbit constellation. Decorative duplicate of the ledger. */}
          <div data-reveal className="vyra-side-pad relative mx-auto w-full min-w-0 max-w-[560px]">
            <div
              className="vyra-orbit relative aspect-square w-full"
              aria-hidden="true"
            >
              <div className="absolute inset-[9%] rounded-full border border-dashed border-[#8B72FF]/35" />
              <div className="absolute inset-[20%] rounded-full border border-[#30313A]" />
              <div className="absolute inset-[31%] rounded-full border border-dashed border-[#22D3EE]/30" />
              <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-[#30313A]/70 to-transparent" />
              <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-gradient-to-r from-transparent via-[#30313A]/70 to-transparent" />

              <div className="vyra-orbit-ring absolute inset-[9%]">
                {ORBIT_MODELS.map((name, index) => {
                  const item = SIGNATURES.find((s) => s.name === name);
                  return (
                    <span
                      key={name}
                      className="vyra-orbit-item absolute h-0 w-0"
                      style={orbitPoint(index, ORBIT_MODELS.length, 50)}
                    >
                      <OrbitLabel label={name} accent={item?.accent ?? '#B6A5FF'} />
                    </span>
                  );
                })}
              </div>

              <div className="vyra-orbit-ring-reverse absolute inset-[24%]">
                {ORBIT_TYPES.map((label, index) => (
                  <span
                    key={label}
                    className="vyra-orbit-item absolute h-0 w-0"
                    style={orbitPoint(index, ORBIT_TYPES.length, 50)}
                  >
                    <OrbitLabel label={label} accent="#22D3EE" />
                  </span>
                ))}
              </div>

              <div className="vyra-orbit-core absolute left-1/2 top-1/2 flex h-28 w-28 sm:h-32 sm:w-32 -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full border border-[#8B72FF]/40 bg-[#191B20]/95 text-center shadow-[0_0_70px_rgba(139,114,255,0.35)] sm:h-44 sm:w-44">
                <CoreMark />
                <span className="mt-1 text-xs font-semibold tracking-[0.22em] text-[#F5F5F7]">
                  VYRA
                </span>
                <span className="mt-1.5 inline-flex items-center gap-1.5 text-[10px] font-medium text-[#3DDC97]">
                  <span className="vyra-pulse-dot" aria-hidden="true" />
                  0 pixels changed
                </span>
              </div>
            </div>
            <p className="mt-6 text-center text-xs text-[#A7AAB6]" aria-hidden="true">
              Hover to pause the orbit.
            </p>
          </div>

          {/* Signature ledger. Editorial rows, not cards. */}
          <div data-reveal className="w-full min-w-0">
            <div className="flex items-baseline justify-between gap-4 border-b border-[#30313A] pb-3">
              <h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-[#F5F5F7]">
                Signature ledger
              </h3>
              <span className="font-mono text-xs text-[#A7AAB6]">
                {SIGNATURES.length} signatures
              </span>
            </div>
            <ul aria-hidden="true">
              {SIGNATURES.map((item, index) => (
                <li
                  key={item.name}
                  className="vyra-ledger-row group relative flex items-center gap-2 overflow-hidden sm:gap-3 border-b border-[#30313A]/70 py-3 pl-1 pr-1 transition-colors duration-300 hover:bg-gradient-to-r hover:from-[#8B72FF]/12 hover:via-transparent hover:to-transparent sm:gap-4"
                >
                  <span className="w-6 shrink-0 font-mono text-[11px] sm:w-7 text-[#A7AAB6]">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full transition-transform duration-300 group-hover:scale-150"
                    style={{ background: item.accent }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-[#F5F5F7]">
                      {item.name}
                    </span>
                    <span className="block truncate text-xs text-[#A7AAB6]">
                      {item.signature}
                    </span>
                  </span>
                  <span className="vyra-stamp shrink-0 -rotate-3 rounded border border-[#3DDC97]/50 px-1 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] sm:px-1.5 sm:text-[10px] sm:tracking-[0.12em] text-[#3DDC97] transition-transform duration-300 group-hover:rotate-0 group-hover:scale-105">
                    Removed
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm leading-relaxed text-[#A7AAB6]">
              Container metadata is removed. Invisible watermarks embedded in
              pixels are not.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
