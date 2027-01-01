// node scripts/test_character_select.mjs
// Wave 32 Verification Suite — 3D Character Selection Studio & Universal VRM/GLB Pipeline:
//   1. Static, Asset & ANGLE/D3D11 Safety (CHARACTER_ROSTER disk assets w/ %20 decoding,
//      0 unguarded pow( in character_roster.js & character_select.js, HTML / play.mjs / test-watch.mjs wiring)
//   2. Avatar Engine & Pedestal (detectAvatarFormat, createCustomCharacterEntry, createPreviewPedestal
//      with 0 raw pow( in live ShaderMaterials + 60-frame update + dispose, loadAvatarModel across
//      mock VRM 0.x, mock VRM 1.0, rigged humanoid GLB, animated GLB with AnimationMixer, unrigged static GLB,
//      60-frame updateGLB across idle/run/jump/slash/sit/crawl, all 4 applyPreviewPose states, disposeAvatarHandle)
//   3. UI Controller Headless Contract (createCharacterSelectUI in Node without DOM) &
//      Locomotion GLB Mount Hook (createLocomotionController with getAvatar mounting hero.sword & hero.scabbard)

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(SCRIPT_DIR, '..');

const threeUrl = new URL('../src/vendor/three/build/three.module.min.js', import.meta.url);
const hooks = registerHooks({
  resolve(specifier, ctx, next) {
    return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, ctx);
  }
});

const THREE = await import(threeUrl);
const {
  CHARACTER_ROSTER,
  detectAvatarFormat,
  createCustomCharacterEntry,
  loadAvatarModel,
  applyPreviewPose,
  createPreviewPedestal,
  disposeAvatarHandle
} = await import('../src/world/character_roster.js');
const { createCharacterSelectUI } = await import('../src/world/character_select.js');
const { createLocomotionController } = await import('../src/world/locomotion.js');
hooks.deregister();

const VRM_BONE_NAMES = [
  'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
  'leftShoulder', 'rightShoulder',
  'leftUpperArm', 'leftLowerArm', 'leftHand',
  'rightUpperArm', 'rightLowerArm', 'rightHand',
  'leftUpperLeg', 'leftLowerLeg', 'leftFoot',
  'rightUpperLeg', 'rightLowerLeg', 'rightFoot',
  'rightThumbProximal', 'rightThumbIntermediate', 'rightThumbDistal',
  'rightIndexProximal', 'rightIndexIntermediate', 'rightIndexDistal',
  'rightMiddleProximal', 'rightMiddleIntermediate', 'rightMiddleDistal',
  'rightRingProximal', 'rightRingIntermediate', 'rightRingDistal',
  'rightLittleProximal', 'rightLittleIntermediate', 'rightLittleDistal',
  'leftThumbProximal', 'leftThumbIntermediate', 'leftThumbDistal',
  'leftIndexProximal', 'leftIndexIntermediate', 'leftIndexDistal',
  'leftMiddleProximal', 'leftMiddleIntermediate', 'leftMiddleDistal',
  'leftRingProximal', 'leftRingIntermediate', 'leftRingDistal',
  'leftLittleProximal', 'leftLittleIntermediate', 'leftLittleDistal'
];

const PREVIEW_POSES = ['idle', 'ready', 'wave', 'dance'];

/** Count unguarded GLSL pow( calls (ignores JS Math.pow( and comments; in pure GLSL flags ANY raw pow(). */
function findUnguardedPow(source, strictRawGLSL = false) {
  const hits = [];
  const re = /\bpow\s*\(/g;
  let m;
  while ((m = re.exec(source)) !== null) {
    const idx = m.index;
    if (!strictRawGLSL && idx >= 5 && source.slice(idx - 5, idx) === 'Math.') continue;
    const lineStart = source.lastIndexOf('\n', idx) + 1;
    const linePrefix = source.slice(lineStart, idx).trim();
    if (linePrefix.startsWith('//') || linePrefix.startsWith('*')) continue;
    if (strictRawGLSL) {
      const lineNo = source.slice(0, idx).split('\n').length;
      hits.push({ lineNo, snippet: source.slice(Math.max(0, idx - 20), idx + 44).replace(/\s+/g, ' ') });
      continue;
    }
    const after = source.slice(idx + m[0].length, idx + m[0].length + 64);
    const isGuarded = /^\s*max\s*\([^,]+,\s*0?\.\d+/.test(after);
    if (!isGuarded) {
      const lineNo = source.slice(0, idx).split('\n').length;
      hits.push({ lineNo, snippet: source.slice(Math.max(0, idx - 20), idx + 44).replace(/\s+/g, ' ') });
    }
  }
  return hits;
}

function isDescendantOf(child, ancestor) {
  let cur = child;
  while (cur) {
    if (cur === ancestor) return true;
    cur = cur.parent;
  }
  return false;
}

function assertObjectTreeFinite(root, label) {
  assert.ok(root, `Expected root Object3D for ${label}`);
  root.updateMatrixWorld(true);
  let nodeCount = 0;
  root.traverse((obj) => {
    nodeCount++;
    for (let i = 0; i < 16; i++) {
      assert.ok(
        Number.isFinite(obj.matrixWorld.elements[i]),
        `Non-finite matrixWorld[${i}] on "${obj.name || obj.type}" (${label})`
      );
    }
    if (obj.position) {
      assert.ok(
        Number.isFinite(obj.position.x) && Number.isFinite(obj.position.y) && Number.isFinite(obj.position.z),
        `Non-finite position on "${obj.name || obj.type}" (${label})`
      );
    }
    if (obj.rotation) {
      assert.ok(
        Number.isFinite(obj.rotation.x) && Number.isFinite(obj.rotation.y) && Number.isFinite(obj.rotation.z),
        `Non-finite rotation on "${obj.name || obj.type}" (${label})`
      );
    }
    if (obj.quaternion) {
      assert.ok(
        Number.isFinite(obj.quaternion.x) && Number.isFinite(obj.quaternion.y) &&
        Number.isFinite(obj.quaternion.z) && Number.isFinite(obj.quaternion.w),
        `Non-finite quaternion on "${obj.name || obj.type}" (${label})`
      );
    }
    if (obj.scale) {
      assert.ok(
        Number.isFinite(obj.scale.x) && Number.isFinite(obj.scale.y) && Number.isFinite(obj.scale.z),
        `Non-finite scale on "${obj.name || obj.type}" (${label})`
      );
    }
  });
  return nodeCount;
}

function assertMountsAttached(handle, label) {
  for (const key of ['swordMount', 'sayaMount', 'scarfMount', 'visionMount']) {
    const m = handle[key];
    assert.ok(m && m.isObject3D, `${label}: missing ${key}`);
    assert.ok(m.parent, `${label}: ${key} must have a parent`);
    assert.ok(isDescendantOf(m, handle.root), `${label}: ${key} must be attached inside handle.root`);
    const wp = new THREE.Vector3();
    const ws = new THREE.Vector3();
    handle.root.updateMatrixWorld(true);
    m.getWorldPosition(wp);
    m.getWorldScale(ws);
    assert.ok(
      Number.isFinite(wp.x) && Number.isFinite(wp.y) && Number.isFinite(wp.z),
      `${label}: ${key} worldPosition non-finite`
    );
    assert.ok(
      Number.isFinite(ws.x) && Number.isFinite(ws.y) && Number.isFinite(ws.z) &&
      Math.abs(ws.x) > 0.05 && Math.abs(ws.y) > 0.05 && Math.abs(ws.z) > 0.05,
      `${label}: ${key} worldScale invalid (${ws.x}, ${ws.y}, ${ws.z})`
    );
  }
}

function assertGroundedAndNormalized(handle, expectedHeight, label, tolY = 0.01, tolH = 0.04) {
  handle.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(handle.root);
  assert.ok(!box.isEmpty(), `${label}: bounding box must not be empty`);
  const minY = box.min.y;
  const h = box.max.y - box.min.y;
  assert.ok(
    Math.abs(minY) <= tolY,
    `${label}: expected grounded min.y ≈ 0 (±${tolY}), got ${minY}`
  );
  assert.ok(
    Math.abs(h - expectedHeight) <= tolH,
    `${label}: expected normalized height ≈ ${expectedHeight} (±${tolH}), got ${h}`
  );
  return { minY, height: h };
}

/** Build a realistic mock VRM (version '0' or '1') with 50 bones, mesh, expressions & disposal tracking. */
function makeMockVRMEnv(version = '0') {
  const vrmScene = new THREE.Group();
  vrmScene.name = `mock_vrm_v${version}`;

  const hb = {};
  for (const nm of VRM_BONE_NAMES) {
    const bone = new THREE.Object3D();
    bone.name = nm;
    hb[nm] = bone;
  }

  // Build plausible hierarchy
  hb.hips.position.set(0.35, 1.25, -0.25); // Deliberately offset off-origin to test centering & grounding!
  vrmScene.add(hb.hips);
  hb.hips.add(hb.spine);
  hb.spine.add(hb.chest);
  hb.chest.add(hb.upperChest);
  hb.upperChest.add(hb.neck);
  hb.neck.add(hb.head);

  hb.upperChest.add(hb.rightShoulder, hb.leftShoulder);
  hb.rightShoulder.add(hb.rightUpperArm);
  hb.rightUpperArm.add(hb.rightLowerArm);
  hb.rightLowerArm.add(hb.rightHand);
  hb.leftShoulder.add(hb.leftUpperArm);
  hb.leftUpperArm.add(hb.leftLowerArm);
  hb.leftLowerArm.add(hb.leftHand);

  hb.hips.add(hb.rightUpperLeg, hb.leftUpperLeg);
  hb.rightUpperLeg.add(hb.rightLowerLeg);
  hb.rightLowerLeg.add(hb.rightFoot);
  hb.leftUpperLeg.add(hb.leftLowerLeg);
  hb.leftLowerLeg.add(hb.leftFoot);

  // Attach fingers to hands
  for (const nm of VRM_BONE_NAMES) {
    if (nm.startsWith('right') && !hb[nm].parent) hb.rightHand.add(hb[nm]);
    if (nm.startsWith('left') && !hb[nm].parent) hb.leftHand.add(hb[nm]);
  }

  // Body + Face meshes spanning y in [0.40, 2.00] (raw height = 1.60, lifted +0.40 off ground)
  let geoDisposed = 0;
  let matDisposed = 0;
  let texDisposed = 0;
  const mockTex = { isTexture: true, dispose() { texDisposed++; } };
  const bodyGeo = new THREE.BoxGeometry(0.42, 1.60, 0.28);
  const origGeoDispose = bodyGeo.dispose.bind(bodyGeo);
  bodyGeo.dispose = () => { geoDisposed++; origGeoDispose(); };

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x88ccff });
  bodyMat.map = mockTex;
  const origMatDispose = bodyMat.dispose.bind(bodyMat);
  bodyMat.dispose = () => { matDisposed++; origMatDispose(); };

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.name = 'BodyMesh';
  bodyMesh.position.set(0.35, 1.20, -0.25); // min.y = 0.40, max.y = 2.00
  vrmScene.add(bodyMesh);

  const faceGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const faceMat = new THREE.MeshStandardMaterial({ color: 0xffe4d4 });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.name = 'Face_Skin';
  faceMesh.position.set(0.35, 1.85, -0.25);
  vrmScene.add(faceMesh);

  const exprValues = { blink: 0, happy: 0, angry: 0, aa: 0 };
  let vrmUpdates = 0;
  const vrm = {
    meta: { metaVersion: version },
    scene: vrmScene,
    humanoid: {
      getNormalizedBoneNode(name) {
        return hb[name] || null;
      }
    },
    expressionManager: {
      values: exprValues,
      getExpression(name) {
        return Object.prototype.hasOwnProperty.call(exprValues, name) ? { name } : null;
      },
      setValue(name, val) {
        assert.ok(Number.isFinite(val), `VRM v${version} expression "${name}" non-finite: ${val}`);
        exprValues[name] = val;
      }
    },
    lookAt: { target: null },
    update(dt) {
      assert.ok(Number.isFinite(dt) && dt > 0 && dt <= 0.04 + 1e-9, `VRM v${version} update dt out of range: ${dt}`);
      vrmUpdates++;
    }
  };

  const calls = {
    registeredPlugin: 0,
    removeUnnecessaryVertices: 0,
    combineSkeletons: 0,
    rotateVRM0: 0,
    deepDispose: 0,
    enhanceVRMTextures: 0
  };

  class MockVRMLoaderPlugin {
    constructor(parser) { this.parser = parser; }
  }
  const VRMUtils = {
    removeUnnecessaryVertices() { calls.removeUnnecessaryVertices++; },
    combineSkeletons() { calls.combineSkeletons++; },
    rotateVRM0() { calls.rotateVRM0++; },
    deepDispose() { calls.deepDispose++; }
  };

  class MockGLTFLoader {
    register(cb) {
      calls.registeredPlugin++;
      cb({ mock: true });
    }
    async loadAsync(_url) {
      return { scene: vrmScene, userData: { vrm } };
    }
  }

  return {
    GLTFLoader: MockGLTFLoader,
    importVRM: async () => ({ VRMLoaderPlugin: MockVRMLoaderPlugin, VRMUtils }),
    enhanceVRMTextures: () => { calls.enhanceVRMTextures++; },
    VRMUtils,
    vrm,
    calls,
    getStats: () => ({ vrmUpdates, geoDisposed, matDisposed, texDisposed, exprValues: { ...exprValues } })
  };
}

/** Build a rigged humanoid GLB (tiny FBX 0.01 scale, rotated backwards to test auto-facing & inverse-scale mounts). */
function makeMockRiggedGLB({ animated = false, scaleFactor = 0.01, backwards = true } = {}) {
  const model = new THREE.Group();
  model.name = animated ? 'mock_animated_glb' : 'mock_rigged_glb';
  model.scale.setScalar(scaleFactor);
  if (backwards) {
    // Rotate model 180 deg around Y so computeAutoFacingYaw has to normalize it!
    model.rotation.y = Math.PI;
  }

  const pfx = animated ? 'mixamorig' : 'mixamorig:';
  const mkBone = (name, x, y, z, parent) => {
    const b = new THREE.Bone();
    b.name = `${pfx}${name}`;
    b.position.set(x, y, z);
    if (parent) parent.add(b);
    return b;
  };

  // Centimeter-scale humanoid skeleton (height ~180 units -> * 0.01 = 1.80m)
  const hips = mkBone('Hips', 0, 95, 0, model);
  const spine = mkBone('Spine', 0, 14, 0, hips);
  const chest = mkBone('Spine1', 0, 16, 0, spine);
  const upperChest = mkBone('Spine2', 0, 16, 0, chest);
  const neck = mkBone('Neck', 0, 14, 0, upperChest);
  const head = mkBone('Head', 0, 12, 0, neck);

  // Arms in horizontal T-pose to also verify T-pose drop detection
  const lSh = mkBone('LeftShoulder', 8, 10, 0, upperChest);
  const lUpArm = mkBone('LeftArm', 12, 0, 0, lSh);
  const lLoArm = mkBone('LeftForeArm', 28, 0, 0, lUpArm);
  const lHand = mkBone('LeftHand', 26, 0, 0, lLoArm);

  const rSh = mkBone('RightShoulder', -8, 10, 0, upperChest);
  const rUpArm = mkBone('RightArm', -12, 0, 0, rSh);
  const rLoArm = mkBone('RightForeArm', -28, 0, 0, rUpArm);
  const rHand = mkBone('RightHand', -26, 0, 0, rLoArm);

  const lUpLeg = mkBone('LeftUpLeg', 10, -4, 0, hips);
  const lLoLeg = mkBone('LeftLeg', 0, -44, 0, lUpLeg);
  const lFoot = mkBone('LeftFoot', 0, -44, 0, lLoLeg);

  const rUpLeg = mkBone('RightUpLeg', -10, -4, 0, hips);
  const rLoLeg = mkBone('RightLeg', 0, -44, 0, rUpLeg);
  const rFoot = mkBone('RightFoot', 0, -44, 0, rLoLeg);

  // Add a Sketchfab-style duplicate leaf noise node to confirm skeleton discovery ignores it
  const dupLeaf = new THREE.Object3D();
  dupLeaf.name = 'Bip001 L Thigh_04_0';
  lUpLeg.add(dupLeaf);

  let geoDisposed = 0;
  let matDisposed = 0;
  const bodyGeo = new THREE.BoxGeometry(44, 180, 26);
  const origGeoDisp = bodyGeo.dispose.bind(bodyGeo);
  bodyGeo.dispose = () => { geoDisposed++; origGeoDisp(); };
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x050506,
    metalness: 0.96,
    roughness: 0.08
  });
  const origMatDisp = bodyMat.dispose.bind(bodyMat);
  bodyMat.dispose = () => { matDisposed++; origMatDisp(); };

  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.name = 'KnightArmor';
  bodyMesh.position.set(12, 110, -8); // min.y = 20 (lifted off floor), max.y = 200 -> raw height 180 * 0.01 = 1.80
  model.add(bodyMesh);

  const animations = [];
  if (animated) {
    const qIdent = [0, 0, 0, 1];
    const qTilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.25, 0.12, 0)).toArray();
    const qSlash = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.85, 0.45, -0.3)).toArray();
    const qDance = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, -0.35, 0.25)).toArray();

    animations.push(
      new THREE.AnimationClip('Idle_Stand', 1.0, [
        new THREE.QuaternionKeyframeTrack(`${pfx}Spine1.quaternion`, [0, 0.5, 1.0], [...qIdent, ...qTilt, ...qIdent])
      ]),
      new THREE.AnimationClip('Walk_Loop', 0.8, [
        new THREE.QuaternionKeyframeTrack(`${pfx}LeftUpLeg.quaternion`, [0, 0.4, 0.8], [...qIdent, ...qTilt, ...qIdent])
      ]),
      new THREE.AnimationClip('Run_Sprint', 0.6, [
        new THREE.QuaternionKeyframeTrack(`${pfx}RightUpLeg.quaternion`, [0, 0.3, 0.6], [...qIdent, ...qTilt, ...qIdent])
      ]),
      new THREE.AnimationClip('Attack_Slash', 0.5, [
        new THREE.QuaternionKeyframeTrack(`${pfx}RightArm.quaternion`, [0, 0.25, 0.5], [...qIdent, ...qSlash, ...qIdent])
      ]),
      new THREE.AnimationClip('Jump_Air', 0.6, [
        new THREE.QuaternionKeyframeTrack(`${pfx}Hips.quaternion`, [0, 0.3, 0.6], [...qIdent, ...qTilt, ...qIdent])
      ]),
      new THREE.AnimationClip('Dance_Emote', 0.8, [
        new THREE.QuaternionKeyframeTrack(`${pfx}Spine2.quaternion`, [0, 0.4, 0.8], [...qIdent, ...qDance, ...qIdent])
      ])
    );
  }

  class MockGLTFLoader {
    register() {}
    async loadAsync(_url) {
      return { scene: model, animations };
    }
  }

  return {
    GLTFLoader: MockGLTFLoader,
    model,
    bodyMat,
    bones: {
      hips, spine, chest, upperChest, neck, head,
      lSh, lUpArm, lLoArm, lHand, rSh, rUpArm, rLoArm, rHand,
      lUpLeg, lLoLeg, lFoot, rUpLeg, rLoLeg, rFoot
    },
    getDisposeCounts: () => ({ geoDisposed, matDisposed })
  };
}

/** Build an unrigged static GLB with dark metallic PBR material to test calibration + wrapper motion. */
function makeMockStaticGLB() {
  const model = new THREE.Group();
  model.name = 'mock_static_glb';

  let geoDisposed = 0;
  let matDisposed = 0;
  const geo = new THREE.CylinderGeometry(0.28, 0.34, 2.40, 12);
  const origGD = geo.dispose.bind(geo);
  geo.dispose = () => { geoDisposed++; origGD(); };

  const mat = new THREE.MeshStandardMaterial({
    color: 0x020203,
    metalness: 0.99,
    roughness: 0.04
  });
  const origMD = mat.dispose.bind(mat);
  mat.dispose = () => { matDisposed++; origMD(); };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'StaticStatue';
  mesh.position.set(-0.6, 1.9, 0.4); // min.y = 0.70, max.y = 3.10 -> raw height 2.40
  model.add(mesh);

  class MockGLTFLoader {
    register() {}
    async loadAsync(_url) {
      return { scene: model, animations: [] };
    }
  }

  return {
    GLTFLoader: MockGLTFLoader,
    model,
    mat,
    getDisposeCounts: () => ({ geoDisposed, matDisposed })
  };
}

/** Exercise 60 frames of updateGLB across idle/run/jump/slash/sit/crawl + all 4 preview poses. */
function exerciseGLBHandle(handle, label) {
  const states = [
    { name: 'idle',  frames: 10, P: { speed: 0, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0, atkDur: 0.35 } },
    { name: 'run',   frames: 10, P: { speed: 8.6, runPh: 0, grounded: true, vy: 0, face: 0, posture: 'stand', atk: 0, atkDur: 0.35 } },
    { name: 'jump',  frames: 10, P: { speed: 4.5, runPh: 2.0, grounded: false, vy: 5.5, face: 0.4, posture: 'stand', atk: 0, atkDur: 0.35 } },
    { name: 'slash', frames: 10, P: { speed: 2.0, runPh: 1.0, grounded: true, vy: 0, face: 0.4, posture: 'stand', atk: 0.35, atkDur: 0.35, atkDir: 1 } },
    { name: 'sit',   frames: 10, P: { speed: 0, runPh: 0, grounded: true, vy: 0, face: 0.4, posture: 'sit', atk: 0, atkDur: 0.35 } },
    { name: 'crawl', frames: 10, P: { speed: 1.6, runPh: 0, grounded: true, vy: 0, face: 0.4, posture: 'crawl', atk: 0, atkDur: 0.35 } }
  ];

  const AP = {
    hipY: 0, hipRy: 0, chRx: 0, chRy: 0, chRz: 0,
    hdRx: 0, hdRy: 0, hdRz: 0,
    rArmX: 0, rArmZ: -1.24, rElY: 0.38,
    lArmX: -0.06, lArmZ: 1.08, lElY: -0.22,
    rLegX: 0, lLegX: 0, rKnee: 0, lKnee: 0
  };

  let t = 0;
  let glbFrames = 0;
  const dt = 1 / 60;

  for (const st of states) {
    const P = { ...st.P };
    for (let f = 0; f < st.frames; f++) {
      t += dt;
      glbFrames++;
      if (st.name === 'run') {
        P.runPh += dt * 11.5;
        P.face += dt * 1.4; // exercise turn banking
        AP.rLegX = Math.sin(P.runPh) * 0.65;
        AP.lLegX = -Math.sin(P.runPh) * 0.65;
        AP.rKnee = -Math.max(0, Math.cos(P.runPh)) * 0.85;
        AP.lKnee = -Math.max(0, -Math.cos(P.runPh)) * 0.85;
      } else if (st.name === 'jump') {
        P.vy -= 18 * dt;
        AP.rLegX = 0.28; AP.lLegX = -0.22; AP.rKnee = -0.55; AP.lKnee = -0.35;
      } else if (st.name === 'slash') {
        P.atk = Math.max(0, P.atk - dt);
        AP.rArmX = 1.15 * Math.sin((f / st.frames) * Math.PI);
        AP.rArmZ = -0.45;
        AP.chRy = 0.55 * Math.sin((f / st.frames) * Math.PI);
      } else if (st.name === 'sit') {
        AP.hipY = -0.42;
      } else if (st.name === 'crawl') {
        P.runPh += dt * 6.0;
        AP.hipY = -0.56;
      } else {
        AP.hipY = 0; AP.chRy = 0; AP.rArmX = 0; AP.rArmZ = -1.24;
        AP.rLegX = 0; AP.lLegX = 0; AP.rKnee = 0; AP.lKnee = 0;
      }
      handle.updateGLB(dt, t, P, AP);
      assertObjectTreeFinite(handle.root, `${label}.updateGLB:${st.name}#${f}`);
    }
  }
  assert.equal(glbFrames, 60, `${label}: expected exactly 60 updateGLB frames`);

  // Edge NaN-input guard check
  handle.updateGLB(NaN, NaN, { speed: NaN, face: NaN, vy: Infinity, atk: NaN }, { rArmZ: NaN, hipY: Infinity });
  assertObjectTreeFinite(handle.root, `${label}.updateGLB:nan_guard`);

  // Exercise all 4 preview poses (15 frames each = 60 frames)
  let poseFrames = 0;
  for (const pose of PREVIEW_POSES) {
    for (let f = 0; f < 15; f++) {
      t += dt;
      poseFrames++;
      applyPreviewPose(handle, pose, t, dt);
      assertObjectTreeFinite(handle.root, `${label}.applyPreviewPose:${pose}#${f}`);
    }
  }
  return { glbFrames, poseFrames };
}

/* ============================================================================
 * PART 1: STATIC, ASSET & ANGLE/D3D11 SAFETY
 * ==========================================================================*/
console.log('--- PART 1: Static, Asset & ANGLE/D3D11 Safety ---');
let builtInAssetCount = 0;
{
  assert.ok(Array.isArray(CHARACTER_ROSTER), 'CHARACTER_ROSTER must be an array');
  assert.ok(CHARACTER_ROSTER.length >= 10, `CHARACTER_ROSTER must have >= 10 entries, got ${CHARACTER_ROSTER.length}`);

  const seenIds = new Set();
  let vrmCount = 0;
  let glbCount = 0;
  let procCount = 0;
  let decodedSpaceAssets = 0;

  for (const entry of CHARACTER_ROSTER) {
    assert.ok(entry && typeof entry.id === 'string' && entry.id.length > 0, 'Roster entry missing valid id');
    assert.ok(!seenIds.has(entry.id), `Duplicate CHARACTER_ROSTER id: ${entry.id}`);
    seenIds.add(entry.id);
    assert.ok(typeof entry.name === 'string' && entry.name.length > 0, `${entry.id}: missing name`);
    assert.match(String(entry.accent || ''), /^#[0-9a-fA-F]{6}$/, `${entry.id}: invalid accent hex "${entry.accent}"`);
    assert.ok(
      entry.stats && Number.isFinite(entry.stats.atk) && Number.isFinite(entry.stats.spd) && Number.isFinite(entry.stats.mag),
      `${entry.id}: invalid stats`
    );

    if (entry.format === 'vrm' || entry.format === 'glb') {
      if (entry.format === 'vrm') vrmCount++;
      else glbCount++;
      assert.ok(typeof entry.url === 'string' && entry.url.length > 0, `${entry.id}: missing file url`);
      if (entry.url.includes('%20')) decodedSpaceAssets++;

      const relUrl = entry.url.replace(/^\.\//, '');
      const decodedRel = decodeURIComponent(relUrl);
      const diskPath = path.resolve(ROOT_DIR, decodedRel);
      assert.ok(
        diskPath.startsWith(ROOT_DIR + path.sep),
        `${entry.id}: resolved path escapes workspace (${diskPath})`
      );
      assert.ok(fs.existsSync(diskPath), `${entry.id}: asset missing on disk: ${diskPath} (url=${entry.url})`);
      const stat = fs.statSync(diskPath);
      assert.ok(stat.isFile() && stat.size > 1024, `${entry.id}: invalid asset file size (${stat.size} B) at ${diskPath}`);

      // Verify binary glTF/GLB magic header ('glTF') for every built-in .vrm and .glb asset
      const fd = fs.openSync(diskPath, 'r');
      const header = Buffer.alloc(4);
      fs.readSync(fd, header, 0, 4, 0);
      fs.closeSync(fd);
      assert.equal(header.toString('utf8'), 'glTF', `${entry.id}: expected 'glTF' magic header in ${diskPath}`);
      builtInAssetCount++;
    } else if (entry.format === 'proc') {
      procCount++;
    } else {
      assert.fail(`Unexpected format "${entry.format}" on entry ${entry.id}`);
    }
  }

  assert.ok(vrmCount >= 7, `Expected >= 7 built-in VRM entries, got ${vrmCount}`);
  assert.ok(glbCount >= 2, `Expected >= 2 built-in GLB entries, got ${glbCount}`);
  assert.ok(procCount >= 1, `Expected >= 1 procedural entry, got ${procCount}`);
  assert.ok(decodedSpaceAssets >= 1, 'Expected at least 1 URI-encoded (%20) built-in asset verified on disk');

  // Audit ANGLE/D3D11 shader safety: 0 unguarded pow( in character_roster.js & character_select.js
  const rosterSrc = await readFile(new URL('../src/world/character_roster.js', import.meta.url), 'utf8');
  const selectSrc = await readFile(new URL('../src/world/character_select.js', import.meta.url), 'utf8');
  const htmlSrc = await readFile(new URL('../anime_open_world_rpg.html', import.meta.url), 'utf8');
  const playSrc = await readFile(new URL('../play.mjs', import.meta.url), 'utf8');
  const watchSrc = await readFile(new URL('../test-watch.mjs', import.meta.url), 'utf8');

  const badPowRoster = findUnguardedPow(rosterSrc, false);
  const badPowSelect = findUnguardedPow(selectSrc, false);
  assert.equal(badPowRoster.length, 0, `src/world/character_roster.js has unguarded pow(: ${JSON.stringify(badPowRoster)}`);
  assert.equal(badPowSelect.length, 0, `src/world/character_select.js has unguarded pow(: ${JSON.stringify(badPowSelect)}`);

  // Verify HTML imports, DOM elements, KeyP binding, and window.__aw QA hooks
  assert.match(htmlSrc, /from\s+['"]\.\/src\/world\/character_roster\.js['"]/, 'HTML must import ./src/world/character_roster.js');
  assert.match(htmlSrc, /from\s+['"]\.\/src\/world\/character_select\.js['"]/, 'HTML must import ./src/world/character_select.js');
  for (const domId of ['openCharSelectTitle', 'activeCharPill', 'openCharSelectHud', 'heroHudName']) {
    assert.match(htmlSrc, new RegExp(`id=['"]${domId}['"]`), `HTML must render #${domId}`);
  }
  assert.match(htmlSrc, /\bKeyP\b/, 'HTML must wire KeyP shortcut');

  // Verify all 6 window.__aw hooks
  const awBlockIdx = htmlSrc.indexOf('window.__aw');
  assert.ok(awBlockIdx >= 0, 'HTML must register window.__aw');
  for (const hookName of [
    'charSelectUI',
    'openCharSelect',
    'closeCharSelect',
    'selectCharacter',
    'applyPlayerCharacter',
    'getActiveCharacter'
  ]) {
    assert.match(htmlSrc, new RegExp(`\\b${hookName}\\b`), `HTML must register window.__aw.${hookName}`);
  }

  // Verify Wave 55 removal of file-upload UI from character_select.js & anime_open_world_rpg.html
  assert.doesNotMatch(selectSrc, /type\s*=\s*['"]file['"]|csUploadZone|csFileInput|addCustomFile|id:\s*['"]custom['"]/, 'character_select.js must not contain file-upload UI or custom upload tab');
  assert.doesNotMatch(selectSrc, /addEventListener\(\s*['"](?:dragover|drop|dragenter|dragleave)['"]/, 'character_select.js must not bind file drag-and-drop listeners');
  assert.doesNotMatch(htmlSrc, /fi\.type\s*=\s*['"]file['"]|type\s*=\s*['"]file['"]|vrmFile|CHỌN FILE \.VRM/, 'anime_open_world_rpg.html must not contain character file-upload inputs');

  // Verify play.mjs & test-watch.mjs include character_roster.js and character_select.js
  assert.match(playSrc, /['"]character_roster\.js['"]/, 'play.mjs must include character_roster.js');
  assert.match(playSrc, /['"]character_select\.js['"]/, 'play.mjs must include character_select.js');
  assert.match(watchSrc, /\/src\/world\/character_roster\.js/, 'test-watch.mjs routes must include /src/world/character_roster.js');
  assert.match(watchSrc, /\/src\/world\/character_select\.js/, 'test-watch.mjs routes must include /src/world/character_select.js');
  assert.match(watchSrc, /['"]character_roster\.js['"]/, 'test-watch.mjs requiredMods must include character_roster.js');
  assert.match(watchSrc, /['"]character_select\.js['"]/, 'test-watch.mjs requiredMods must include character_select.js');

  console.log(
    `  PASS: Roster=${CHARACTER_ROSTER.length} (${vrmCount} VRM + ${glbCount} GLB + ${procCount} proc), ` +
    `All ${builtInAssetCount}/${builtInAssetCount} disk assets verified (glTF magic OK, ${decodedSpaceAssets} %20-decoded), ` +
    `0 unguarded pow(, HTML/play.mjs/test-watch.mjs wiring 100% verified.`
  );
}

/* ============================================================================
 * PART 2: AVATAR ENGINE & PEDESTAL (character_roster.js)
 * ==========================================================================*/
console.log('--- PART 2: Avatar Engine & Pedestal (character_roster.js) ---');
let pedestalShaderMats = 0;
{
  // 2A. detectAvatarFormat
  assert.equal(detectAvatarFormat('kaito.vrm'), 'vrm');
  assert.equal(detectAvatarFormat('./models/HERO.VRM'), 'vrm');
  assert.equal(detectAvatarFormat('https://cdn.example/avatar.Vrm?token=123#preview'), 'vrm');
  assert.equal(detectAvatarFormat('igris.glb'), 'glb');
  assert.equal(detectAvatarFormat('C:\\Models\\BOSS.GLB?v=9'), 'glb');
  assert.equal(detectAvatarFormat('character.gltf'), 'glb');
  assert.equal(detectAvatarFormat('SCENE.GLTF#node0'), 'glb');
  assert.equal(detectAvatarFormat('photo.png'), 'proc');
  assert.equal(detectAvatarFormat('readme.txt'), 'proc');
  assert.equal(detectAvatarFormat('mesh.fbx'), 'proc');
  assert.equal(detectAvatarFormat('proc'), 'proc');
  assert.equal(detectAvatarFormat(''), 'proc');
  assert.equal(detectAvatarFormat(null), 'proc');
  assert.equal(detectAvatarFormat(undefined), 'proc');

  // 2B. createCustomCharacterEntry
  const c1 = createCustomCharacterEntry({ name: 'C:\\Users\\Hero\\my_star-knight.vrm', url: 'blob:vrm-1', fileSize: 2 * 1024 * 1024 });
  const c2 = createCustomCharacterEntry({ name: 'folder/shadow__samurai_ultra_long_filename_exceeding_limit.glb', url: 'blob:glb-2', fileSize: 512 * 1024 });
  const c3 = createCustomCharacterEntry({ name: '   ', url: 'blob:anon.vrm', format: 'vrm' });

  assert.notEqual(c1.id, c2.id, 'Custom entry IDs must be unique');
  assert.notEqual(c2.id, c3.id, 'Custom entry IDs must be unique');
  assert.ok(c1.id.startsWith('custom-') && c2.id.startsWith('custom-'), 'Custom entry IDs must start with custom-');
  assert.equal(c1.custom, true);
  assert.equal(c2.custom, true);
  assert.equal(c3.custom, true);
  assert.equal(c1.format, 'vrm');
  assert.equal(c2.format, 'glb');
  assert.equal(c3.format, 'vrm');
  assert.equal(c1.name, 'My star knight');
  assert.ok(c2.name.length <= 24 && !c2.name.includes('/') && !c2.name.includes('_'), `Sanitized name invalid: "${c2.name}"`);
  assert.ok(c3.name.length > 0, 'Blank name must receive a clean fallback label');
  assert.match(c1.desc, /2\.0 MB/, 'Description should reflect formatted file size');

  // 2C. createPreviewPedestal
  const pedScene = new THREE.Scene();
  const pedestal = createPreviewPedestal(THREE, '#5ef4ff');
  assert.ok(pedestal && pedestal.group && pedestal.group.isGroup, 'createPreviewPedestal must return { group, setAccent, update, dispose }');
  pedScene.add(pedestal.group);

  // Audit EVERY live ShaderMaterial in pedestal for 0 raw pow( AND matching vertex/fragment varying types!
  let pointsObj = null;
  const parseVaryings = (glsl) => {
    const map = new Map();
    const re = /\bvarying\s+(float|vec2|vec3|vec4|mat2|mat3|mat4|int)\s+([A-Za-z_]\w*)\s*;/g;
    let m;
    while ((m = re.exec(glsl || '')) !== null) map.set(m[2], m[1]);
    return map;
  };
  pedestal.group.traverse((obj) => {
    if (obj.isPoints) pointsObj = obj;
    if (obj.material && obj.material.isShaderMaterial) {
      pedestalShaderMats++;
      const vs = obj.material.vertexShader || '';
      const fsSrc = obj.material.fragmentShader || '';
      const badV = findUnguardedPow(vs, true);
      const badF = findUnguardedPow(fsSrc, true);
      assert.equal(badV.length, 0, `Pedestal vertexShader has raw pow(: ${JSON.stringify(badV)}`);
      assert.equal(badF.length, 0, `Pedestal fragmentShader has raw pow(: ${JSON.stringify(badF)}`);
      const vMap = parseVaryings(vs);
      const fMap = parseVaryings(fsSrc);
      for (const [vName, fType] of fMap.entries()) {
        assert.equal(
          vMap.get(vName),
          fType,
          `Pedestal ShaderMaterial varying type mismatch for "${vName}": vertex=${vMap.get(vName)} vs fragment=${fType}`
        );
      }
    }
  });
  assert.ok(pedestalShaderMats >= 5, `Expected >= 5 live ShaderMaterials in pedestal, got ${pedestalShaderMats}`);
  assert.ok(pointsObj, 'Expected starlight motes THREE.Points in pedestal');

  // Exercise setAccent (hex strings, numeric color, null fallback) + 60 frames of update(dt, t)
  pedestal.setAccent('#ff4258');
  pedestal.setAccent(null);
  pedestal.setAccent(0x62f2a6);
  pedestal.setAccent('#b478ff');
  for (let f = 0; f < 60; f++) {
    const t = (f + 1) / 60;
    if (f === 30) pedestal.setAccent('#5ef4ff');
    pedestal.update(1 / 60, t);
    assertObjectTreeFinite(pedestal.group, `pedestal#f${f}`);
    for (const attrName of ['position', 'aAlpha', 'aScale']) {
      const arr = pointsObj.geometry.getAttribute(attrName).array;
      for (let i = 0; i < arr.length; i++) {
        assert.ok(Number.isFinite(arr[i]), `Pedestal mote ${attrName}[${i}] non-finite at frame ${f}`);
      }
    }
  }
  // NaN dt resilience
  pedestal.update(NaN, NaN);
  assertObjectTreeFinite(pedestal.group, 'pedestal:nan_guard');

  // Verify clean dispose()
  pedestal.dispose();
  assert.equal(pedScene.children.length, 0, 'pedestal.dispose() must detach from parent scene');
  pedestal.update(1 / 60, 2.0); // safe post-dispose no-op

  // 2D. loadAvatarModel — Mock VRM 0.x
  {
    const env = makeMockVRMEnv('0');
    const eyeTarget = new THREE.Object3D();
    const hostScene = new THREE.Scene();
    const handle = await loadAvatarModel(
      {
        THREE,
        GLTFLoader: env.GLTFLoader,
        importVRM: env.importVRM,
        enhanceVRMTextures: env.enhanceVRMTextures,
        vrmEyeTarget: eyeTarget
      },
      { id: 'test-vrm0', name: 'TestVRM0', format: 'vrm', url: './mock/v0.vrm', targetHeight: 1.74 }
    );
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'vrm');
    assert.equal(handle.isV0, true);
    assert.equal(handle.sgn, 1);
    assert.equal(env.calls.registeredPlugin, 1);
    assert.equal(env.calls.removeUnnecessaryVertices, 1);
    assert.equal(env.calls.combineSkeletons, 1);
    assert.equal(env.calls.rotateVRM0, 1, 'VRM 0.x must invoke VRMUtils.rotateVRM0');
    assert.equal(env.calls.enhanceVRMTextures, 1);
    assert.equal(env.vrm.lookAt.target, eyeTarget, 'VRM lookAt.target must attach to vrmEyeTarget');
    assertGroundedAndNormalized(handle, 1.74, 'VRM0');
    assertMountsAttached(handle, 'VRM0');

    let t = 0;
    for (const pose of PREVIEW_POSES) {
      for (let f = 0; f < 15; f++) {
        t += 1 / 60;
        applyPreviewPose(handle, pose, t, 1 / 60);
        assertObjectTreeFinite(handle.root, `VRM0.pose:${pose}#${f}`);
      }
    }
    const stBeforeDispose = env.getStats();
    assert.equal(stBeforeDispose.vrmUpdates, 60, 'VRM 0.x must step vrm.update on every preview frame');

    disposeAvatarHandle(handle, env.VRMUtils);
    assert.equal(handle._disposed, true);
    assert.equal(hostScene.children.length, 0, 'disposeAvatarHandle must detach VRM 0.x from parent');
    assert.equal(env.calls.deepDispose, 1, 'disposeAvatarHandle must invoke VRMUtils.deepDispose');
    const stAfter = env.getStats();
    assert.ok(stAfter.geoDisposed >= 1 && stAfter.matDisposed >= 1 && stAfter.texDisposed >= 1, 'VRM 0.x resources must be disposed');
    // Double dispose must be safe no-op
    disposeAvatarHandle(handle, env.VRMUtils);
  }

  // 2E. loadAvatarModel — Mock VRM 1.0
  {
    const env = makeMockVRMEnv('1');
    const hostScene = new THREE.Scene();
    const handle = await loadAvatarModel(
      {
        THREE,
        GLTFLoader: env.GLTFLoader,
        importVRM: env.importVRM,
        enhanceVRMTextures: env.enhanceVRMTextures
      },
      { id: 'test-vrm1', name: 'TestVRM1', format: 'vrm', url: './mock/v1.vrm', targetHeight: 1.76 }
    );
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'vrm');
    assert.equal(handle.isV0, false);
    assert.equal(handle.sgn, -1);
    assert.equal(env.calls.rotateVRM0, 0, 'VRM 1.0 must NOT invoke rotateVRM0');
    assertGroundedAndNormalized(handle, 1.76, 'VRM1');
    assertMountsAttached(handle, 'VRM1');

    let t = 0;
    for (const pose of PREVIEW_POSES) {
      for (let f = 0; f < 15; f++) {
        t += 1 / 60;
        applyPreviewPose(handle, pose, t, 1 / 60);
        assertObjectTreeFinite(handle.root, `VRM1.pose:${pose}#${f}`);
      }
    }
    disposeAvatarHandle(handle, env.VRMUtils);
    assert.equal(hostScene.children.length, 0, 'disposeAvatarHandle must detach VRM 1.0 from parent');
  }

  // 2F. loadAvatarModel — Rigged Humanoid GLB (tiny FBX 0.01 scale + backwards orientation)
  {
    const rig = makeMockRiggedGLB({ animated: false, scaleFactor: 0.01, backwards: true });
    const hostScene = new THREE.Scene();
    const handle = await loadAvatarModel(
      { THREE, GLTFLoader: rig.GLTFLoader },
      { id: 'test-rigged-glb', name: 'RiggedKnight', format: 'glb', url: './mock/knight.glb', targetHeight: 1.86 }
    );
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'glb');
    assert.equal(handle.mixer, null);
    const mappedBones = Object.values(handle.hb).filter(Boolean).length;
    assert.equal(mappedBones, 20, `Expected 20/20 discovered Mixamo humanoid bones, got ${mappedBones}`);
    for (const k of ['leftUpperArm', 'rightUpperArm', 'leftLowerLeg', 'rightLowerLeg']) {
      assert.ok(handle.hb[k], `Mixamo bone "${k}" must be mapped`);
    }
    // Verify PBR material calibration clamped dark/shiny metal
    assert.ok(rig.bodyMat.metalness <= 0.78, `Expected calibrated metalness <= 0.78, got ${rig.bodyMat.metalness}`);
    assert.ok(rig.bodyMat.roughness >= 0.25, `Expected calibrated roughness >= 0.25, got ${rig.bodyMat.roughness}`);

    assertGroundedAndNormalized(handle, 1.86, 'RiggedGLB');
    assertMountsAttached(handle, 'RiggedGLB');
    exerciseGLBHandle(handle, 'RiggedGLB');

    disposeAvatarHandle(handle);
    assert.equal(hostScene.children.length, 0, 'disposeAvatarHandle must detach RiggedGLB');
    const dc = rig.getDisposeCounts();
    assert.ok(dc.geoDisposed >= 1 && dc.matDisposed >= 1, 'RiggedGLB geometries & materials must be disposed');
  }

  // 2G. loadAvatarModel — Animated GLB (with AnimationMixer & 6 clips)
  {
    const anim = makeMockRiggedGLB({ animated: true, scaleFactor: 0.01, backwards: false });
    const hostScene = new THREE.Scene();
    const handle = await loadAvatarModel(
      { THREE, GLTFLoader: anim.GLTFLoader },
      { id: 'test-anim-glb', name: 'AnimSamurai', format: 'glb', url: './mock/samurai.glb', targetHeight: 1.84 }
    );
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'glb');
    assert.ok(handle.mixer && typeof handle.mixer.update === 'function', 'Animated GLB must initialize AnimationMixer');
    for (const clipKey of ['idle', 'walk', 'run', 'attack', 'jump', 'dance']) {
      assert.ok(handle.clips[clipKey], `Animated GLB must classify "${clipKey}" clip`);
    }
    assertGroundedAndNormalized(handle, 1.84, 'AnimatedGLB');
    assertMountsAttached(handle, 'AnimatedGLB');
    exerciseGLBHandle(handle, 'AnimatedGLB');

    disposeAvatarHandle(handle);
    assert.equal(handle.mixer, null, 'disposeAvatarHandle must clear AnimationMixer');
    assert.equal(hostScene.children.length, 0, 'disposeAvatarHandle must detach AnimatedGLB');
  }

  // 2H. loadAvatarModel — Unrigged Static GLB
  {
    const stat = makeMockStaticGLB();
    const hostScene = new THREE.Scene();
    const handle = await loadAvatarModel(
      { THREE, GLTFLoader: stat.GLTFLoader },
      { id: 'test-static-glb', name: 'StaticStatue', format: 'glb', url: './mock/statue.glb', targetHeight: 1.78 }
    );
    hostScene.add(handle.root);

    assert.equal(handle.kind, 'glb');
    assert.equal(handle.mixer, null);
    assert.equal(Object.values(handle.hb).filter(Boolean).length, 0, 'Static GLB must have 0 mapped bones');
    assert.ok(stat.mat.metalness <= 0.78 && stat.mat.roughness >= 0.25, 'Static GLB PBR material must be calibrated');
    const luma = stat.mat.color.r * 0.299 + stat.mat.color.g * 0.587 + stat.mat.color.b * 0.114;
    assert.ok(luma > 0.03, `Pure-black static GLB albedo should be gently lifted, got luma=${luma}`);

    assertGroundedAndNormalized(handle, 1.78, 'StaticGLB');
    assertMountsAttached(handle, 'StaticGLB');
    exerciseGLBHandle(handle, 'StaticGLB');

    disposeAvatarHandle(handle);
    assert.equal(hostScene.children.length, 0, 'disposeAvatarHandle must detach StaticGLB');
    const dc = stat.getDisposeCounts();
    assert.ok(dc.geoDisposed >= 1 && dc.matDisposed >= 1, 'StaticGLB geometries & materials must be disposed');
  }

  // 2I. Procedural entry & .vrm-named GLB fallback check
  {
    const procHandle = await loadAvatarModel({ THREE }, CHARACTER_ROSTER.find((c) => c.format === 'proc'));
    assert.equal(procHandle.kind, 'proc');
    const stat = makeMockStaticGLB();
    const fallbackHandle = await loadAvatarModel(
      { THREE, GLTFLoader: stat.GLTFLoader, importVRM: async () => null },
      { id: 'vrm-as-glb', name: 'PlainMesh.vrm', format: 'vrm', url: 'blob:plain.vrm' }
    );
    assert.equal(fallbackHandle.kind, 'glb', '.vrm upload without userData.vrm must fall back cleanly to GLB');
    disposeAvatarHandle(fallbackHandle);
  }

  console.log(
    `  PASS: detectAvatarFormat (14 cases), createCustomCharacterEntry (unique IDs & sanitization), ` +
    `createPreviewPedestal (${pedestalShaderMats} ShaderMats w/ 0 raw pow(, 60f 0 NaN, clean dispose), ` +
    `loadAvatarModel across VRM 0.x + VRM 1.0 + Rigged/Animated/Static GLB (60f updateGLB x3 + 4 preview poses x5, 0 NaN, clean dispose).`
  );
}

/* ============================================================================
 * PART 3: UI CONTROLLER HEADLESS CONTRACT & LOCOMOTION GLB MOUNT HOOK
 * ==========================================================================*/
console.log('--- PART 3: UI Controller Headless Contract & Locomotion GLB Mount Hook ---');
{
  // 3A. Headless createCharacterSelectUI contract (Node without DOM)
  let closeCalls = 0;
  const ui = createCharacterSelectUI({
    THREE,
    getInitialId: () => 'kaito-vrm',
    onConfirm: async () => {},
    onClose: () => { closeCalls++; }
  });

  for (const method of [
    'open', 'close', 'isOpen', 'getSelectedCharacter', 'getPreviewCharacter',
    'getRoster', 'selectById', 'togglePairedForm', 'getPreviewStats', 'dispose'
  ]) {
    assert.equal(typeof ui[method], 'function', `createCharacterSelectUI must expose ${method}()`);
  }
  assert.equal(ui.addCustomFile, undefined, 'createCharacterSelectUI must not expose removed addCustomFile()');

  const initialRoster = ui.getRoster();
  assert.ok(initialRoster.length >= 10, `getRoster().length must be >= 10, got ${initialRoster.length}`);
  assert.equal(ui.isOpen(), false);
  assert.equal(ui.getSelectedCharacter()?.id, 'kaito-vrm');

  // Open & close lifecycle in headless Node
  ui.open({ fromTitle: true });
  assert.equal(ui.isOpen(), true);
  const openStats = ui.getPreviewStats();
  assert.equal(openStats.open, true);
  assert.equal(openStats.drawCalls, 0, 'Headless Node preview must have 0 drawCalls');
  assert.ok(Number.isFinite(openStats.zoom) && Number.isFinite(openStats.camDist), 'getPreviewStats zoom/camDist must be finite');

  // selectById valid & invalid
  assert.equal(await ui.selectById('igris-glb'), true);
  assert.equal(ui.getSelectedCharacter()?.id, 'igris-glb');
  assert.equal(ui.getPreviewCharacter()?.id, 'igris-glb');
  assert.equal(await ui.selectById('non-existent-character-id'), false);
  assert.equal(ui.getSelectedCharacter()?.id, 'igris-glb', 'Invalid selectById must preserve previous selection');

  // Paired Form 1 <-> Form 2 toggle works cleanly
  assert.equal(await ui.selectById('gojo-glb'), true);
  assert.equal(await ui.togglePairedForm(), true);
  assert.equal(ui.getSelectedCharacter()?.id, 'gojo-shinjuku-glb');

  const statsAfterSelect = ui.getPreviewStats();
  assert.equal(statsAfterSelect.previewId, 'gojo-shinjuku-glb');
  assert.equal(statsAfterSelect.previewKind, 'glb');

  ui.close();
  assert.equal(ui.isOpen(), false);
  assert.equal(closeCalls, 1);

  ui.dispose();
  assert.equal(ui.isOpen(), false);
  ui.dispose(); // idempotent double-dispose

  // Legacy saved custom hero ID gracefully falls back to default 'kaito-vrm'
  const legacyUi = createCharacterSelectUI({
    THREE,
    getInitialId: () => 'custom-old-uploaded-hero-1234',
    onConfirm: async () => {},
  });
  assert.equal(legacyUi.getSelectedCharacter()?.id, 'kaito-vrm', 'Legacy custom initial ID must fall back cleanly to kaito-vrm');
  legacyUi.open({ fromTitle: true, activeId: 'custom-old-uploaded-hero-1234' });
  assert.equal(legacyUi.getSelectedCharacter()?.id, 'kaito-vrm', 'Legacy custom activeId on open() must fall back cleanly to kaito-vrm');
  assert.equal(legacyUi.getPreviewCharacter()?.id, 'kaito-vrm');
  legacyUi.dispose();

  // 3B. Locomotion GLB Mount Hook (createLocomotionController with getAvatar)
  const scene = new THREE.Scene();
  const rig = makeMockRiggedGLB({ animated: false, scaleFactor: 0.01, backwards: false });
  const glbAvatar = await loadAvatarModel(
    { THREE, GLTFLoader: rig.GLTFLoader },
    { id: 'igris-glb', name: 'Igris', format: 'glb', url: './mock/igris.glb', targetHeight: 1.86 }
  );

  const root = new THREE.Group();
  root.name = 'heroRoot';
  const procRoot = new THREE.Group();
  procRoot.name = 'procRoot';
  procRoot.visible = false;
  const vrmWrap = new THREE.Group();
  vrmWrap.name = 'vrmWrap';
  vrmWrap.visible = true;
  vrmWrap.add(glbAvatar.root);
  root.add(procRoot, vrmWrap);
  scene.add(root);

  const hips = new THREE.Group();
  hips.position.y = 0.96;
  const spine = new THREE.Group();
  const chest = new THREE.Group();
  const head = new THREE.Group();
  const pony = new THREE.Group();
  const ahoge = new THREE.Group();
  hips.add(spine); spine.add(chest); chest.add(head); head.add(pony, ahoge);
  procRoot.add(hips);

  const mkArm = () => {
    const sh = new THREE.Group(), el = new THREE.Group(), hand = new THREE.Group();
    sh.add(el); el.add(hand); chest.add(sh);
    return { sh, el, hand };
  };
  const mkLeg = () => {
    const hip = new THREE.Group(), knee = new THREE.Group(), ankle = new THREE.Group();
    hip.add(knee); knee.add(ankle); hips.add(hip);
    return { hip, knee, ankle };
  };
  const arm = [mkArm(), mkArm()];
  const leg = [mkLeg(), mkLeg()];
  const tails = [new THREE.Group(), new THREE.Group()];
  tails.forEach((tg) => hips.add(tg));

  const procSwordMount = new THREE.Group();
  const procSayaMount = new THREE.Group();
  arm[0].hand.add(procSwordMount);
  hips.add(procSayaMount);

  const scabbard = new THREE.Group();
  scabbard.name = 'heroScabbard';
  const sword = new THREE.Group();
  sword.name = 'heroSword';
  const base = new THREE.Object3D();
  base.position.set(0, 0.14, 0.01);
  const tip = new THREE.Object3D();
  tip.position.set(0, 1.24, 0.04);
  sword.add(base, tip);
  procSayaMount.add(scabbard, sword);

  const hero = {
    root, procRoot, vrmWrap, hips, spine, chest, head, pony, ahoge,
    arm, leg, tails,
    procSwordMount, procSayaMount,
    swordMount: procSwordMount, sayaMount: procSayaMount,
    scabbard, sword, base, tip,
    scarfRoot: new THREE.Group(),
    scarf: { tailL: [new THREE.Group()], tailR: [new THREE.Group()] }
  };

  const P = {
    pos: new THREE.Vector3(0, 0, 0),
    vel: new THREE.Vector3(0, 0, 0),
    vy: 0, face: 0, faceT: 0, speed: 0, grounded: true, dead: false,
    hp: 100, mhp: 100, st: 100, mst: 100,
    cd: new Array(11).fill(0),
    inv: 0, atk: 0, atkDur: 0.34, combo: 0, comboT: 0, unarmedAtk: false,
    spin: 0, wave: 0, ult: 0, ultDur: 1.45, skyUlt: 0, skyUltDur: 2.05,
    exSkill: null, exSkillT: 0, exSkillDur: 0,
    exSkillStart: new THREE.Vector3(), exSkillEnd: new THREE.Vector3(),
    dash: 0, dashDir: new THREE.Vector3(0, 0, 1),
    hurtT: 0, joyT: 0, runPh: 0
  };
  const AP = {};
  const keys = {};
  const CAM = { yaw: Math.PI, pitch: 0.32, dist: 5.5, distT: 5.5, look: new THREE.Vector3(0, 1.2, 0) };
  const S = { fov: 50, fovKick: true, cs: 1.0, shoulder: 0, shake: 1, charEye: 0 };
  const G = { run: true, shake: 0 };
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  const sun = { position: new THREE.Vector3(), target: { position: new THREE.Vector3() } };
  const swordEvents = [];

  const loco = createLocomotionController({
    THREE, P, hero, AP,
    WATER_Y: -20,
    heightAt: () => 0,
    groundY: () => 0,
    collideTrees: () => {},
    updateTerrain: () => {},
    keys, CAM, S, G, camera,
    sun, SUN_OFF: new THREE.Vector3(20, 40, 20),
    sky: { position: new THREE.Vector3() },
    nearestMon: () => null,
    vrmLookTarget: { position: new THREE.Vector3() },
    getVRM: () => null,
    getAvatar: () => glbAvatar,
    drawAnimeFace: () => {},
    faceState: { blink: 0, expr: 'idle', shout: 0 },
    burst: () => {},
    onSwordEvent: (type, pos) => {
      assert.ok(
        pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z),
        `onSwordEvent(${type}) worldPos non-finite`
      );
      swordEvents.push(type);
    }
  });

  // 1) Sheathed state -> BOTH scabbard & sword mounted onto GLB sayaMount
  loco.syncHeroMounts();
  assert.equal(hero.scabbard.parent, glbAvatar.sayaMount, 'Sheathed scabbard must mount onto GLB sayaMount');
  assert.equal(hero.sword.parent, glbAvatar.sayaMount, 'Sheathed sword must mount onto GLB sayaMount');

  // 2) Instant draw -> sword transfers onto GLB swordMount while scabbard stays on GLB sayaMount
  assert.equal(loco.drawSword(true), true);
  assert.equal(P.swordDrawn, true);
  assert.equal(hero.scabbard.parent, glbAvatar.sayaMount, 'Drawn scabbard must remain on GLB sayaMount');
  assert.equal(hero.sword.parent, glbAvatar.swordMount, 'Drawn sword must mount onto GLB swordMount');
  assert.ok(swordEvents.includes('draw_glint'), 'drawSword(true) should emit draw_glint with finite world pos');

  // 3) Animated sheath + run + animated draw + slash with live GLB updateGLB (90 frames, 0 NaN)
  loco.sheathSword();
  let t = 0;
  for (let f = 0; f < 45; f++) {
    t += 1 / 60;
    keys.KeyW = f >= 10 && f < 30;
    loco.updateMove(1 / 60, t);
    loco.animateHero(1 / 60, t);
    glbAvatar.updateGLB(1 / 60, t, P, AP);
    loco.updateCamera(1 / 60);
    assertObjectTreeFinite(hero.root, `loco_glb_sheath#f${f}`);
  }
  assert.equal(hero.sword.parent, glbAvatar.sayaMount, 'After animated sheath, sword must return to GLB sayaMount');

  loco.drawSword();
  for (let f = 0; f < 45; f++) {
    t += 1 / 60;
    keys.KeyW = f < 25;
    if (f === 32) { P.atk = 0.34; P.atkDur = 0.34; }
    if (P.atk > 0) P.atk = Math.max(0, P.atk - 1 / 60);
    loco.updateMove(1 / 60, t);
    loco.animateHero(1 / 60, t);
    glbAvatar.updateGLB(1 / 60, t, P, AP);
    loco.updateCamera(1 / 60);
    assertObjectTreeFinite(hero.root, `loco_glb_draw_slash#f${f}`);
  }
  assert.equal(hero.sword.parent, glbAvatar.swordMount, 'After animated draw, sword must mount onto GLB swordMount');
  assert.equal(hero.scabbard.parent, glbAvatar.sayaMount, 'Scabbard must stay locked to GLB sayaMount');

  // Verify finite blade base/tip world positions on mounted GLB sword
  hero.root.updateMatrixWorld(true);
  const wBase = new THREE.Vector3();
  const wTip = new THREE.Vector3();
  hero.base.getWorldPosition(wBase);
  hero.tip.getWorldPosition(wTip);
  assert.ok(
    Number.isFinite(wBase.x) && Number.isFinite(wBase.y) && Number.isFinite(wBase.z) &&
    Number.isFinite(wTip.x) && Number.isFinite(wTip.y) && Number.isFinite(wTip.z) &&
    wBase.distanceTo(wTip) > 0.2,
    `GLB-mounted sword blade length invalid (base=${wBase.toArray()}, tip=${wTip.toArray()})`
  );

  // 4) Switch back to procedural mode (vrmWrap hidden) -> mounts cleanly return to proc mounts
  hero.vrmWrap.visible = false;
  hero.procRoot.visible = true;
  loco.syncHeroMounts();
  assert.equal(hero.scabbard.parent, hero.procSayaMount, 'Proc mode scabbard must return to procSayaMount');
  assert.equal(hero.sword.parent, hero.procSwordMount, 'Proc mode drawn sword must return to procSwordMount');

  disposeAvatarHandle(glbAvatar);

  console.log(
    `  PASS: createCharacterSelectUI headless contract (roster=${initialRoster.length}, ` +
    `no file-upload UI/API, legacy custom ID -> kaito-vrm fallback, Form 1<->2 toggle, stats/dispose OK); ` +
    `createLocomotionController GLB getAvatar hook verified (sayaMount <-> swordMount across 90f w/ 0 NaN, events=${swordEvents.length}).`
  );
}

console.log('\nALL CHARACTER SELECT VERIFICATION CHECKS PASSED!');
