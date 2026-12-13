#!/usr/bin/env node
/**
 * Export the resume pages to PDF.
 *
 * This is intentionally a CI/local script, not a site endpoint. It serves the
 * built `dist/` directory, opens the resume in Chromium's print media mode and
 * writes one PDF per language/theme combination.
 *
 * Usage:
 *   node scripts/export-resume.mjs --language both --theme both
 *   node scripts/export-resume.mjs --language zh --theme light --out exports
 */
import { createReadStream, existsSync, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const rootDir = resolve(fileURLToPath(new URL("..", import.meta.url)));

const languages = ["zh", "en"];
const themes = ["light", "dark"];

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

const usage = `Export resume PDFs from the Astro build.

Options:
  --language <both|zh|en>    Languages to export (default: both)
  --theme <both|light|dark>  Themes to export (default: both)
  --dist <path>              Built site directory (default: dist)
  --out <path>               Output directory (default: exports)
  --help                     Show this help

Examples:
  npm run export:resume -- --language both --theme both
  npm run export:resume -- --language zh --theme light
`;

function parseArgs(argv) {
  const options = {
    language: "both",
    theme: "both",
    dist: "dist",
    out: "exports",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];

    if (argument === "--help" || argument === "-h") {
      options.help = true;
      continue;
    }

    if (!argument.startsWith("--")) {
      throw new Error(`Unknown argument: ${argument}`);
    }

    const key = argument.slice(2);
    if (!(key in options)) {
      throw new Error(`Unknown option: --${key}`);
    }

    const value = argv[index + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`Missing value for --${key}`);
    }

    options[key] = value;
    index += 1;
  }

  return options;
}

function assertChoice(name, value, choices) {
  if (!choices.includes(value)) {
    throw new Error(`Invalid --${name} "${value}". Expected one of: ${choices.join(", ")}`);
  }
}

function startStaticServer(root) {
  const server = createServer((request, response) => {
    try {
      const requestUrl = new URL(request.url ?? "/", "http://127.0.0.1");
      const pathname = decodeURIComponent(requestUrl.pathname);
      const candidates = pathname.endsWith("/")
        ? [`${pathname}index.html`]
        : [pathname, `${pathname}/index.html`, `${pathname}.html`];

      for (const candidate of candidates) {
        const filePath = resolve(root, `.${candidate}`);

        // Never serve outside the build directory.
        if (!filePath.startsWith(`${root}${sep}`) && filePath !== root) continue;
        if (!existsSync(filePath) || !statSync(filePath).isFile()) continue;

        response.writeHead(200, {
          "Cache-Control": "no-store",
          "Content-Type": mimeTypes[extname(filePath).toLowerCase()] ?? "application/octet-stream",
        });

        const stream = createReadStream(filePath);
        stream.on("error", () => {
          if (!response.headersSent) response.writeHead(500);
          response.end();
        });
        stream.pipe(response);
        return;
      }

      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
    } catch {
      response.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Bad request");
    }
  });

  return new Promise((resolveServer, rejectServer) => {
    server.once("error", rejectServer);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        rejectServer(new Error("Could not determine the local server port"));
        return;
      }

      resolveServer({
        origin: `http://127.0.0.1:${address.port}`,
        server,
      });
    });
  });
}

function closeServer(server) {
  if (!server) return Promise.resolve();
  return new Promise((resolveClose) => server.close(() => resolveClose()));
}

async function exportPdf(page, lang, theme, url, outDir) {
  const outputPath = join(outDir, `resume-${lang}-${theme}.pdf`);
  const pdf = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    tagged: true,
    outline: false,
    displayHeaderFooter: false,
  });

  await writeFile(outputPath, pdf);
  console.log(`  ✓ ${outputPath} (${(pdf.byteLength / 1024 / 1024).toFixed(2)} MB)`);
  return { lang, theme, outputPath, bytes: pdf.byteLength };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(usage);
    return;
  }

  assertChoice("language", options.language, ["both", ...languages]);
  assertChoice("theme", options.theme, ["both", ...themes]);

  const distDir = resolve(rootDir, options.dist);
  const outDir = resolve(rootDir, options.out);

  if (!existsSync(distDir)) {
    throw new Error(`Build directory not found: ${distDir}. Run "npm run build" first.`);
  }

  const selectedLanguages = options.language === "both" ? languages : [options.language];
  const selectedThemes = options.theme === "both" ? themes : [options.theme];

  await mkdir(outDir, { recursive: true });

  console.log("Resume PDF export");
  console.log(`  dist:      ${distDir}`);
  console.log(`  output:    ${outDir}`);
  console.log(`  languages: ${selectedLanguages.join(", ")}`);
  console.log(`  themes:    ${selectedThemes.join(", ")}`);

  const { server, origin } = await startStaticServer(distDir);
  let browser;

  try {
    browser = await chromium.launch({ headless: true });
    const results = [];

    for (const lang of selectedLanguages) {
      for (const theme of selectedThemes) {
        const context = await browser.newContext({
          colorScheme: theme,
          locale: lang === "zh" ? "zh-CN" : "en-US",
          viewport: { width: 1280, height: 1800 },
        });

        // Set the theme before the page's inline theme script runs.
        await context.addInitScript((selectedTheme) => {
          try {
            localStorage.setItem("theme", selectedTheme);
          } catch {
            // localStorage can be unavailable on about:blank; the target page
            // is served from the local origin and will run this again.
          }
        }, theme);

        const page = await context.newPage();

        try {
          const path = lang === "zh" ? "/resume" : "/resume.en";
          await page.goto(`${origin}${path}`, {
            waitUntil: "load",
            timeout: 60_000,
          });
          await page.emulateMedia({ media: "print", colorScheme: theme });

          await page.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all(
              Array.from(document.images, (image) =>
                typeof image.decode === "function"
                  ? image.decode().catch(() => undefined)
                  : Promise.resolve(),
              ),
            );
          });
          await page.waitForTimeout(150);

          results.push(await exportPdf(page, lang, theme, `${origin}${path}`, outDir));
        } finally {
          await context.close();
        }
      }
    }

    const manifest = {
      generatedAt: new Date().toISOString(),
      source: {
        languages: selectedLanguages,
        themes: selectedThemes,
      },
      files: results.map(({ lang, theme, outputPath, bytes }) => ({
        language: lang,
        theme,
        file: outputPath.slice(outDir.length + 1),
        bytes,
      })),
    };

    await writeFile(join(outDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");
    console.log(`\nDone: ${results.length} PDF(s) written to ${outDir}`);
  } finally {
    await browser?.close();
    await closeServer(server);
  }
}

main().catch((error) => {
  console.error(`\nResume export failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
