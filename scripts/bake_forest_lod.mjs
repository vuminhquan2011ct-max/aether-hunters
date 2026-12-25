// Run node scripts/bake_forest_lod.mjs after extracting the unit-height forest GLBs.
// Requires Chrome, playwright-core and sharp. No HTTP server or external assets.
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const trees = ['forest_oak', 'forest_wild', 'forest_tree', 'forest_banyan', 'forest_ancient', 'pine_tree'];
const base = new URL('../models/trees/', import.meta.url);
const vendor = new URL('../src/vendor/three/', import.meta.url);
const files = new Map([
  ['/three.js', new URL('build/three.module.min.js', vendor)],
  ['/loaders/GLTFLoader.js', new URL('examples/jsm/loaders/GLTFLoader.js', vendor)],
  ['/utils/BufferGeometryUtils.js', new URL('examples/jsm/utils/BufferGeometryUtils.js', vendor)],
  ...trees.map(name => ['/' + name + '.glb', new URL(name + '.glb', base)]),
]);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  await page.route('**/*', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/three.js"}}</script>',
    });
    if (!files.has(path)) return route.abort();
    return route.fulfill({
      contentType: path.endsWith('.js') ? 'text/javascript' : 'model/gltf-binary',
      body: await readFile(files.get(path)),
    });
  });
  await page.goto('http://forest-bake.localhost/');
  const data = await page.evaluate(async names => {
    const THREE = await import('three');
    const { GLTFLoader } = await import('/loaders/GLTFLoader.js');
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    // Bake at twice final resolution, then downsample with premultiplied alpha.
    renderer.setSize(3072, 1024);
    renderer.autoClear = false;
    const camera = new THREE.OrthographicCamera(-1.05, 1.05, 1.025, -0.025, 0.1, 10);
    camera.position.z = 3;
    const loader = new GLTFLoader();
    const models = await Promise.all(names.map(name => loader.loadAsync('/' + name + '.glb')));
    renderer.setClearColor(0, 0);
    renderer.clear();
    for (const [i, { scene }] of models.entries()) {
      const sun = new THREE.DirectionalLight(0xfff0c8, 1.55);
      sun.position.set(-3, 5, 4);
      scene.add(sun, new THREE.HemisphereLight(0xe6f5ff, 0x82946e, 1.45));
      scene.traverse(node => {
        if (!node.isMesh) return;
        const mat = node.material;
        if (mat.transparent) {
          mat.transparent = false;
          mat.depthWrite = true;
          mat.alphaTest = 0.35;
        }
      });
      renderer.setViewport(i % 3 * 1024, (1 - Math.floor(i / 3)) * 512, 1024, 512);
      renderer.render(scene, camera);
    }
    return renderer.domElement.toDataURL().split(',')[1];
  }, trees);

  const { data: rgba, info } = await sharp(Buffer.from(data, 'base64'))
    .resize(1536, 512).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // A failed WebGL render must not replace a working atlas with empty tiles.
  for (const [i, name] of trees.entries()) {
    const offset = i % 3 * 512 + Math.floor(i / 3) * 256 * info.width;
    let solid = 0;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) {
      if (rgba[(offset + y * info.width + x) * 4 + 3] < 64) continue;
      if (!x || !y || x === 511 || y === 255) throw new Error(name + ': clipped silhouette');
      solid++;
    }
    if (!solid) throw new Error(name + ': empty tile');
  }
  // Extrude edge colours into the invisible margin for smooth alpha-tested mipmaps.
  const pixels = new Uint32Array(rgba.buffer, rgba.byteOffset, rgba.byteLength / 4);
  for (let pass = 0; pass < 3; pass++) {
    const source = pixels.slice();
    for (let i = 0; i < pixels.length; i++) {
      if (source[i]) continue;
      const neighbour = source[i - 1] || source[i + 1] || source[i - info.width] || source[i + info.width];
      pixels[i] = neighbour & 0x00ffffff;
    }
  }
  // Resize reports that it used premultiplication internally, but the returned
  // bytes are straight RGBA. Do not unpremultiply them again at the leaf edges.
  const { width, height, channels } = info;
  const png = await sharp(rgba, { raw: { width, height, channels } }).png({ compressionLevel: 9 }).toBuffer();
  await writeFile(new URL('forest_lod.png', base), png);
  console.log('forest_lod.png:', info.width, 'x', info.height, png.length, 'bytes');
} finally {
  await browser.close();
}
