// Pad the corners of upholstered surfaces instead of stretching a sharp cube.
export function cushionGeometry(T) {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3);
  const { position, normal } = g.attributes;
  const p = new T.Vector3(), core = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    core.copy(p).multiplyScalar(3).clampScalar(-0.37, 0.37);
    p.set(Math.abs(p.x) < 0.4 ? core.x : p.x, Math.abs(p.y) < 0.4 ? core.y : p.y,
      Math.abs(p.z) < 0.4 ? core.z : p.z).sub(core);
    const len = p.length();
    if (len > 1e-6) p.divideScalar(len);
    else p.set(0, 1, 0);
    normal.setXYZ(i, p.x, p.y, p.z);
    p.multiplyScalar(0.13).add(core);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  return g;
}

// One shared print atlas: evocative anime art pieces and clean wayfinding.
// Per-building brand names, directories, and floor plaques are painted dynamically.
const prints = ['cafe', 'books', 'hotel', 'gallery', 'art1', 'art2', 'art3',
  'stairs', 'lift0', 'lift1', 'tea', 'library', 'suite', 'studio', 'sky'];

const ART_PALETTES = [
  ['#4e2a24', '#ffc77d', '#8e4532'], // warm roast / sunrise
  ['#163a39', '#b8e8cc', '#2c6862'], // botanical / library
  ['#182846', '#f2cf84', '#2e4978'], // midnight gold / lounge
  ['#2b2248', '#8ce3ff', '#5b3f8a'], // atelier / skyline
];

function paint(g, i) {
  const [ink, gold, mid] = ART_PALETTES[i % 4];
  const rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const circle = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); };
  function text(s, y, size, c, font = 'Segoe UI') {
    g.fillStyle = c; g.textAlign = 'center'; g.font = 'bold ' + size + 'px "' + font + '"';
    g.fillText(s, 256, y, 460);
  }
  rect(0, 0, 512, 384, ink);
  if (i >= 7) {
    // Overhead wayfinding plaques (3:1 aspect ratio).
    rect(0, 0, 512, 384, '#141e2e');
    rect(8, 12, 496, 360, '#d2aa6d'); rect(12, 21, 488, 342, '#141e2e');
    const names = [
      'CẦU THANG', 'THANG MÁY', 'THANG MÁY',
      'KHÔNG GIAN TẦNG 2', 'PHÒNG ĐỌC', 'SẢNH NGHỈ', 'PHÒNG TRƯNG BÀY', 'SẢNH TRÊN CAO',
    ];
    const subs = [
      '01   ↕   02', 'SẢNH THANG MÁY', 'SẢNH THANG MÁY',
      'T Ầ N G    0 2', 'T Ầ N G    0 2', 'T Ầ N G    0 2', 'T Ầ N G    0 2', 'Đ À I   Q U A N   S Á T',
    ];
    g.scale(1, 1.64);
    text(names[i - 7] || 'THANG MÁY', 107, 54, '#fff2cd');
    text(subs[i - 7] || 'T Ầ N G    0 2', 183, 40, '#84edd7');
    return;
  }
  const art = i >= 4;
  const sky = g.createLinearGradient(0, 0, 0, 320);
  sky.addColorStop(0, [ink, '#9d4a44', '#163f6b', '#3b4a3d'][art ? i - 3 : 0]);
  sky.addColorStop(0.58, mid);
  sky.addColorStop(1, art ? ['#ffce9b', '#c6e2df', '#f0ca78'][i - 4] : gold);
  rect(0, 0, 512, 384, sky);
  const x = [370, 136, 360, 168, 345, 234, 126][i];
  circle(x, 118, 78, '#ffebc333');
  circle(x, 118, 56, '#fff2cb');
  // Layered anime mountain & city horizon silhouette
  for (let j = 0; j < 4; j++) {
    g.beginPath(); g.moveTo(0, 384);
    for (let k = 0; k <= 512; k += 4) {
      const a = k * 0.014 + i * 0.8 + j * 1.46;
      g.lineTo(k, 165 + j * 46 + Math.sin(a) * 34 + Math.sin(a * 2.7) * 14 + Math.sin(a * 19) * 2.5);
    }
    g.lineTo(512, 384); g.closePath();
    g.fillStyle = [ink + '44', ink + '88', ink + 'cc', ink][j]; g.fill();
  }
  // Subtle geometric gold/ivory accent arcs
  for (let j = 0; j < 8; j++) {
    const bx = 256 + Math.cos(i + j * 2) * 72, by = 48 + j * 9;
    g.beginPath(); g.moveTo(bx - 9, by); g.quadraticCurveTo(bx - 3, by, bx, by + 5);
    g.quadraticCurveTo(bx + 4, by, bx + 10, by - 1); g.lineWidth = 2.4; g.strokeStyle = '#fff9dc'; g.stroke();
  }
  if (!art) {
    // Minimal decorative skyline spire motif instead of hardcoded shop names
    g.strokeStyle = gold;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(46, 336); g.lineTo(466, 336);
    g.stroke();
    circle(256, 336, 6, gold);
  }
  g.lineWidth = 3; g.strokeStyle = '#ffe5aa'; g.strokeRect(13, 13, 486, 358);
}

export function createPrints(T) {
  let map = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 2048; c.height = 1536;
    const g = c.getContext('2d');
    prints.forEach((id, i) => {
      g.save(); g.translate(i % 4 * 512, Math.floor(i / 4) * 384);
      g.beginPath(); g.rect(0, 0, 512, 384); g.clip(); paint(g, i); g.restore();
    });
    map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
  }
  const material = new T.MeshBasicMaterial({ map, toneMapped: false });
  // Instance red encodes the atlas tile. Reset tint after reading it in the vertex stage.
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      #ifdef USE_MAP
        float tile = floor(instanceColor.r + 0.5);
        vMapUv = (vec2(mod(tile, 4.), 3. - floor(tile / 4.)) + mix(vec2(0.006), vec2(0.994), uv)) * 0.25;
      #endif`).replace('#include <color_vertex>', 'vColor = vec3(1.0);');
  };
  return { material, tile: id => Math.max(0, prints.indexOf(id)) };
}

// Project grain and mineral veining in metres, not stretched box UVs. Use one
// repeatable noise texture for all finishes, at independent frequencies.
export function createFinishes(T) {
  const data = new Uint8Array(256 * 256);
  let seed = 71257;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const noise = new T.DataTexture(data, 256, 256, T.RedFormat);
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.generateMipmaps = true;
  noise.minFilter = T.LinearMipMapLinearFilter;
  noise.magFilter = T.LinearFilter;
  noise.needsUpdate = true;
  const effects = {
    wood: `float wave = grain(p * vec2(0.012, 0.08));
           float line = sin(p.y * 166. + wave * 5. + 1.6 * sin(p.x * 2.));
           float detail = 1. - smoothstep(.006, .024, fwidth(p.y));
           diffuseColor.rgb *= 0.79 + 0.21 * wave + 0.085 * line * detail + 0.19 * grain(p * vec2(.04,.82));`,
    stone: `float vein = grain(p * .005) + .24 * grain(p * .02) + .06 * grain(p * .12);
            diffuseColor.rgb *= .91 + .17 * grain(p * .26) - .19 * exp(-abs(vein - .67) * 42.);`,
    fabric: `float weave = sin(470. * p.x) * sin(450. * p.y);
             diffuseColor.rgb *= .81 + .33 * grain(p * .84) + .08 * weave * (1. - smoothstep(.001,.007,length(fwidth(p))));`,
    matte: '',
    metal: 'diffuseColor.rgb *= 0.92 + 0.16 * grain(p * vec2(.02, 1.2));',
  };
  function surface(kind) {
    const m = kind === 'metal' ? new T.MeshPhongMaterial({ specular: 0xffe1ae, shininess: 38 }) :
      new T.MeshLambertMaterial();
    m.customProgramCacheKey = () => 'metroFinish_v2_' + kind;
    m.onBeforeCompile = shader => {
      shader.uniforms.uNoise = { value: noise };
      const varyings = 'varying vec3 vRoom;\nvarying vec3 vAxis;\n';
      shader.vertexShader = varyings + shader.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
        vRoom = (instanceMatrix * vec4(position, 1.0)).xyz;
        vec3 nrm = mat3(instanceMatrix) * normal;
        vAxis = abs(nrm / max(length(nrm), 0.0001));`);
      shader.fragmentShader = varyings + 'uniform sampler2D uNoise;\nfloat grain(vec2 p){return texture2D(uNoise,p).r;}\n' + shader.fragmentShader;
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 p = vAxis.y > .6 ? vRoom.xz : (vAxis.x > .6 ? vRoom.zy : vRoom.xy);
        ${effects[kind]}`).replace('#include <opaque_fragment>', `
        float localH = vRoom.y < 4.75 ? vRoom.y
          : (vRoom.y < 10.5 ? (vRoom.y - 4.8) : mod(max(0.0, vRoom.y - 11.0), 4.0));
        float height = max(0.0, localH);
        vec2 pools = vec2(vRoom.x, mod(vRoom.z + 4., 8.) - 4.);
        float edge = abs(vRoom.x) - 5.;
        float warm = exp(-0.11 * dot(pools, pools)) + 0.54 * exp(-0.35 * edge * edge);
        float skyBoost = step(10.5, vRoom.y);
        vec3 ambTint = mix(vec3(0.32, 0.27, 0.25), vec3(0.38, 0.40, 0.46), skyBoost);
        outgoingLight += diffuseColor.rgb * (ambTint + vec3(0.55, 0.38, 0.17) * warm);
        outgoingLight *= mix(0.58, 1.0, max(vAxis.y, smoothstep(0.0, 0.6, height)));
        #include <opaque_fragment>`);
    };
    return m;
  }
  const materials = Object.fromEntries(Object.keys(effects).map(k => [k, surface(k)]));
  materials.glow = new T.MeshBasicMaterial();
  materials.glass = new T.MeshPhongMaterial({ transparent: true, opacity: 0.22,
    depthWrite: false, specular: 0x9acee9, shininess: 52 });
  return { materials, noise };
}
