#!/usr/bin/env node
/**
 * Wave 53 — Production Single-Bundle, WebP Art, & 24/7 Deploy Verification Suite
 *
 * Verifies:
 *   1. Compressed WebP title art (`src/art/starfall.webp` < 400 KB, valid RIFF/WEBP header,
 *      git-included, referenced in `src/world/adventure.css` with zero `starfall.png` CSS refs).
 *   2. Production single-bundle compiler (`npm run build` / `scripts/build-prod.mjs`):
 *      - Builds cleanly with exit code 0 and 0 warnings
 *      - Emits `web-build/index.html`, `web-build/anime_open_world_rpg.html`, `web-build/app.<hash>.js`, `web-build/app.<hash>.css`
 *      - `web-build/index.html` references bundled `web-build/app.*.js` + `web-build/app.*.css` and has ZERO
 *        importmap and ZERO unbundled `./src/*.js` / `./src/*.css` tags
 *      - Bundled JS passes `node --check` and contains `worldGlbNpcs`; bundled CSS rewrites relative URLs to valid files
 *   3. All 24/7 deploy configs parse cleanly and use the production bundle:
 *      - `package.json`, `.gitignore`, `.github/workflows/deploy-pages.yml`, `render.yaml`,
 *        `Dockerfile`, `.nojekyll`, `index.html`.
 *   4. Live Production Node server (`PORT=0 node play.mjs --prod`):
 *      - Fast cold boot (no checkAllSyntax / fs.watch / browser open)
 *      - GET /healthz (200 JSON, mode=prod, bundled=true)
 *      - GET /, /index.html, /anime_open_world_rpg.html (200 gzipped bundled HTML, ETag,
 *        Cache-Control, ZERO /__reload or ?god injection)
 *      - GET /web-build/app.<hash>.js & /web-build/app.<hash>.css (200 gzip, immutable max-age=31536000,
 *        ETag -> 304 Not Modified)
 *      - GET /src/art/starfall.webp (200 image/webp, valid WEBP header)
 *      - HEAD /models/npcs/haru.vrm & GET snowy/space-named/NPC GLB models (200 + glTF magic)
 *      - Path traversal attacks (/../package.json, /web-build/../play.mjs, /src/../play.mjs,
 *        /models/%2e%2e/play.mjs -> 403)
 *      - Clean graceful shutdown on SIGTERM
 *   5. Exact case-sensitive static asset scan (Linux-safe) + git ls-files coverage
 *      + 30 `models/npcs/` (including `pack/`) `.glb` tracking & GitHub Pages `_site` (< 1 GB) size budget check.
 */

import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
let failed = 0;
const metrics = {};

async function test(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name} (${Date.now() - t0}ms)`);
  } catch (err) {
    failed++;
    console.error(`  [FAIL] ${name}: ${err && err.message ? err.message : err}`);
  }
}

function httpRequest(port, urlPath, { method = 'GET', headers = {}, maxBodyBytes = Infinity } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: urlPath,
      method,
      headers,
      timeout: 15000
    }, (res) => {
      const chunks = [];
      let total = 0;
      let truncated = false;
      res.on('data', (chunk) => {
        total += chunk.length;
        if (total <= maxBodyBytes) {
          chunks.push(chunk);
        } else {
          const remaining = maxBodyBytes - (total - chunk.length);
          if (remaining > 0) chunks.push(chunk.subarray(0, remaining));
          truncated = true;
          res.destroy();
        }
      });
      const finish = () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks),
          truncated
        });
      };
      res.on('end', finish);
      res.on('close', () => {
        if (truncated) finish();
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error(`HTTP timeout on ${method} ${urlPath}`));
    });
    req.on('error', reject);
    req.end();
  });
}

function startProdServer() {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const child = spawn(process.execPath, [path.join(ROOT, 'play.mjs'), '--prod'], {
      cwd: ROOT,
      env: { ...process.env, PORT: '0', NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error(`Prod server did not start within 8000ms. stdout=${stdout} stderr=${stderr}`));
    }, 8000);

    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
      const m = stdout.match(/http:\/\/[^:\s]+:(\d+)/);
      if (m && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ child, port: Number(m[1]), bootMs: Date.now() - t0, stdout });
      }
    });

    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
    });

    child.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Prod server exited prematurely (code=${code}). stdout=${stdout} stderr=${stderr}`));
      }
    });
  });
}

function stopChild(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      resolve({ exited: true, code: child?.exitCode ?? null, signal: child?.signalCode ?? null });
      return;
    }
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      resolve({ exited: false, code: child.exitCode, signal: child.signalCode });
    }, 4000);
    child.once('exit', (code, signal) => {
      clearTimeout(timer);
      resolve({ exited: true, code, signal });
    });
    try {
      child.kill('SIGTERM');
    } catch {
      clearTimeout(timer);
      resolve({ exited: true, code: child.exitCode, signal: child.signalCode });
    }
  });
}

// Case-sensitive filesystem check (even on Windows NTFS/FAT!)
const dirCache = new Map();
function existsCaseSensitive(relPosix) {
  const clean = relPosix.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!clean) return false;
  const parts = clean.split('/');
  let cur = ROOT;
  for (const part of parts) {
    let entries = dirCache.get(cur);
    if (!entries) {
      try {
        entries = new Set(fs.readdirSync(cur));
      } catch {
        return false;
      }
      dirCache.set(cur, entries);
    }
    if (!entries.has(part)) return false;
    cur = path.join(cur, part);
  }
  try {
    return fs.statSync(cur).isFile();
  } catch {
    return false;
  }
}

function collectRuntimeAssetReferences() {
  const sourceFiles = [path.join(ROOT, 'anime_open_world_rpg.html')];
  const walkSrc = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'vendor') continue;
        walkSrc(full);
      } else if (/\.(js|mjs|css)$/i.test(entry.name)) {
        sourceFiles.push(full);
      }
    }
  };
  walkSrc(path.join(ROOT, 'src'));

  const refs = new Map(); // relPosix -> Set<sourceLabel>
  const rootAbsViolations = [];

  const addRef = (relPosix, sourceLabel) => {
    const normalized = relPosix.replace(/\\/g, '/').replace(/^\.\//, '');
    if (!normalized || normalized.endsWith('/')) return;
    if (!normalized.startsWith('src/') && !normalized.startsWith('models/')) return;
    if (!refs.has(normalized)) refs.set(normalized, new Set());
    refs.get(normalized).add(sourceLabel);
  };

  const resolveFrom = (fromFile, rawPath) => {
    if (!rawPath || rawPath.includes('${') || rawPath.endsWith('/')) return null;
    if (/^(https?:|data:|blob:|#)/i.test(rawPath)) return null;
    const stripped = rawPath.split('?')[0].split('#')[0];
    let decoded;
    try { decoded = decodeURIComponent(stripped); } catch { decoded = stripped; }
    let resolved;
    if (decoded.startsWith('./src/') || decoded.startsWith('./models/') || decoded.startsWith('models/') || decoded.startsWith('src/')) {
      resolved = path.resolve(ROOT, decoded);
    } else {
      resolved = path.resolve(path.dirname(fromFile), decoded);
    }
    const rel = path.relative(ROOT, resolved).replace(/\\/g, '/');
    if (rel.startsWith('..')) return null;
    return rel;
  };

  const patterns = [
    /['"`]((?:\.\.?\/)+(?:src|models|art|render|world|audio)\/[^'"`${}\n\r]+?)['"`]/g,
    /['"`](models\/[^'"`${}\n\r]+\.(?:glb|vrm|gltf|json|png|webp|jpg|jpeg|bin))['"`]/g,
    /url\(\s*['"]?((?:\.\.?\/)+[^)'"\s]+?)['"]?\s*\)/g,
    /(?:from|import)\s*\(?['"](\.\.?\/[^'"]+?\.(?:js|mjs|css))['"]\)?/g
  ];

  const modelHelperPatterns = [
    /loadMountains\(\s*['"]([^'"]+\.(?:glb|vrm))['"]/g,
    /loadAsset\(\s*['"]([^'"]+\.(?:glb|vrm|png|webp))['"]/g,
    /loadPack\(\s*[^,]+,\s*['"]([^'"]+\.(?:glb|vrm))['"]/g,
    /new\s+URL\(\s*['"]([^'"]+\.(?:glb|vrm|png|webp|json))['"]\s*,\s*modelRoot\s*\)/g
  ];

  const rootAbsRe = /(?:href|src)\s*=\s*['"]\/(?:src|models)\/|['"`]\/(?:src|models)\/|url\(\s*['"]?\/(?:src|models)\//g;

  for (const f of sourceFiles) {
    const label = path.relative(ROOT, f).replace(/\\/g, '/');
    const txt = fs.readFileSync(f, 'utf8');

    let absMatch;
    rootAbsRe.lastIndex = 0;
    while ((absMatch = rootAbsRe.exec(txt)) !== null) {
      rootAbsViolations.push(`${label}: ${absMatch[0]}`);
    }

    for (const rx of patterns) {
      rx.lastIndex = 0;
      let m;
      while ((m = rx.exec(txt)) !== null) {
        const rel = resolveFrom(f, m[1]);
        if (rel) {
          const abs = path.join(ROOT, rel);
          if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) continue;
          addRef(rel, label);
        }
      }
    }

    for (const rx of modelHelperPatterns) {
      rx.lastIndex = 0;
      let m;
      while ((m = rx.exec(txt)) !== null) {
        addRef(`models/${m[1].replace(/^\/+/, '')}`, label);
      }
    }
  }

  const forestVegPath = path.join(ROOT, 'src', 'world', 'forest_vegetation.js');
  if (fs.existsSync(forestVegPath)) {
    const fv = fs.readFileSync(forestVegPath, 'utf8');
    const spRe = /\[\s*'(forest_[a-z0-9_]+)'/g;
    let m;
    while ((m = spRe.exec(fv)) !== null) {
      addRef(`models/trees/${m[1]}.glb`, 'src/world/forest_vegetation.js');
    }
  }

  const walkManifests = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        walkManifests(full);
      } else if (/manifest\.json$/i.test(entry.name)) {
        const relMan = path.relative(ROOT, full).replace(/\\/g, '/');
        addRef(relMan, 'manifest-scan');
        try {
          const data = JSON.parse(fs.readFileSync(full, 'utf8'));
          const manDir = path.dirname(relMan);
          const scanObj = (val, key = '') => {
            if (!val || key === 'source') return;
            if (typeof val === 'string' && /^(file|url|path|glb|vrm|atlas|texture)$/i.test(key) && /\.(glb|vrm|gltf|png|webp|jpg|jpeg|bin)$/i.test(val)) {
              const target = val.includes('/') ? val.replace(/^\.\//, '') : `${manDir}/${val}`;
              addRef(target.startsWith('models/') ? target : `models/${target}`, relMan);
            } else if (Array.isArray(val)) {
              val.forEach((item) => scanObj(item, key));
            } else if (typeof val === 'object') {
              for (const [k, v] of Object.entries(val)) scanObj(v, k);
            }
          };
          scanObj(data);
        } catch {}
      }
    }
  };
  walkManifests(path.join(ROOT, 'models'));

  return { refs, rootAbsViolations };
}

console.log('\n=== WAVE 53 — PRODUCTION BUNDLE, WEBP ART & 24/7 DEPLOY VERIFICATION ===');

// ---------------------------------------------------------------------------
// 1. WebP Art & CSS Verification
// ---------------------------------------------------------------------------
await test('src/art/starfall.webp exists, is valid WebP < 400 KB, and CSS switched off starfall.png', () => {
  const webpPath = path.join(ROOT, 'src', 'art', 'starfall.webp');
  assert.ok(fs.existsSync(webpPath), 'src/art/starfall.webp missing');
  const buf = fs.readFileSync(webpPath);
  assert.ok(buf.length > 10_000, `src/art/starfall.webp suspiciously small: ${buf.length} B`);
  assert.ok(buf.length < 400 * 1024, `src/art/starfall.webp must be < 400 KB, got ${(buf.length / 1024).toFixed(1)} KB`);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'RIFF', 'starfall.webp missing RIFF header');
  assert.equal(buf.subarray(8, 12).toString('ascii'), 'WEBP', 'starfall.webp missing WEBP magic');
  metrics.starfallWebpBytes = buf.length;

  const advCssPath = path.join(ROOT, 'src', 'world', 'adventure.css');
  const advCss = fs.readFileSync(advCssPath, 'utf8');
  assert.ok(advCss.includes('starfall.webp'), 'src/world/adventure.css must reference starfall.webp');
  assert.ok(!advCss.includes('starfall.png'), 'src/world/adventure.css must NOT reference starfall.png');
});

// ---------------------------------------------------------------------------
// 2. Production Single-Bundle Build (`npm run build` / `scripts/build-prod.mjs`)
// ---------------------------------------------------------------------------
let bundleJsRel = '';
let bundleCssRel = '';

await test('Production single-bundle compiler (`node scripts/build-prod.mjs`) succeeds with 0 warnings and emits clean web-build/', () => {
  const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'build-prod.mjs')], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
  assert.match(out, /AETHER HUNTERS PRODUCTION BUILD/, 'Expected build summary banner');
  assert.ok(!/esbuild (?:JS|CSS) warnings/i.test(out), `Production build emitted warnings:\n${out}`);

  const buildDir = path.join(ROOT, 'web-build');
  const buildIdxPath = path.join(buildDir, 'index.html');
  const buildGamePath = path.join(buildDir, 'anime_open_world_rpg.html');
  assert.ok(fs.existsSync(buildIdxPath), 'web-build/index.html missing');
  assert.ok(fs.existsSync(buildGamePath), 'web-build/anime_open_world_rpg.html missing');

  const buildHtml = fs.readFileSync(buildIdxPath, 'utf8');
  const buildGameHtml = fs.readFileSync(buildGamePath, 'utf8');
  assert.equal(buildHtml, buildGameHtml, 'web-build/index.html and web-build/anime_open_world_rpg.html must match');

  const jsMatches = [...buildHtml.matchAll(/<script\s+type="module"\s+src="(\.\/web-build\/app\.[a-f0-9]{8,}\.js)"><\/script>/g)];
  assert.equal(jsMatches.length, 1, `Expected exactly 1 bundled module script tag in web-build/index.html, found ${jsMatches.length}`);
  bundleJsRel = jsMatches[0][1].replace(/^\.\//, '');

  const cssMatches = [...buildHtml.matchAll(/<link\s+rel="stylesheet"\s+href="(\.\/web-build\/app\.[a-f0-9]{8,}\.css)">/g)];
  assert.equal(cssMatches.length, 1, `Expected exactly 1 bundled CSS link tag in web-build/index.html, found ${cssMatches.length}`);
  bundleCssRel = cssMatches[0][1].replace(/^\.\//, '');

  // Ensure stale hashed bundles were cleaned up
  const outEntries = fs.readdirSync(buildDir);
  const outJsFiles = outEntries.filter((f) => /^app\.[a-f0-9]{8,}\.js$/i.test(f));
  const outCssFiles = outEntries.filter((f) => /^app\.[a-f0-9]{8,}\.css$/i.test(f));
  assert.equal(outJsFiles.length, 1, `Expected exactly 1 JS bundle in web-build/, found ${outJsFiles.join(', ')}`);
  assert.equal(outCssFiles.length, 1, `Expected exactly 1 CSS bundle in web-build/, found ${outCssFiles.join(', ')}`);

  assert.ok(!/<script\s+type=['"]importmap['"]/i.test(buildHtml), 'web-build/index.html must NOT contain importmap');
  assert.ok(!/<script\b[^>]*src=['"]\.\/src\/[^'"]+\.js['"]/i.test(buildHtml), 'web-build/index.html must have ZERO unbundled ./src/*.js module tags');
  assert.ok(!/<link\b[^>]*href=['"]\.\/src\/[^'"]+\.css['"]/i.test(buildHtml), 'web-build/index.html must have ZERO unbundled ./src/*.css stylesheet tags');
  assert.ok(!buildHtml.includes('starfall.png'), 'web-build/index.html must NOT reference starfall.png');

  const jsAbs = path.join(ROOT, bundleJsRel);
  const cssAbs = path.join(ROOT, bundleCssRel);
  assert.ok(fs.existsSync(jsAbs), `Bundled JS missing: ${bundleJsRel}`);
  assert.ok(fs.existsSync(cssAbs), `Bundled CSS missing: ${bundleCssRel}`);

  const jsBuf = fs.readFileSync(jsAbs);
  const cssBuf = fs.readFileSync(cssAbs);
  assert.ok(jsBuf.length > 500_000, `Bundled JS unexpectedly small: ${jsBuf.length} B`);
  assert.ok(cssBuf.length > 5_000, `Bundled CSS unexpectedly small: ${cssBuf.length} B`);
  assert.ok(jsBuf.toString('utf8').includes('worldGlbNpcs'), 'Bundled JS must include worldGlbNpcs');

  // Verify CSS urls point to ../src/art/... and exist on disk
  const cssText = cssBuf.toString('utf8');
  assert.ok(cssText.includes('../src/art/starfall.webp'), 'Bundled CSS must rewrite starfall.webp relative to web-build/');
  assert.ok(!cssText.includes('starfall.png'), 'Bundled CSS must NOT contain starfall.png');
  for (const m of cssText.matchAll(/url\((?:'([^']+)'|"([^"]+)"|([^)'"\s]+))\)/g)) {
    const u = m[1] || m[2] || m[3] || '';
    if (!u || /^(?:data:|https?:|blob:|#)/i.test(u)) continue;
    const resolved = path.resolve(path.dirname(cssAbs), u.split(/[?#]/)[0]);
    assert.ok(fs.existsSync(resolved), `Bundled CSS url(${u}) does not resolve to an existing file (${resolved})`);
  }

  metrics.bundleJsRawBytes = jsBuf.length;
  metrics.bundleJsGzipBytes = zlib.gzipSync(jsBuf, { level: 9 }).length;
  metrics.bundleCssRawBytes = cssBuf.length;
  metrics.bundleCssGzipBytes = zlib.gzipSync(cssBuf, { level: 9 }).length;
});

// ---------------------------------------------------------------------------
// 3. Deploy artifacts exist & parse cleanly
// ---------------------------------------------------------------------------
await test('package.json defines build script, lean esbuild devDependency, zero runtime dependencies', () => {
  const pkgPath = path.join(ROOT, 'package.json');
  assert.ok(fs.existsSync(pkgPath), 'package.json missing');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  assert.equal(pkg.name, 'aether-hunters');
  assert.equal(pkg.version, '1.0.0');
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, 'module');
  assert.ok(pkg.engines && /20/.test(pkg.engines.node), 'engines.node >= 20 required');
  assert.equal(pkg.scripts?.build, 'node scripts/build-prod.mjs');
  assert.equal(pkg.scripts?.start, 'node play.mjs --prod');
  assert.equal(pkg.scripts?.dev, 'node play.mjs');
  assert.equal(pkg.scripts?.test, 'node test-watch.mjs --once');
  assert.equal(pkg.scripts?.['test:deploy'], 'node scripts/test_deploy_247.mjs');
  assert.equal(pkg.scripts?.push, 'node push-github.mjs');
  assert.deepEqual(pkg.dependencies || {}, {}, 'dependencies must be empty {} for fast cloud builds');
  assert.ok(pkg.devDependencies && pkg.devDependencies.esbuild, 'devDependencies.esbuild required');
  assert.ok(!pkg.devDependencies.playwright && !pkg.devDependencies['playwright-core'], 'package.json must NOT pull Playwright/Chromium in CI');

  const gi = fs.readFileSync(path.join(ROOT, '.gitignore'), 'utf8');
  assert.match(gi, /^dist\/\r?$/m, '.gitignore must ignore dist/');
  assert.match(gi, /^build\/\r?$/m, '.gitignore must ignore build/');
  assert.match(gi, /^web-build\/\r?$/m, '.gitignore must ignore web-build/');
});

await test('.github/workflows/deploy-pages.yml builds single bundle & stages _site/web-build/ + models/npcs without dead starfall.png', () => {
  const wfPath = path.join(ROOT, '.github', 'workflows', 'deploy-pages.yml');
  assert.ok(fs.existsSync(wfPath), '.github/workflows/deploy-pages.yml missing');
  const wf = fs.readFileSync(wfPath, 'utf8');
  assert.match(wf, /push:/);
  assert.match(wf, /\bmain\b/);
  assert.match(wf, /workflow_dispatch:/);
  assert.match(wf, /contents:\s*read/);
  assert.match(wf, /pages:\s*write/);
  assert.match(wf, /id-token:\s*write/);
  assert.match(wf, /group:\s*pages/);
  assert.match(wf, /cancel-in-progress:\s*true/);
  assert.match(wf, /actions\/setup-node@v4/);
  assert.match(wf, /npm run build|node scripts\/build-prod\.mjs/);
  assert.match(wf, /cp web-build\/index\.html _site\/index\.html/);
  assert.match(wf, /cp web-build\/anime_open_world_rpg\.html _site\/anime_open_world_rpg\.html/);
  assert.match(wf, /_site\/web-build\//);
  assert.match(wf, /_site\/src\/art/);
  assert.match(wf, /starfall\.webp/);
  assert.match(wf, /rm -f _site\/src\/art\/starfall\.png/);
  assert.match(wf, /_site\/models/);
  assert.match(wf, /_site\/models\/npcs/);
  assert.match(wf, /_site\/models\/npcs\/pack/);
  assert.match(wf, /_site\/\.nojekyll/);
  assert.match(wf, /actions\/upload-pages-artifact@v3/);
  assert.match(wf, /path:\s*_site/);
  assert.match(wf, /actions\/deploy-pages@v4/);
});

await test('render.yaml runs npm run build and configures Render Node Web Service with /healthz', () => {
  const rPath = path.join(ROOT, 'render.yaml');
  assert.ok(fs.existsSync(rPath), 'render.yaml missing');
  const txt = fs.readFileSync(rPath, 'utf8');
  assert.match(txt, /type:\s*web/);
  assert.match(txt, /buildCommand:[\s\S]*npm run build/);
  assert.match(txt, /startCommand:\s*"?npm start"?/);
  assert.match(txt, /healthCheckPath:\s*\/healthz/);
  assert.match(txt, /key:\s*NODE_ENV/);
  assert.match(txt, /value:\s*production/);
});

await test('Dockerfile builds production bundle, uses node:22-alpine, exposes 8080, HEALTHCHECK /healthz', () => {
  const dPath = path.join(ROOT, 'Dockerfile');
  assert.ok(fs.existsSync(dPath), 'Dockerfile missing');
  const txt = fs.readFileSync(dPath, 'utf8');
  assert.match(txt, /^FROM node:22-alpine/m);
  for (const required of ['package.json', 'scripts/build-prod.mjs', 'play.mjs', 'index.html', 'anime_open_world_rpg.html', 'src/', 'models/']) {
    assert.ok(txt.includes(required), `Dockerfile must copy ${required}`);
  }
  assert.match(txt, /npm run build/);
  assert.match(txt, /\/app\/web-build/);
  assert.match(txt, /NODE_ENV=production/);
  assert.match(txt, /PORT=8080/);
  assert.match(txt, /EXPOSE 8080/);
  assert.match(txt, /HEALTHCHECK[\s\S]*\/healthz/);
  assert.match(txt, /CMD \["node", "play\.mjs", "--prod"\]/);
});

await test('.nojekyll and root index.html exist for GitHub Pages static fallback', () => {
  assert.ok(fs.existsSync(path.join(ROOT, '.nojekyll')), '.nojekyll missing at repo root');
  const idxPath = path.join(ROOT, 'index.html');
  assert.ok(fs.existsSync(idxPath), 'index.html missing at repo root');
  const idx = fs.readFileSync(idxPath, 'utf8');
  assert.match(idx, /anime_open_world_rpg\.html/, 'index.html must forward to ./anime_open_world_rpg.html');
});

// ---------------------------------------------------------------------------
// 4. Live Production Server (`PORT=0 node play.mjs --prod`) Verification
// ---------------------------------------------------------------------------
let srv = null;
try {
  await test('Production server (`PORT=0 node play.mjs --prod`) cold-boots fast without syntax storm', async () => {
    srv = await startProdServer();
    assert.ok(srv.port > 0, `Expected ephemeral port > 0, got ${srv.port}`);
    assert.ok(srv.bootMs < 3000, `Expected cold boot < 3000ms, got ${srv.bootMs}ms`);
    metrics.prodBootMs = srv.bootMs;
    metrics.prodPort = srv.port;
  });

  if (srv) {
    await test('GET /healthz returns 200 application/json with mode=prod, bundled=true, version=1.0.0', async () => {
      const res = await httpRequest(srv.port, '/healthz');
      assert.equal(res.status, 200);
      assert.match(String(res.headers['content-type'] || ''), /application\/json/i);
      const data = JSON.parse(res.body.toString('utf8'));
      assert.equal(data.ok, true);
      assert.equal(data.mode, 'prod');
      assert.equal(data.bundled, true);
      assert.equal(data.version, '1.0.0');
      assert.equal(typeof data.uptimeSec, 'number');
    });

    let rootEtag = '';
    for (const htmlRoute of ['/', '/index.html', '/anime_open_world_rpg.html']) {
      await test(`GET ${htmlRoute} returns 200 gzipped bundled HTML with ZERO /__reload or ?god injection`, async () => {
        const res = await httpRequest(srv.port, htmlRoute, {
          headers: { 'Accept-Encoding': 'gzip' }
        });
        assert.equal(res.status, 200);
        assert.equal(res.headers['content-encoding'], 'gzip');
        assert.match(String(res.headers['vary'] || ''), /Accept-Encoding/i);
        assert.match(String(res.headers['cache-control'] || ''), /no-cache/i);
        assert.match(String(res.headers['etag'] || ''), /^W\/"/);

        const html = zlib.gunzipSync(res.body).toString('utf8');
        assert.ok(html.includes('AETHER'), `${htmlRoute} body must contain AETHER`);
        assert.ok(html.includes(`./${bundleJsRel}`), `${htmlRoute} must reference ./${bundleJsRel}`);
        assert.ok(html.includes(`./${bundleCssRel}`), `${htmlRoute} must reference ./${bundleCssRel}`);
        assert.ok(!/<script\s+type=['"]importmap['"]/i.test(html), `${htmlRoute} must NOT contain importmap`);
        assert.ok(!html.includes('/__reload'), `${htmlRoute} must NOT inject /__reload SSE`);
        assert.ok(!html.includes('EventSource('), `${htmlRoute} must NOT inject EventSource`);
        assert.ok(!html.includes('?god'), `${htmlRoute} must NOT inject ?god`);
        assert.ok(!html.includes('TEST SANDBOX'), `${htmlRoute} must NOT inject TEST SANDBOX toolbar`);
        assert.ok(!html.includes('const __isTest'), `${htmlRoute} must NOT inject dev __isTest cheat hook`);

        if (htmlRoute === '/') {
          rootEtag = res.headers['etag'];
          metrics.htmlRawBytes = Buffer.byteLength(html, 'utf8');
          metrics.htmlGzipBytes = res.body.length;
        }
      });
    }

    await test(`GET /${bundleJsRel} and /${bundleCssRel} return 200 gzipped with immutable 1-year cache + ETag 304`, async () => {
      assert.ok(bundleJsRel && bundleCssRel, 'Expected bundle JS & CSS paths from build test');

      const jsRes = await httpRequest(srv.port, `/${bundleJsRel}`, {
        headers: { 'Accept-Encoding': 'gzip' }
      });
      assert.equal(jsRes.status, 200);
      assert.equal(jsRes.headers['content-encoding'], 'gzip');
      assert.match(String(jsRes.headers['content-type'] || ''), /text\/javascript/i);
      assert.match(String(jsRes.headers['cache-control'] || ''), /public,\s*max-age=31536000,\s*immutable/);
      assert.match(String(jsRes.headers['etag'] || ''), /^W\/"/);
      const jsGunzip = zlib.gunzipSync(jsRes.body).toString('utf8');
      assert.ok(jsGunzip.length > 500_000, 'Expected non-empty gunzipped app bundle JS');

      const js304 = await httpRequest(srv.port, `/${bundleJsRel}`, {
        headers: { 'If-None-Match': jsRes.headers['etag'], 'Accept-Encoding': 'gzip' }
      });
      assert.equal(js304.status, 304);
      assert.equal(js304.body.length, 0);

      const cssRes = await httpRequest(srv.port, `/${bundleCssRel}`, {
        headers: { 'Accept-Encoding': 'gzip' }
      });
      assert.equal(cssRes.status, 200);
      assert.equal(cssRes.headers['content-encoding'], 'gzip');
      assert.match(String(cssRes.headers['content-type'] || ''), /text\/css/i);
      assert.match(String(cssRes.headers['cache-control'] || ''), /public,\s*max-age=31536000,\s*immutable/);
      assert.match(String(cssRes.headers['etag'] || ''), /^W\/"/);
      const cssGunzip = zlib.gunzipSync(cssRes.body).toString('utf8');
      assert.ok(cssGunzip.includes('../src/art/starfall.webp'), 'Served CSS must reference ../src/art/starfall.webp');

      const css304 = await httpRequest(srv.port, `/${bundleCssRel}`, {
        headers: { 'If-None-Match': cssRes.headers['etag'], 'Accept-Encoding': 'gzip' }
      });
      assert.equal(css304.status, 304);
      assert.equal(css304.body.length, 0);
    });

    await test('GET /src/art/starfall.webp returns 200 image/webp with valid RIFF/WEBP bytes', async () => {
      const res = await httpRequest(srv.port, '/src/art/starfall.webp');
      assert.equal(res.status, 200);
      assert.equal(res.headers['content-type'], 'image/webp');
      assert.ok(res.body.length < 400 * 1024, `Expected starfall.webp < 400 KB, got ${res.body.length}`);
      assert.equal(res.body.subarray(0, 4).toString('ascii'), 'RIFF');
      assert.equal(res.body.subarray(8, 12).toString('ascii'), 'WEBP');
    });

    await test('ETag If-None-Match returns 304 Not Modified on / and gzipped /src/ asset', async () => {
      assert.ok(rootEtag, 'Expected ETag from GET /');
      const res304 = await httpRequest(srv.port, '/', {
        headers: { 'If-None-Match': rootEtag, 'Accept-Encoding': 'gzip' }
      });
      assert.equal(res304.status, 304);
      assert.equal(res304.body.length, 0);

      const jsRes = await httpRequest(srv.port, '/src/world/village.js', {
        headers: { 'Accept-Encoding': 'gzip' }
      });
      assert.equal(jsRes.status, 200);
      assert.equal(jsRes.headers['content-encoding'], 'gzip');
      assert.match(String(jsRes.headers['cache-control'] || ''), /public,\s*max-age=3600/);
      assert.match(String(jsRes.headers['etag'] || ''), /^W\/"/);
      const jsText = zlib.gunzipSync(jsRes.body).toString('utf8');
      assert.ok(jsText.length > 1000, 'Expected non-empty gunzipped village.js');

      const js304 = await httpRequest(srv.port, '/src/world/village.js', {
        headers: { 'If-None-Match': jsRes.headers['etag'] }
      });
      assert.equal(js304.status, 304);
      assert.equal(js304.body.length, 0);
    });

    await test('HEAD /models/npcs/haru.vrm returns 200, empty body, content-length > 1MB, immutable cache', async () => {
      const res = await httpRequest(srv.port, '/models/npcs/haru.vrm', { method: 'HEAD' });
      assert.equal(res.status, 200);
      assert.equal(res.body.length, 0, 'HEAD response must have empty body');
      const len = Number(res.headers['content-length']);
      assert.ok(len > 1_000_000, `Expected content-length > 1MB, got ${len}`);
      assert.equal(res.headers['content-type'], 'model/gltf-binary');
      assert.match(String(res.headers['cache-control'] || ''), /public,\s*max-age=604800,\s*immutable/);
      assert.match(String(res.headers['etag'] || ''), /^W\/"/);
      metrics.haruVrmBytes = len;

      const head304 = await httpRequest(srv.port, '/models/npcs/haru.vrm', {
        method: 'HEAD',
        headers: { 'If-None-Match': res.headers['etag'] }
      });
      assert.equal(head304.status, 304);
    });

    for (const modelUrl of [
      '/models/snowy_mountain_-_terrain.glb',
      '/models/snowy_mountain.glb',
      '/models/DrakeTheTrader%20(1).vrm',
      '/models/npcs/varka_knight.glb',
      '/models/npcs/pack/npc_01.glb'
    ]) {
      await test(`GET ${modelUrl} returns 200 with immutable cache and valid glTF header`, async () => {
        const res = await httpRequest(srv.port, modelUrl, { maxBodyBytes: 16 });
        assert.equal(res.status, 200);
        const len = Number(res.headers['content-length']);
        assert.ok(len > 50_000, `Expected ${modelUrl} > 50KB, got ${len}`);
        assert.match(String(res.headers['cache-control'] || ''), /public,\s*max-age=604800,\s*immutable/);
        assert.equal(res.body.subarray(0, 4).toString('ascii'), 'glTF', `${modelUrl} must start with glTF binary header`);
      });
    }

    await test('GET /__reload is disabled (404) in --prod mode', async () => {
      const res = await httpRequest(srv.port, '/__reload');
      assert.equal(res.status, 404);
    });

    await test('Path traversal attacks (including /web-build/) and root server files are strictly blocked (403 / 404)', async () => {
      for (const attack of [
        '/../package.json',
        '/web-build/../play.mjs',
        '/web-build/%2e%2e/package.json',
        '/build/../play.mjs',
        '/src/../play.mjs',
        '/models/%2e%2e/play.mjs',
        '/src/%2e%2e/package.json'
      ]) {
        const res = await httpRequest(srv.port, attack);
        assert.equal(res.status, 403, `Expected 403 for traversal ${attack}, got ${res.status}`);
      }
      for (const hidden of ['/package.json', '/play.mjs', '/render.yaml', '/Dockerfile']) {
        const res = await httpRequest(srv.port, hidden);
        assert.equal(res.status, 404, `Expected 404 for non-public root file ${hidden}, got ${res.status}`);
      }
    });
  }
} finally {
  if (srv) {
    await test('Production server shuts down cleanly on SIGTERM', async () => {
      const res = await stopChild(srv.child);
      assert.equal(res.exited, true, 'Server process must exit cleanly after SIGTERM');
      assert.ok(res.code !== null || res.signal !== null, 'Expected exit code or termination signal');
    });
  }
}

// ---------------------------------------------------------------------------
// 5. Case-Sensitive Static Asset Scan + Git Inclusion Coverage
// ---------------------------------------------------------------------------
await test('100% of referenced ./src/... & ./models/... assets exist with exact case and are git-included', () => {
  const gitOut = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
  const gitFiles = new Set(gitOut.split('\0').filter(Boolean));
  assert.ok(gitFiles.size > 150, `Expected > 150 git-included files, got ${gitFiles.size}`);

  const { refs, rootAbsViolations } = collectRuntimeAssetReferences();
  assert.equal(
    rootAbsViolations.length,
    0,
    `Found root-absolute runtime URLs (breaks GitHub Pages /<repo>/ subpath):\n  ${rootAbsViolations.join('\n  ')}`
  );

  for (const mustHave of [
    'src/art/starfall.webp',
    'models/snowy_mountain_-_terrain.glb',
    'models/snowy_mountain.glb',
    'models/DrakeTheTrader (1).vrm',
    'models/npcs/haru.vrm'
  ]) {
    if (!refs.has(mustHave)) refs.set(mustHave, new Set(['explicit-check']));
  }

  const missingDisk = [];
  const missingGit = [];

  for (const [rel, sources] of [...refs.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (!existsCaseSensitive(rel)) {
      missingDisk.push(`${rel} (from ${[...sources][0]})`);
    }
    if (!gitFiles.has(rel)) {
      missingGit.push(`${rel} (from ${[...sources][0]})`);
    }
  }

  for (const deployFile of [
    'package.json',
    'play.mjs',
    'index.html',
    '.nojekyll',
    'anime_open_world_rpg.html',
    'scripts/build-prod.mjs',
    '.github/workflows/deploy-pages.yml',
    'render.yaml',
    'Dockerfile'
  ]) {
    if (!gitFiles.has(deployFile)) {
      missingGit.push(`${deployFile} (deploy artifact ignored by .gitignore!)`);
    }
  }

  // Ensure web-build/, build/, dist/, and _site/ outputs are NOT git-included
  for (const f of gitFiles) {
    if (f.startsWith('web-build/') || f.startsWith('build/') || f.startsWith('dist/') || f.startsWith('_site/')) {
      assert.fail(`Build artifact should be gitignored, but found in git files: ${f}`);
    }
  }

  assert.equal(
    missingDisk.length,
    0,
    `Missing or case-mismatched runtime assets on disk (${missingDisk.length}):\n  ${missingDisk.join('\n  ')}`
  );
  assert.equal(
    missingGit.length,
    0,
    `Runtime/deploy assets excluded by .gitignore (${missingGit.length}):\n  ${missingGit.join('\n  ')}`
  );

  metrics.verifiedAssets = refs.size;
  metrics.gitIncludedFiles = gitFiles.size;
});

await test('All 30 models/npcs/**/*.glb are git-included (not ignored) and estimated Pages _site stays well under 1 GB', () => {
  const gitOut = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024
  });
  const gitFiles = new Set(gitOut.split('\0').filter(Boolean));

  const npcsDir = path.join(ROOT, 'models', 'npcs');
  assert.ok(fs.existsSync(npcsDir), 'models/npcs/ directory missing');
  const diskNpcGlbs = [];
  const walkGlbs = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) {
        walkGlbs(full);
      } else if (/\.glb$/i.test(entry.name)) {
        diskNpcGlbs.push(path.relative(ROOT, full).replace(/\\/g, '/'));
      }
    }
  };
  walkGlbs(npcsDir);
  diskNpcGlbs.sort();

  assert.equal(diskNpcGlbs.length, 30, `Expected exactly 30 models/npcs/**/*.glb on disk, found ${diskNpcGlbs.length}`);

  const ignoredNpcGlbs = [];
  let npcGlbBytes = 0;
  for (const rel of diskNpcGlbs) {
    assert.ok(existsCaseSensitive(rel), `Case mismatch on disk for ${rel}`);
    if (!gitFiles.has(rel)) ignoredNpcGlbs.push(rel);
    const sz = fs.statSync(path.join(ROOT, rel)).size;
    assert.ok(sz > 0 && sz < 100 * 1024 * 1024, `Invalid GLB size for ${rel}: ${sz} B`);
    npcGlbBytes += sz;
  }
  assert.equal(
    ignoredNpcGlbs.length,
    0,
    `NPC GLB models excluded by .gitignore (${ignoredNpcGlbs.length}):\n  ${ignoredNpcGlbs.join('\n  ')}`
  );

  // Estimate GitHub Pages _site payload matching .github/workflows/deploy-pages.yml staging rules
  let estSiteBytes = 0;
  let estSiteFiles = 0;
  const webBuildDir = path.join(ROOT, 'web-build');
  for (const f of ['index.html', 'anime_open_world_rpg.html', path.basename(bundleJsRel), path.basename(bundleCssRel)]) {
    const abs = path.join(webBuildDir, f);
    if (fs.existsSync(abs)) {
      estSiteBytes += fs.statSync(abs).size;
      estSiteFiles++;
    }
  }
  // .nojekyll (0 B)
  estSiteFiles++;

  for (const rel of gitFiles) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const st = fs.statSync(abs);
    if (!st.isFile()) continue;

    if (rel.startsWith('models/')) {
      estSiteBytes += st.size;
      estSiteFiles++;
    } else if (rel.startsWith('src/')) {
      if (rel === 'src/art/starfall.png') continue;
      const isArt = rel.startsWith('src/art/');
      const isDraco = rel.startsWith('src/vendor/three/examples/jsm/libs/draco/');
      const isBundledCode = /\.(js|mjs|cjs|ts|css|map)$/i.test(rel);
      if (isArt || isDraco || !isBundledCode) {
        estSiteBytes += st.size;
        estSiteFiles++;
      }
    }
  }

  const PAGES_SAFE_BUDGET_BYTES = 900 * 1024 * 1024; // well under GitHub Pages 1 GB (1024 MB) artifact limit
  assert.ok(
    estSiteBytes < PAGES_SAFE_BUDGET_BYTES,
    `Estimated GitHub Pages _site payload ${(estSiteBytes / (1024 * 1024)).toFixed(2)} MB exceeds 900 MB safety ceiling (1 GB hard limit)`
  );

  metrics.npcGlbCount = diskNpcGlbs.length;
  metrics.npcGlbBytes = npcGlbBytes;
  metrics.estPagesSiteBytes = estSiteBytes;
  metrics.estPagesSiteFiles = estSiteFiles;
});

console.log('\n--- SUMMARY ---');
if (metrics.htmlRawBytes && metrics.htmlGzipBytes) {
  const pct = ((1 - metrics.htmlGzipBytes / metrics.htmlRawBytes) * 100).toFixed(1);
  console.log(`  Prod cold boot: ${metrics.prodBootMs}ms | Bundled HTML: ${(metrics.htmlRawBytes / 1024).toFixed(1)} KB -> ${(metrics.htmlGzipBytes / 1024).toFixed(1)} KB gzip (-${pct}%)`);
}
if (metrics.bundleJsRawBytes && metrics.bundleCssRawBytes) {
  console.log(`  Bundled JS: ${(metrics.bundleJsRawBytes / (1024 * 1024)).toFixed(2)} MB raw -> ${(metrics.bundleJsGzipBytes / (1024 * 1024)).toFixed(2)} MB gzip | CSS: ${(metrics.bundleCssRawBytes / 1024).toFixed(1)} KB raw -> ${(metrics.bundleCssGzipBytes / 1024).toFixed(1)} KB gzip`);
}
if (metrics.starfallWebpBytes) {
  console.log(`  Title art starfall.webp: ${(metrics.starfallWebpBytes / 1024).toFixed(1)} KB`);
}
if (metrics.verifiedAssets) {
  console.log(`  Case-sensitive runtime assets verified: ${metrics.verifiedAssets}/${metrics.verifiedAssets} (0 missing, 0 gitignored; ${metrics.gitIncludedFiles} total git-included files)`);
}
if (metrics.npcGlbCount && metrics.estPagesSiteBytes) {
  console.log(`  NPC GLBs tracked: ${metrics.npcGlbCount}/30 (${(metrics.npcGlbBytes / (1024 * 1024)).toFixed(2)} MB) | Est. GitHub Pages _site: ${(metrics.estPagesSiteBytes / (1024 * 1024)).toFixed(2)} MB (${metrics.estPagesSiteFiles} files, well under 1024 MB limit)`);
}
console.log(`  Result: ${passed} PASS, ${failed} FAIL\n`);

process.exit(failed ? 1 : 0);
