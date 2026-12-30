#!/usr/bin/env node
/**
 * Wave 52 — 24/7 GitHub Pages + Cloud Node Server Automated Verification Suite
 *
 * Verifies:
 *   1. All 24/7 deploy artifacts exist and parse cleanly
 *      (package.json, .github/workflows/deploy-pages.yml, render.yaml, Dockerfile, .nojekyll, index.html).
 *   2. Production Node server (`PORT=0 node play.mjs --prod`):
 *      - Fast cold boot (no checkAllSyntax / fs.watch / browser open)
 *      - GET /healthz (200 JSON)
 *      - GET /, /index.html, /anime_open_world_rpg.html (200, gzip, ETag, Cache-Control, AETHER content, ZERO /__reload or ?god injection)
 *      - ETag If-None-Match -> 304 Not Modified (HTML & /src/ & /models/)
 *      - HEAD /models/npcs/haru.vrm (200, empty body, content-length > 1MB, immutable cache-control)
 *      - GET /models/snowy_mountain_-_terrain.glb, /models/snowy_mountain.glb, /models/DrakeTheTrader%20(1).vrm (200 + glTF magic)
 *      - Path traversal attacks (/../package.json, /src/../play.mjs, /models/%2e%2e/play.mjs -> 403)
 *      - Clean graceful shutdown
 *   3. Exact case-sensitive static asset scan (Linux-safe) + git ls-files coverage
 *      confirming 100% of referenced ./src/... and ./models/... assets exist with exact case on disk
 *      and are included in `git ls-files --cached --others --exclude-standard`.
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
    // Explicit relative ./src/..., ./models/..., ../art/..., ../../models/...
    /['"`]((?:\.\.?\/)+(?:src|models|art|render|world|audio)\/[^'"`${}\n\r]+?)['"`]/g,
    // Bare 'models/...' string literals (e.g. supercar_drive.js, npcs.js)
    /['"`](models\/[^'"`${}\n\r]+\.(?:glb|vrm|gltf|json|png|webp|jpg|jpeg|bin))['"`]/g,
    // CSS url(...)
    /url\(\s*['"]?((?:\.\.?\/)+[^)'"\s]+?)['"]?\s*\)/g,
    // Relative ES module imports
    /(?:from|import)\s*\(?['"](\.\.?\/[^'"]+?\.(?:js|mjs|css))['"]\)?/g
  ];

  // Dynamic model helper patterns: loadMountains('...'), loadAsset('...'), loadPack(..., '...'), new URL('...', modelRoot)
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
          // Ignore bare directory paths like './models/trees' or './models/dragons'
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

  // Include forest_vegetation.js dynamic tree species ('forest_oak', 'forest_wild', ...) -> models/trees/forest_*.glb
  const forestVegPath = path.join(ROOT, 'src', 'world', 'forest_vegetation.js');
  if (fs.existsSync(forestVegPath)) {
    const fv = fs.readFileSync(forestVegPath, 'utf8');
    const spRe = /\[\s*'(forest_[a-z0-9_]+)'/g;
    let m;
    while ((m = spRe.exec(fv)) !== null) {
      addRef(`models/trees/${m[1]}.glb`, 'src/world/forest_vegetation.js');
    }
  }

  // Include all models/**/manifest.json files and their referenced model files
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

console.log('\n=== WAVE 52 — 24/7 DEPLOY & PRODUCTION SERVER VERIFICATION ===');

// ---------------------------------------------------------------------------
// 1. Deploy artifacts exist & parse cleanly
// ---------------------------------------------------------------------------
await test('package.json exists, parses cleanly, zero external runtime dependencies', () => {
  const pkgPath = path.join(ROOT, 'package.json');
  assert.ok(fs.existsSync(pkgPath), 'package.json missing');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  assert.equal(pkg.name, 'aether-hunters');
  assert.equal(pkg.version, '1.0.0');
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, 'module');
  assert.ok(pkg.engines && /20/.test(pkg.engines.node), 'engines.node >= 20 required');
  assert.equal(pkg.scripts?.start, 'node play.mjs --prod');
  assert.equal(pkg.scripts?.dev, 'node play.mjs');
  assert.equal(pkg.scripts?.test, 'node test-watch.mjs --once');
  assert.equal(pkg.scripts?.['test:deploy'], 'node scripts/test_deploy_247.mjs');
  assert.equal(pkg.scripts?.push, 'node push-github.mjs');
  assert.deepEqual(pkg.dependencies || {}, {}, 'dependencies must be empty {} for fast cloud builds');
});

await test('.github/workflows/deploy-pages.yml stages web runtime into _site and uses official Pages actions', () => {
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
  assert.match(wf, /cp anime_open_world_rpg\.html _site\/index\.html/);
  assert.match(wf, /cp anime_open_world_rpg\.html _site\/anime_open_world_rpg\.html/);
  assert.match(wf, /_site\/src/);
  assert.match(wf, /_site\/models/);
  assert.match(wf, /_site\/\.nojekyll/);
  assert.match(wf, /actions\/upload-pages-artifact@v3/);
  assert.match(wf, /path:\s*_site/);
  assert.match(wf, /actions\/deploy-pages@v4/);
});

await test('render.yaml configures 1-click Render Node Web Service with /healthz', () => {
  const rPath = path.join(ROOT, 'render.yaml');
  assert.ok(fs.existsSync(rPath), 'render.yaml missing');
  const txt = fs.readFileSync(rPath, 'utf8');
  assert.match(txt, /type:\s*web/);
  assert.match(txt, /buildCommand:\s*""/);
  assert.match(txt, /startCommand:\s*"?npm start"?/);
  assert.match(txt, /healthCheckPath:\s*\/healthz/);
  assert.match(txt, /key:\s*NODE_ENV/);
  assert.match(txt, /value:\s*production/);
});

await test('Dockerfile uses node:22-alpine, copies runtime, exposes 8080, HEALTHCHECK /healthz', () => {
  const dPath = path.join(ROOT, 'Dockerfile');
  assert.ok(fs.existsSync(dPath), 'Dockerfile missing');
  const txt = fs.readFileSync(dPath, 'utf8');
  assert.match(txt, /^FROM node:22-alpine/m);
  for (const required of ['package.json', 'play.mjs', 'index.html', 'anime_open_world_rpg.html', 'src/', 'models/']) {
    assert.ok(txt.includes(required), `Dockerfile must copy ${required}`);
  }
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
// 2. Live Production Server (`PORT=0 node play.mjs --prod`) Verification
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
    await test('GET /healthz returns 200 application/json with mode=prod and version=1.0.0', async () => {
      const res = await httpRequest(srv.port, '/healthz');
      assert.equal(res.status, 200);
      assert.match(String(res.headers['content-type'] || ''), /application\/json/i);
      const data = JSON.parse(res.body.toString('utf8'));
      assert.equal(data.ok, true);
      assert.equal(data.mode, 'prod');
      assert.equal(data.version, '1.0.0');
      assert.equal(typeof data.uptimeSec, 'number');
    });

    let rootEtag = '';
    for (const htmlRoute of ['/', '/index.html', '/anime_open_world_rpg.html']) {
      await test(`GET ${htmlRoute} returns 200 gzipped raw game HTML with ZERO /__reload or ?god injection`, async () => {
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
      '/models/DrakeTheTrader%20(1).vrm'
    ]) {
      await test(`GET ${modelUrl} returns 200 with immutable cache and valid glTF header`, async () => {
        const res = await httpRequest(srv.port, modelUrl, { maxBodyBytes: 16 });
        assert.equal(res.status, 200);
        const len = Number(res.headers['content-length']);
        assert.ok(len > 1_000_000, `Expected ${modelUrl} > 1MB, got ${len}`);
        assert.match(String(res.headers['cache-control'] || ''), /public,\s*max-age=604800,\s*immutable/);
        assert.equal(res.body.subarray(0, 4).toString('ascii'), 'glTF', `${modelUrl} must start with glTF binary header`);
      });
    }

    await test('GET /__reload is disabled (404) in --prod mode', async () => {
      const res = await httpRequest(srv.port, '/__reload');
      assert.equal(res.status, 404);
    });

    await test('Path traversal attacks and root server files are strictly blocked (403 / 404)', async () => {
      for (const attack of ['/../package.json', '/src/../play.mjs', '/models/%2e%2e/play.mjs', '/src/%2e%2e/package.json']) {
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
// 3. Case-Sensitive Static Asset Scan + Git Inclusion Coverage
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

  // Also ensure critical deploy + snow + space-named files are verified explicitly
  for (const mustHave of [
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

  // Verify core deploy files are NOT gitignored
  for (const deployFile of [
    'package.json',
    'play.mjs',
    'index.html',
    '.nojekyll',
    'anime_open_world_rpg.html',
    '.github/workflows/deploy-pages.yml',
    'render.yaml',
    'Dockerfile'
  ]) {
    if (!gitFiles.has(deployFile)) {
      missingGit.push(`${deployFile} (deploy artifact ignored by .gitignore!)`);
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

console.log('\n--- SUMMARY ---');
if (metrics.htmlRawBytes && metrics.htmlGzipBytes) {
  const pct = ((1 - metrics.htmlGzipBytes / metrics.htmlRawBytes) * 100).toFixed(1);
  console.log(`  Prod cold boot: ${metrics.prodBootMs}ms | HTML: ${(metrics.htmlRawBytes / 1024).toFixed(1)} KB -> ${(metrics.htmlGzipBytes / 1024).toFixed(1)} KB gzip (-${pct}%)`);
}
if (metrics.verifiedAssets) {
  console.log(`  Case-sensitive runtime assets verified: ${metrics.verifiedAssets}/${metrics.verifiedAssets} (0 missing, 0 gitignored; ${metrics.gitIncludedFiles} total git-included files)`);
}
console.log(`  Result: ${passed} PASS, ${failed} FAIL\n`);

process.exit(failed ? 1 : 0);
