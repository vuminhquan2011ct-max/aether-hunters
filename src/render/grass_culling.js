// Keep complete matrices for terrain deformation and density changes.
// Repack the visible prefix only when the camera crosses a padded margin.
export function createGrassCulling(T) {
  const frustum = new T.Frustum(), clip = new T.Matrix4();
  const eye = new T.Vector3(), rotation = new T.Quaternion();
  const center = new T.Vector3();
  // A flower head and its stem share a transform attribute, but have
  // independent color data. Capture the original placement only once.
  const originals = new WeakMap();
  let lensX, lensY;
  function upload(attr, n) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0, n * attr.itemSize);
    attr.needsUpdate = true;
  }
  return function update(chunks, camera, density) {
    const lens = camera.projectionMatrix.elements;
    const moved = eye.distanceToSquared(camera.position) > 2.25 ||
      Math.abs(rotation.dot(camera.quaternion)) < .9996 ||
      Math.abs(lensX-lens[0]) > .02 || Math.abs(lensY-lens[5]) > .02 || lensX == null;
    if (moved) {
      eye.copy(camera.position);
      rotation.copy(camera.quaternion);
      lensX = lens[0]; lensY = lens[5];
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    for (const ch of chunks.values()) {
      if (!ch.visible || !ch.userData.lodNear || !ch.userData.dec) continue;
      for (const d of ch.userData.dec) {
        if (!moved && d.filtered) continue;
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
        const maxDist2 = d.grass ? 67*67 : 84*84;
        const limit = Math.floor(d.n * density);
        let write = 0;
        for (let i = 0; i < limit; i++) {
          const k = i * 16;
          center.set(a[k+12], a[k+13], a[k+14]).add(ch.position);
          const dist2 = center.distanceToSquared(eye);
          // The wind shader shrinks blades to zero past 63m.
          if (dist2 > maxDist2) continue;
          const pad = 3.5 + .065 * Math.sqrt(dist2);
          let inView = true;
          for (const plane of frustum.planes) {
            if (plane.distanceToPoint(center) < -pad) { inView = false; break; }
          }
          if (!inView) continue;
          for (let j=0; j<16; j++) dest[write*16+j] = a[k+j];
          if (tint) for (let j=0; j<3; j++) tint[write*3+j] = colors[i*3+j];
          write++;
        }
        mesh.count = write;
        mesh.visible = write > 0;
        if (write) {
          upload(mesh.instanceMatrix, write);
          if (tint) upload(mesh.instanceColor, write);
        }
      }
    }
  };
}
