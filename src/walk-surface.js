import { Box3, Matrix4, Vector3 } from 'three/webgpu';

const radius = .24;
const seaLevel = .04;

// The authored terrain is a regular XZ grid with one diagonal per cell.
// Reuse its exact triangle heights so a walking frame needs no scene raycasts.
function terrainSampler(mesh) {
  const vertices = mesh.geometry.getAttribute('position');
  const xs = new Set(), zs = new Set();
  const p = new Vector3();
  const read = i => p.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
  for (let i = 0; i < vertices.count; i++) {
    read(i); xs.add(p.x); zs.add(p.z);
  }
  const nx = xs.size, nz = zs.size;
  const x0 = Math.min(...xs), z0 = Math.min(...zs);
  const dx = (Math.max(...xs) - x0) / (nx - 1);
  const dz = (Math.max(...zs) - z0) / (nz - 1);
  const heights = new Float32Array(nx * nz).fill(NaN);
  for (let i = 0; i < vertices.count; i++) {
    read(i);
    const ix = Math.round((p.x - x0) / dx), iz = Math.round((p.z - z0) / dz);
    heights[iz * nx + ix] = p.y;
  }
  return (x, z) => {
    const gx = (x - x0) / dx, gz = (z - z0) / dz;
    const ix = Math.floor(gx), iz = Math.floor(gz);
    if (ix < 0 || iz < 0 || ix >= nx - 1 || iz >= nz - 1) return NaN;
    const a = gx - ix, b = gz - iz, i = iz * nx + ix;
    const right = heights[i + 1], far = heights[i + nx];
    return a + b <= 1
      ? heights[i] * (1 - a - b) + right * a + far * b
      : heights[i + nx + 1] * (a + b - 1) + right * (1 - b) + far * (1 - a);
  };
}

function footprint(object) {
  const local = new Matrix4().copy(object.matrixWorld).invert();
  const transform = new Matrix4(), box = new Box3();
  object.traverse(part => {
    if (!part.isMesh) return;
    part.geometry.computeBoundingBox();
    transform.multiplyMatrices(local, part.matrixWorld);
    box.union(part.geometry.boundingBox.clone().applyMatrix4(transform));
  });
  const p = new Vector3();
  return (x, z) => {
    p.set(x, 0, z).applyMatrix4(local);
    const dx = Math.max(box.min.x - p.x, 0, p.x - box.max.x);
    const dz = Math.max(box.min.z - p.z, 0, p.z - box.max.z);
    return dx * dx + dz * dz < radius * radius;
  };
}

export function createWalkSurface(scene) {
  const collection = prefix => scene.children.find(c => c.name.startsWith(prefix)).children;
  const ground = terrainSampler(collection('01').find(o => o.name.startsWith('Kotisaari')));
  const obstacles = collection('02').map(footprint);
  for (const item of collection('03')) {
    if (/skiff|firewood|flagstaff/i.test(item.name)) obstacles.push(footprint(item));
  }
  for (const tree of collection('04')) {
    const center = new Vector3().setFromMatrixPosition(tree.matrixWorld);
    const clearance = radius + .15 * tree.scale.x;
    obstacles.push((x, z) => (x - center.x) ** 2 + (z - center.z) ** 2 < clearance ** 2);
  }
  return (x, z) => {
    const h = ground(x, z);
    if (!(h > seaLevel) || obstacles.some(test => test(x, z))) return NaN;
    if (!(ground(x - radius, z) > seaLevel && ground(x + radius, z) > seaLevel &&
          ground(x, z - radius) > seaLevel && ground(x, z + radius) > seaLevel)) return NaN;
    return h;
  };
}
