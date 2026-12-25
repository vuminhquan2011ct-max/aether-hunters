// Match PlaneGeometry's actual triangle split, including deformed vertices.
// Sampling analytic noise instead makes the roots float over the coarse grid.
export function grassSurface(geometry, x, z, grid = geometry.parameters) {
  const {width, widthSegments:n} = grid;
  const u = (x/width + 0.5)*n, v = (z/width + 0.5)*n;
  const ix = Math.min(n-1,Math.floor(u)), iz = Math.min(n-1,Math.floor(v));
  const i = iz*(n+1)+ix, positions = geometry.attributes.position;
  const a = positions.getY(i), b = positions.getY(i+n+1);
  const c = positions.getY(i+n+2), d = positions.getY(i+1);
  const dx = u-ix, dz = v-iz;
  return dx+dz <= 1 ? a + (d-a)*dx + (b-a)*dz : c + (b-c)*(1-dx) + (d-c)*(1-dz);
}
