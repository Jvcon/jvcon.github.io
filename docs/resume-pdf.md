# Resume PDF export

The resume PDFs are generated manually from GitHub Actions. There is no
print/download button on the public site and no PDF endpoint in the Astro app.

## Trigger

1. Open **Actions → Export Resume PDFs → Run workflow**.
2. Choose:
   - **language**: `both` (default), `zh`, or `en`
   - **theme**: `both` (default), `light`, or `dark`
3. Download the `resume-pdf-*` artifact after the run finishes.

Each combination is a separate PDF:

```text
resume-zh-light.pdf
resume-zh-dark.pdf
resume-en-light.pdf
resume-en-dark.pdf
```

Artifacts also include `manifest.json` and a first-page PNG preview for each
PDF. They are retained for 90 days.

## Local export

```bash
npm run build
npm run export:resume -- --language both --theme both
```

Options:

```text
--language <both|zh|en>    default: both
--theme <both|light|dark>  default: both
--dist <path>              default: dist
--out <path>               default: exports
```

The script serves the built `dist/` directory locally, opens the real resume
pages in Playwright's print media mode, waits for fonts/images, and calls
`page.pdf()` with `preferCSSPageSize`, `printBackground`, and `tagged`.

## Theme guidance

- `light` is the paper/application edition: black text on white, ink-friendly.
- `dark` is the screen-reading edition: full-bleed dark pages. It is not
  recommended for printing because of ink coverage.

The light and dark PDFs use the same layout tokens; only the print color
variables change.

## Implementation

- `src/styles/resume-print.css` — A4 page geometry, margin boxes, page numbers,
  print typography, break rules and light/dark print tokens.
- `scripts/export-resume.mjs` — CI/local Playwright exporter.
- `.github/workflows/export-resume.yml` — manual workflow, CJK font install,
  PDF validation and artifact upload.
- `src/components/static/ResumeBody.astro` — semantic print hooks, localized
  dates and right-aligned date labels.

Fonts: Geist / Geist Mono for Latin, Noto Sans CJK SC for Chinese. The CI
installs `fonts-noto-cjk`; the print stylesheet names the CJK family explicitly
instead of relying on a generic `sans-serif` fallback.

## Validation

The workflow checks every PDF for:

- A4 page size
- tagged PDF (`Tagged: yes`)
- expected name text via `pdftotext`
- embedded Noto/Geist fonts via `pdffonts`

The first page is rendered to PNG with `pdftoppm` so layout can be inspected
without downloading the PDF.

## Notes

- The export intentionally uses the full resume, not a compact two-page cut.
  The Chinese version is roughly 10 pages and the English version roughly 13
  pages at the current content length.
- `exports/` is git-ignored; PDFs are not committed to the repository.
- The dark theme uses `@page { background: … }`, which Chromium renders across
  the full page including margins. If a future Chromium version changes that,
  the dark PDF falls back to dark content with light page margins.
