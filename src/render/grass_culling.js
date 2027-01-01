// Keep complete matrices for terrain deformation and density changes.
// Skip repacking & GPU buffer uploads until camera moves >= 0.6m, rotates >= 0.035 rad,
// or chunk/density state changes. Zero per-frame allocations.
export function createGrassCulling(T) {
  const frustum = new T.Frustum(), clip = new T.Matrix4();
  const eye = new T.Vector3(), fwd = new T.Vector3(), curFwd = new T.Vector3();
  const rotation = new T.Quaternion();
  const center = new T.Vector3();
  // A flower head and its stem share a transform attribute, but have
  // independent color data. Capture the original placement only once.
  const originals = new WeakMap();
  const uploadedMatrices = new Map();
  const POS_DIST_SQ = 0.6 * 0.6;
  const FWD_COS = Math.cos(0.035);
  const QUAT_COS = Math.cos(0.035 * 0.5);
  let lensX = null, lensY = null;
  let lastDensity = NaN, lastChunkCount = -1, lastPoolVersion;

  function upload(attr, n) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, n * attr.itemSize);
    attr.needsUpdate = true;
  }

  return function update(chunks, camera, density, poolVersion) {
    if (!chunks) return;
    const chunkCount = chunks.size != null ? chunks.size : (chunks.length || 0);
    if (chunkCount === 0) {
      lastChunkCount = 0;
      return;
    }
    const lens = camera.projectionMatrix.elements;
    curFwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    const moved = lensX == null ||
      eye.distanceToSquared(camera.position) > POS_DIST_SQ ||
      fwd.dot(curFwd) < FWD_COS ||
      Math.abs(rotation.dot(camera.quaternion)) < QUAT_COS ||
      Math.abs(lensX - lens[0]) > .02 || Math.abs(lensY - lens[5]) > .02;

    if (moved) {
      eye.copy(camera.position);
      fwd.copy(curFwd);
      rotation.copy(camera.quaternion);
      lensX = lens[0];
      lensY = lens[5];
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }

    const densityChanged = density !== lastDensity;
    const poolChanged = poolVersion !== undefined && poolVersion !== lastPoolVersion;
    const forceAll = moved || densityChanged || poolChanged;
    lastDensity = density;
    lastChunkCount = chunkCount;
    if (poolVersion !== undefined) lastPoolVersion = poolVersion;

    let touchedShared = false;
    for (const ch of chunks.values()) {
      if (!ch.visible || !ch.userData.lodNear || !ch.userData.dec) continue;
      for (const d of ch.userData.dec) {
        if (!forceAll && d.filtered) continue;
        const mesh = d.im;
        if (!d.transforms) {
          d.transforms = originals.get(mesh.instanceMatrix);
          if (!d.transforms) {
            d.transforms = mesh.instanceMatrix.array.slice();
            originals.set(mesh.instanceMatrix, d.transforms);
          }
          d.colors = mesh.instanceColor?.array.slice();
          // The visible subset changes with the camera. Test the whole
          // chunk here instead of caching a sphere for its first subset.
          mesh.frustumCulled = false;
        }
        d.filtered = true;
        const a = d.transforms, colors = d.colors;
        const dest = mesh.instanceMatrix.array, tint = mesh.instanceColor?.array;
        const maxDist2 = d.grass ? 67 * 67 : 84 * 84;
        const limit = Math.floor(d.n * density);
        const sharedKey = d.grass ? -(limit + 1) : (limit + 1);
        const matrixAlreadyPacked = uploadedMatrices.get(mesh.instanceMatrix) === sharedKey;
        let write = 0;
        for (let i = 0; i < limit; i++) {
          const k = i * 16;
          center.set(a[k + 12], a[k + 13], a[k + 14]).add(ch.position);
          const dist2 = center.distanceToSquared(eye);
          // The wind shader shrinks blades to zero past 63m.
          if (dist2 > maxDist2) continue;
          const pad = 3.5 + .065 * Math.sqrt(dist2);
          let inView = true;
          for (let p = 0; p < 6; p++) {
            if (frustum.planes[p].distanceToPoint(center) < -pad) { inView = false; break; }
          }
          if (!inView) continue;
          if (!matrixAlreadyPacked) {
            for (let j = 0; j < 16; j++) dest[write * 16 + j] = a[k + j];
          }
          if (tint) for (let j = 0; j < 3; j++) tint[write * 3 + j] = colors[i * 3 + j];
          write++;
        }
        mesh.count = write;
        mesh.visible = write > 0;
        if (write > 0) {
          if (!matrixAlreadyPacked) {
            upload(mesh.instanceMatrix, write);
            uploadedMatrices.set(mesh.instanceMatrix, sharedKey);
            touchedShared = true;
          }
          if (tint) upload(mesh.instanceColor, write);
        }
      }
    }
    if (touchedShared) uploadedMatrices.clear();
  };
}
