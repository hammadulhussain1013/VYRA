type Signature = {
  name: string;
  mark: string;
  signature: string;
};

type SignatureGroup = {
  title: string;
  accent: string;
  shape: 'diamond' | 'circle' | 'square' | 'hexagon';
  items: Signature[];
};

/**
 * Names and signatures below map to the patterns VYRA actually recognizes
 * in src/lib/metadata/scanner.ts (AI_SOFTWARE_PATTERNS, inferVendorFromText,
 * C2PA container chunks, and XMP DigitalSourceType).
 */
const GROUPS: SignatureGroup[] = [
  {
    title: 'Image models',
    accent: '#B6A5FF',
    shape: 'diamond',
    items: [
      { name: 'OpenAI DALL-E', mark: 'D', signature: 'C2PA manifest and source tags' },
      { name: 'ChatGPT Images', mark: 'C', signature: 'C2PA manifest, gpt-image source tags' },
      { name: 'Google Gemini', mark: 'G', signature: 'C2PA and XMP source tags' },
      { name: 'Google Imagen', mark: 'I', signature: 'C2PA and XMP source tags' },
      { name: 'Midjourney', mark: 'M', signature: 'EXIF software and prompt tags' },
      { name: 'Flux', mark: 'F', signature: 'EXIF and XMP software tags, PNG parameters' },
      { name: 'Meta AI', mark: 'M', signature: 'XMP DigitalSourceType, C2PA when present' },
      { name: 'Microsoft MAI', mark: 'M', signature: 'C2PA and XMP source tags' },
    ],
  },
  {
    title: 'Creative tools',
    accent: '#22D3EE',
    shape: 'circle',
    items: [
      { name: 'Adobe Firefly', mark: 'F', signature: 'C2PA Content Credentials and XMP' },
      { name: 'Leonardo AI', mark: 'L', signature: 'EXIF and XMP software tags' },
      { name: 'NovelAI', mark: 'N', signature: 'PNG text metadata and software tag' },
    ],
  },
  {
    title: 'Local generators',
    accent: '#F472B6',
    shape: 'square',
    items: [
      { name: 'Stable Diffusion', mark: 'S', signature: 'PNG parameters: prompt, steps, sampler, seed' },
      { name: 'ComfyUI', mark: 'C', signature: 'PNG prompt and workflow text chunks' },
      { name: 'Automatic1111', mark: 'A', signature: 'PNG parameters block' },
      { name: 'InvokeAI', mark: 'I', signature: 'PNG text metadata and EXIF tags' },
    ],
  },
  {
    title: 'Provenance',
    accent: '#3DDC97',
    shape: 'hexagon',
    items: [
      { name: 'C2PA credentials', mark: 'C', signature: 'JPEG APP11, PNG caBX, WebP JUMB manifest' },
      { name: 'XMP source type', mark: 'X', signature: 'DigitalSourceType, trainedAlgorithmicMedia' },
    ],
  },
];

const ALL_SIGNATURES = GROUPS.flatMap((group) =>
  group.items.map((item) => ({ ...item, accent: group.accent, shape: group.shape })),
);

function Glyph({
  shape,
  accent,
  mark,
  size = 34,
}: {
  shape: SignatureGroup['shape'];
  accent: string;
  mark: string;
  size?: number;
}) {
  const outline =
    shape === 'diamond' ? (
      <path d="M17 3 L31 17 L17 31 L3 17 Z" />
    ) : shape === 'circle' ? (
      <circle cx="17" cy="17" r="14" />
    ) : shape === 'square' ? (
      <rect x="4" y="4" width="26" height="26" rx="7" />
    ) : (
      <path d="M17 3 L29 10 V24 L17 31 L5 24 V10 Z" />
    );

  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 34 34"
        width={size}
        height={size}
        fill="none"
        stroke={accent}
        strokeWidth="1.4"
        className="absolute inset-0 opacity-80"
      >
        {outline}
      </svg>
      <span className="relative text-xs font-semibold" style={{ color: accent }}>
        {mark}
      </span>
    </span>
  );
}

function RemovedPill() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3DDC97]/35 bg-[#3DDC97]/10 px-2.5 py-1 text-xs font-medium text-[#3DDC97]">
      <span className="vyra-pulse-dot" aria-hidden="true" />
      Removed
    </span>
  );
}

export function ModelSignatures() {
  return (
    <section id="signatures" className="relative">
      <div className="mx-auto max-w-6xl px-5 py-16 md:px-8 md:py-20">
        <div data-reveal className="max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#B6A5FF]">
            Signature coverage
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-[#F5F5F7] md:text-4xl">
            Metadata signatures VYRA removes
          </h2>
          <p className="mt-3 leading-relaxed text-[#A7AAB6]">
            Known AI software tags, generation parameters, and provenance
            manifests, matched directly in the file container.
          </p>
        </div>

        <div
          className="vyra-marquee mt-10"
          role="presentation"
          aria-label="Recognized metadata signatures"
        >
          <div className="vyra-marquee-track">
            {[0, 1].map((copy) => (
              <div
                key={copy}
                className="flex shrink-0 items-center gap-3 pr-3"
                aria-hidden={copy === 1}
              >
                {ALL_SIGNATURES.map((item) => (
                  <span key={`${copy}-${item.name}`} className="vyra-signature-chip">
                    <Glyph shape={item.shape} accent={item.accent} mark={item.mark} size={24} />
                    <span className="whitespace-nowrap text-sm font-medium text-[#F5F5F7]">
                      {item.name}
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 space-y-10">
          {GROUPS.map((group) => (
            <div key={group.title}>
              <h3
                data-reveal
                className="flex items-center gap-3 text-sm font-semibold uppercase tracking-[0.12em] text-[#A7AAB6]"
              >
                <span
                  className="h-px w-8"
                  style={{ background: group.accent }}
                  aria-hidden="true"
                />
                {group.title}
              </h3>
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {group.items.map((item, itemIndex) => (
                  <article
                    key={item.name}
                    data-reveal
                    style={{ transitionDelay: `${Math.min(itemIndex * 60, 240)}ms` }}
                    className="vyra-card rounded-2xl border border-[#30313A] bg-[#191B20] p-5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <Glyph shape={group.shape} accent={group.accent} mark={item.mark} />
                      <RemovedPill />
                    </div>
                    <h4 className="mt-4 text-base font-semibold text-[#F5F5F7]">
                      {item.name}
                    </h4>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#A7AAB6]">
                      {item.signature}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>

        <p
          data-reveal
          className="mt-12 rounded-2xl border border-[#30313A] bg-[#202228] px-5 py-4 text-sm leading-relaxed text-[#A7AAB6]"
        >
          Container metadata is removed. Invisible watermarks embedded in
          pixels are not.
        </p>
      </div>
    </section>
  );
}
