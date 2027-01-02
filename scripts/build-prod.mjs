#!/usr/bin/env node
/**
 * Aether Hunters — Single-Bundle Production Compiler (Wave 54)
 *
 * Reads `anime_open_world_rpg.html` (source of truth, untouched) and compiles `web-build/`:
 *   - `web-build/app.<hash>.js`          : single minified ES2022 bundle (three + addons + three-vrm + all src/ + inline game module)
 *   - `web-build/app.<hash>.css`         : single minified CSS bundle with rewritten relative asset URLs
 *   - `web-build/index.html`             : production HTML referencing the 2 content-hashed bundles
 *   - `web-build/anime_open_world_rpg.html` : identical production HTML for direct-filename links
 *
 * Collapses 112 HTTP requests (~11.5 MB raw) into 3 HTTP requests (~800 KB–1.2 MB gzipped).
 */

import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_HTML = path.join(ROOT, 'anime_open_world_rpg.html');
const OUT_DIR_NAME = 'web-build';
const BUILD_DIR = path.join(ROOT, OUT_DIR_NAME);
const SRC_DIR = path.join(ROOT, 'src');

function sha256Short(buf, len = 8) {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, len);
}

function gzipSize(buf) {
  return zlib.gzipSync(buf, { level: 9 }).length;
}

function fmtBytes(n) {
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

function createImportMapPlugin(importsMap) {
  const entries = Object.entries(importsMap || {});
  const exactMap = new Map();
  const prefixEntries = [];

  for (const [spec, target] of entries) {
    if (spec.endsWith('/')) {
      prefixEntries.push([spec, target]);
    } else {
      exactMap.set(spec, path.resolve(ROOT, target));
    }
  }
  // Match longest prefix first
  prefixEntries.sort((a, b) => b[0].length - a[0].length);

  return {
    name: 'aether-importmap',
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        if (exactMap.has(args.path)) {
          return { path: exactMap.get(args.path) };
        }
        for (const [prefix, targetPrefix] of prefixEntries) {
          if (args.path.startsWith(prefix)) {
            const rest = args.path.slice(prefix.length);
            return { path: path.resolve(ROOT, targetPrefix + rest) };
          }
        }
        return null;
      });
    }
  };
}

/**
 * Preserves original per-file `import.meta.url` resolution when files from `src/**`
 * are bundled into `web-build/app.<hash>.js`.
 *
 * Example: in `src/world/realm_snow.js`, `new URL('../../models/' + file, import.meta.url)`
 * expects `import.meta.url` to point to `<siteRoot>/src/world/realm_snow.js`.
 * When bundled into `<siteRoot>/web-build/app.<hash>.js`, replacing `import.meta.url` with
 * `(new URL('../src/world/realm_snow.js', import.meta.url).href)` keeps every subpath
 * (GitHub Pages `/aether-hunters/`, localhost `/`, Render `/`) 100% identical!
 */
function createImportMetaUrlShimPlugin(rewrittenFiles) {
  return {
    name: 'aether-import-meta-url-shim',
    setup(build) {
      build.onLoad({ filter: /\.(?:js|mjs)$/ }, async (args) => {
        const resolved = path.resolve(args.path);
        if (!resolved.startsWith(SRC_DIR + path.sep)) return null;
        const source = await fs.promises.readFile(resolved, 'utf8');
        if (!/\bimport\.meta\.url\b/.test(source)) return null;

        const relPosix = path.relative(ROOT, resolved).replace(/\\/g, '/');
        const shimmed = source.replace(
          /\bimport\.meta\.url\b/g,
          `(new URL('../${relPosix}', import.meta.url).href)`
        );
        rewrittenFiles.push(relPosix);
        return {
          contents: shimmed,
          loader: 'js',
          resolveDir: path.dirname(resolved)
        };
      });
    }
  };
}

function rewriteCssUrls(cssText, cssAbsPath, verifiedAssets) {
  const cssDir = path.dirname(cssAbsPath);
  return cssText.replace(
    /url\(\s*(?:'([^']+)'|"([^"]+)"|([^)'"\s]+))\s*\)/g,
    (full, singleQ, doubleQ, bare) => {
      const raw = singleQ ?? doubleQ ?? bare ?? '';
      if (!raw || /^(?:data:|blob:|https?:|#|\/)/i.test(raw)) return full;

      const suffixIdx = raw.search(/[?#]/);
      const cleanPath = suffixIdx === -1 ? raw : raw.slice(0, suffixIdx);
      const suffix = suffixIdx === -1 ? '' : raw.slice(suffixIdx);

      let decoded;
      try { decoded = decodeURIComponent(cleanPath); } catch { decoded = cleanPath; }
      const absTarget = path.resolve(cssDir, decoded);
      const repoRel = path.relative(ROOT, absTarget).replace(/\\/g, '/');
      if (repoRel.startsWith('..')) {
        throw new Error(`CSS url(${raw}) in ${path.relative(ROOT, cssAbsPath)} escapes project root`);
      }
      if (!fs.existsSync(absTarget)) {
        throw new Error(`CSS url(${raw}) in ${path.relative(ROOT, cssAbsPath)} points to missing file: ${repoRel}`);
      }

      const buildRel = path.posix.relative(OUT_DIR_NAME, repoRel);
      const encoded = buildRel.split('/').map(encodeURIComponent).join('/');
      verifiedAssets.add(repoRel);
      return `url('${encoded}${suffix}')`;
    }
  );
}

async function buildProduction() {
  const t0 = Date.now();
  if (!fs.existsSync(SOURCE_HTML)) {
    throw new Error(`Source HTML not found: ${SOURCE_HTML}`);
  }

  const rawHtml = fs.readFileSync(SOURCE_HTML, 'utf8');

  // 1. Extract <script type="importmap">
  const importMapRe = /[ \t]*<script\s+type=(['"])importmap\1[^>]*>([\s\S]*?)<\/script>[ \t]*\r?\n?/i;
  const importMapMatch = rawHtml.match(importMapRe);
  if (!importMapMatch) {
    throw new Error('Could not find <script type="importmap"> in anime_open_world_rpg.html');
  }
  const importMapJson = JSON.parse(importMapMatch[2]);
  if (!importMapJson || typeof importMapJson.imports !== 'object') {
    throw new Error('Invalid importmap JSON (missing "imports" object)');
  }

  // 2. Extract inline <script type="module"> (without src attribute)
  const moduleScriptRe = /<script\b(?![^>]*\bsrc\s*=)[^>]*\btype=(['"])module\1[^>]*>([\s\S]*?)<\/script>/gi;
  const moduleMatches = [...rawHtml.matchAll(moduleScriptRe)];
  if (moduleMatches.length !== 1) {
    throw new Error(`Expected exactly 1 inline <script type="module"> in anime_open_world_rpg.html, found ${moduleMatches.length}`);
  }
  const inlineModuleTag = moduleMatches[0][0];
  const inlineModuleCode = moduleMatches[0][2];

  // 3. Extract local <link rel="stylesheet" href="./src/..."> tags in exact document order
  const linkTagRe = /<link\b[^>]*>/gi;
  const cssLinks = [];
  for (const m of rawHtml.matchAll(linkTagRe)) {
    const tag = m[0];
    const relMatch = tag.match(/\brel=(['"])([^'"]+)\1/i);
    if (!relMatch || relMatch[2].toLowerCase() !== 'stylesheet') continue;
    const hrefMatch = tag.match(/\bhref=(['"])([^'"]+)\1/i);
    if (!hrefMatch) continue;
    const href = hrefMatch[2].trim();
    if (!/^(?:\.\/)?src\//i.test(href)) continue;
    cssLinks.push({
      tag,
      index: m.index,
      href,
      absPath: path.resolve(ROOT, href)
    });
  }
  if (cssLinks.length === 0) {
    throw new Error('Expected at least 1 local ./src/... stylesheet link in anime_open_world_rpg.html');
  }

  // 4. Bundle & minify JS via esbuild
  const rewrittenImportMetaFiles = [];
  const jsBuild = await esbuild.build({
    stdin: {
      contents: inlineModuleCode,
      resolveDir: ROOT,
      sourcefile: 'anime_open_world_rpg.inline.mjs',
      loader: 'js'
    },
    bundle: true,
    write: false,
    format: 'esm',
    target: 'es2022',
    platform: 'browser',
    minify: true,
    treeShaking: true,
    legalComments: 'none',
    logLevel: 'warning',
    metafile: true,
    plugins: [
      createImportMapPlugin(importMapJson.imports),
      createImportMetaUrlShimPlugin(rewrittenImportMetaFiles)
    ]
  });

  if (jsBuild.warnings && jsBuild.warnings.length > 0) {
    console.warn(`[build-prod] esbuild JS warnings (${jsBuild.warnings.length}):`);
    for (const w of jsBuild.warnings) console.warn('  -', w.text);
  }
  if (!jsBuild.outputFiles || jsBuild.outputFiles.length !== 1) {
    throw new Error(`Expected 1 JS bundle output from esbuild, got ${jsBuild.outputFiles?.length ?? 0}`);
  }

  const jsBytes = Buffer.from(jsBuild.outputFiles[0].contents);
  const jsHash = sha256Short(jsBytes);
  const jsFileName = `app.${jsHash}.js`;
  const bundledModuleCount = Object.keys(jsBuild.metafile?.inputs || {}).length;

  // 5. Bundle & minify CSS via esbuild
  const verifiedCssAssets = new Set();
  const cssParts = [];
  for (const link of cssLinks) {
    if (!fs.existsSync(link.absPath)) {
      throw new Error(`Stylesheet not found: ${link.href} (${link.absPath})`);
    }
    const rawCss = fs.readFileSync(link.absPath, 'utf8');
    cssParts.push(rewriteCssUrls(rawCss, link.absPath, verifiedCssAssets));
  }
  const cssTransform = await esbuild.transform(cssParts.join('\n'), {
    loader: 'css',
    minify: true,
    legalComments: 'none',
    target: ['chrome100', 'safari15', 'firefox100']
  });
  if (cssTransform.warnings && cssTransform.warnings.length > 0) {
    console.warn(`[build-prod] esbuild CSS warnings (${cssTransform.warnings.length}):`);
    for (const w of cssTransform.warnings) console.warn('  -', w.text);
  }

  const cssBytes = Buffer.from(cssTransform.code, 'utf8');
  const cssHash = sha256Short(cssBytes);
  const cssFileName = `app.${cssHash}.css`;

  // 6. Emit production HTML preserving cascade order, classic scripts, meta & DOM
  let prodHtml = rawHtml;

  // Remove importmap
  prodHtml = prodHtml.replace(importMapRe, '');

  // Replace first local stylesheet link with bundled CSS link, remove remaining local stylesheet links
  let replacedFirstCss = false;
  for (const link of cssLinks) {
    if (!replacedFirstCss) {
      prodHtml = prodHtml.replace(
        link.tag,
        () => `<link rel="stylesheet" href="./${OUT_DIR_NAME}/${cssFileName}">`
      );
      replacedFirstCss = true;
    } else {
      const escaped = link.tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      prodHtml = prodHtml.replace(new RegExp(`[ \\t]*${escaped}[ \\t]*\\r?\\n?`), '');
    }
  }

  // Replace inline module script with bundled ESM script
  prodHtml = prodHtml.replace(
    inlineModuleTag,
    () => `<script type="module" src="./${OUT_DIR_NAME}/${jsFileName}"></script>`
  );

  // Safety net: ensure production HTML never references dead 2.78 MB starfall.png or blocks on image preload
  const hasStarfallWebp = fs.existsSync(path.join(ROOT, 'src', 'art', 'starfall.webp'));
  if (hasStarfallWebp) {
    prodHtml = prodHtml.replace(
      /[ \t]*<link\b[^>]*\brel=(['"])preload\1[^>]*\bhref=(['"])\.\/src\/art\/starfall\.(?:png|webp)\2[^>]*>[ \t]*\r?\n?/gi,
      ''
    );
    prodHtml = prodHtml.replace(/\.\/src\/art\/starfall\.png\b/g, './src/art/starfall.webp');
  }

  const htmlBytes = Buffer.from(prodHtml, 'utf8');

  // 7. Write clean web-build/ output (clean stale files safely without deleting the output dir itself)
  fs.mkdirSync(BUILD_DIR, { recursive: true });
  const keepFiles = new Set([jsFileName, cssFileName, 'index.html', 'anime_open_world_rpg.html']);
  for (const entry of fs.readdirSync(BUILD_DIR, { withFileTypes: true })) {
    if (keepFiles.has(entry.name)) continue;
    try {
      fs.rmSync(path.join(BUILD_DIR, entry.name), { recursive: true, force: true });
    } catch {
      // Ignore stubborn/locked stale entries rather than crashing with EPERM/EBUSY
    }
  }

  const jsOutPath = path.join(BUILD_DIR, jsFileName);
  const cssOutPath = path.join(BUILD_DIR, cssFileName);
  const idxOutPath = path.join(BUILD_DIR, 'index.html');
  const gameOutPath = path.join(BUILD_DIR, 'anime_open_world_rpg.html');

  fs.writeFileSync(jsOutPath, jsBytes);
  fs.writeFileSync(cssOutPath, cssBytes);
  fs.writeFileSync(idxOutPath, htmlBytes);
  fs.writeFileSync(gameOutPath, htmlBytes);

  // 8. Post-build integrity & syntax validation
  execFileSync(process.execPath, ['--check', jsOutPath], { stdio: 'pipe' });

  for (const relPosix of rewrittenImportMetaFiles) {
    const resolvedUrl = new URL(`../${relPosix}`, `https://example.invalid/aether/${OUT_DIR_NAME}/${jsFileName}`);
    if (resolvedUrl.pathname !== `/aether/${relPosix}`) {
      throw new Error(`Post-build check failed: import.meta.url shim for ${relPosix} resolved to ${resolvedUrl.pathname}`);
    }
  }

  if (/<script\s+type=(['"])importmap\1/i.test(prodHtml)) {
    throw new Error(`Post-build check failed: ${OUT_DIR_NAME}/index.html still contains importmap`);
  }
  if (/<link\b[^>]*href=(['"])\.\/src\/[^'"]+\.css\1/i.test(prodHtml)) {
    throw new Error(`Post-build check failed: ${OUT_DIR_NAME}/index.html still links unbundled ./src/*.css`);
  }
  if (/<script\b[^>]*src=(['"])\.\/src\/[^'"]+\.js\1/i.test(prodHtml)) {
    throw new Error(`Post-build check failed: ${OUT_DIR_NAME}/index.html still links unbundled ./src/*.js`);
  }
  if (!prodHtml.includes(`./${OUT_DIR_NAME}/${jsFileName}`) || !prodHtml.includes(`./${OUT_DIR_NAME}/${cssFileName}`)) {
    throw new Error(`Post-build check failed: ${OUT_DIR_NAME}/index.html missing bundled JS/CSS references`);
  }

  // 9. Report build metrics
  const htmlGz = gzipSize(htmlBytes);
  const jsGz = gzipSize(jsBytes);
  const cssGz = gzipSize(cssBytes);
  const totalRaw = htmlBytes.length + jsBytes.length + cssBytes.length;
  const totalGz = htmlGz + jsGz + cssGz;

  console.log(`\n=== AETHER HUNTERS PRODUCTION BUILD (${Date.now() - t0}ms) ===`);
  console.log(`  Bundled JS modules : ${bundledModuleCount} -> 1 file (${OUT_DIR_NAME}/${jsFileName})`);
  console.log(`  Bundled CSS files  : ${cssLinks.length} -> 1 file (${OUT_DIR_NAME}/${cssFileName})`);
  if (rewrittenImportMetaFiles.length) {
    console.log(`  import.meta.url    : shimmed in ${rewrittenImportMetaFiles.length} module(s): ${rewrittenImportMetaFiles.join(', ')}`);
  }
  if (verifiedCssAssets.size) {
    console.log(`  Verified CSS assets: ${[...verifiedCssAssets].join(', ')}`);
  }
  console.log(`  ${OUT_DIR_NAME}/index.html   : ${fmtBytes(htmlBytes.length)} raw | ${fmtBytes(htmlGz)} gzip`);
  console.log(`  ${OUT_DIR_NAME}/${jsFileName}: ${fmtBytes(jsBytes.length)} raw | ${fmtBytes(jsGz)} gzip`);
  console.log(`  ${OUT_DIR_NAME}/${cssFileName}: ${fmtBytes(cssBytes.length)} raw | ${fmtBytes(cssGz)} gzip`);
  console.log(`  3-Request Total    : ${fmtBytes(totalRaw)} raw | ${fmtBytes(totalGz)} gzip`);
  if (hasStarfallWebp) {
    const webpSize = fs.statSync(path.join(ROOT, 'src', 'art', 'starfall.webp')).size;
    console.log(`  src/art/starfall.webp : ${fmtBytes(webpSize)}`);
  }
  console.log('');
}

buildProduction().catch((err) => {
  console.error('[build-prod] BUILD FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
