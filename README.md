# VYRA

Lossless image metadata removal. Remove image metadata, keep every pixel.

**Live demo:** https://vyra-ashy.vercel.app/#tool

VYRA scans JPEG, PNG, and WebP files for container metadata (EXIF, XMP, C2PA credentials, PNG text chunks, WebP metadata, AI software tags, and generation parameters), removes it at the container level, and verifies with SHA-256 that the pixel data did not change. The image is never decoded, resized, warped, or re-encoded.

## Features

- **Lossless only.** Compressed pixel data is copied byte for byte. There is no canvas decode and no re-encode step anywhere in the pipeline.
- **SHA-256 verification.** The render-critical pixel region is extracted independently from the original and the cleaned file and hashed. Download is blocked if the hashes differ.
- **Orientation preserved.** When EXIF carrying an orientation value (2-8) is removed, it is replaced with a minimal EXIF block containing only the Orientation tag, so the image never displays rotated.
- **Colour profile preserved.** ICC profile, gamma, and chromaticity data are kept so colours render identically.
- **Format and filename preserved.** A JPEG stays a JPEG, a PNG stays a PNG, a WebP stays a WebP. The download keeps the original base filename with a `-vyra-lossless` suffix.
- **Runs in the browser.** Files are processed locally with the File API and Web Crypto. Nothing is uploaded to a server.
- **Mobile friendly.** Full-width touch targets, responsive layout, and no horizontal scrolling on small screens.
- **Max file size:** 25 MB.

## How it works

The pipeline has three stages, shown live in the tool UI:

1. **Scan.** The file container is parsed and checked against known metadata signatures: EXIF, XMP, C2PA manifests, PNG `tEXt`/`iTXt`/`zTXt` chunks, WebP `EXIF`/`XMP ` chunks, AI software tags, and generation parameters such as prompts, seeds, samplers, and steps.
2. **Strip.** All container metadata is removed. Pixel data segments are copied through untouched:
   - JPEG: APP0/APP2, SOF, DHT, DQT, DRI, and SOS scan data are kept; EXIF/XMP/comment segments are dropped.
   - PNG: IHDR, PLTE, tRNS, iCCP, gAMA, sRGB, cHRM, and IDAT chunks are kept; text and EXIF chunks are dropped, with a correct CRC32 on any replacement chunk.
   - WebP: VP8/VP8L bitstream, ALPH, ANIM/ANMF, and ICCP chunks are kept; EXIF/XMP chunks are dropped and the VP8X flags are updated to match.
3. **Verify.** The pixel region is extracted from both files and compared with SHA-256 (`crypto.subtle.digest`). The result panel shows the hash, the pixel difference (0), and the list of removed findings before download is enabled.

## Recognized signatures

VYRA matches and removes metadata signatures from 17 sources:

| Group | Sources |
| --- | --- |
| Image models | OpenAI DALL-E, ChatGPT Images, Google Gemini, Google Imagen, Midjourney, Flux, Meta AI, Microsoft MAI |
| Creative tools | Adobe Firefly, Leonardo AI, NovelAI |
| Local generators | Stable Diffusion, ComfyUI, Automatic1111, InvokeAI |
| Provenance | C2PA credentials, XMP source type |

Signature patterns live in `src/lib/metadata/scanner.ts`. Adding a new source means adding its software tag or parameter pattern there, plus a display entry in `src/components/ModelSignatures.tsx`.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router, Turbopack)
- [React 19](https://react.dev)
- [TypeScript 5](https://www.typescriptlang.org)
- [Tailwind CSS 4](https://tailwindcss.com)
- No runtime dependencies beyond React and Next.js. All metadata parsing is hand-written against the JPEG, PNG, and WebP container specs.
- Animations are pure CSS with `prefers-reduced-motion` support. No animation library.

## Getting started

Requirements: Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |

### Tests

Exact-pixel tests cover JPEG, PNG, and WebP stripping plus EXIF orientation preservation for all three formats:

```bash
node scripts/test-path-a.ts
```

Each test strips a generated file, then asserts the extracted pixel region hash is identical before and after, orientation is preserved, and metadata tags are gone.

## Project structure

```text
src/
  app/
    page.tsx          Tool UI and page sections (hero, workspace, pipeline, FAQ)
    layout.tsx        Root layout and metadata
    globals.css       Design system and CSS animation system
    icon.svg          Favicon (split-blade V mark)
  components/
    VyraLogo.tsx      Logo component (split-blade V, gradient, useId-safe)
    ModelSignatures.tsx  Orbit constellation and signature ledger
  lib/
    metadata/
      scanner.ts      Metadata detection and signature patterns
      stripper.ts     Lossless container stripping and SHA-256 verification
    attribution/
      sourceAttribution.ts  Vendor inference from metadata text
scripts/
  test-path-a.ts      Exact-pixel and orientation tests
```

## Design notes

- Dark theme with a violet, cyan, and pink accent system. Real system fonts, no webfont loading.
- Primary buttons use an animated neon stroke. The tool shows a live Scan, Strip, Verify pipeline driven by real processing state.
- The signature section presents coverage as a rotating orbit constellation plus an editorial ledger, not a grid of name cards.
- Production config ships minified bundles with no browser source maps, console statements stripped, and the powered-by header disabled.

## Privacy

Processing happens entirely on the device. VYRA has no upload endpoint, no analytics on file contents, and no server-side image handling. The deployed site is a static page plus client-side JavaScript.

## Limitations

VYRA removes **container metadata** only. Invisible watermarks embedded in the pixels themselves are not removed, because removing them would require changing pixel values, and VYRA's core guarantee is that pixels never change. If a file carries no container metadata, VYRA reports that honestly instead of inventing findings.

## Deployment

Deployed on [Vercel](https://vercel.com): https://vyra-ashy.vercel.app/#tool

Any static-friendly Next.js host works. There are no environment variables and no server requirements.

```bash
npm run build
```
