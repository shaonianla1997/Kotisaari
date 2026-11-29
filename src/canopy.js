import * as THREE from 'three/webgpu';

// The source birch, alder and willow leaves have a six-triangle folded outline.
// Preserve leaf area at island-view distances: replace three nearby leaf fans
// with one larger, folded four-sided leaf. Unrecognized triangles pass through.
export function canopyGeometry(source, doubleWinding) {
  const position = source.getAttribute('position');
  const normal = source.getAttribute('normal');
  const color = source.getAttribute('color');
  const index = source.index.array;
  const points = [], normals = [], colors = [], triangles = [];
  const remap = new Map();
  const samePoint = (a, b) => a === b || (position.getX(a) === position.getX(b) && position.getY(a) === position.getY(b) && position.getZ(a) === position.getZ(b));
  function push(index, center = index, scale = 1) {
    const id = points.length / 3;
    for (const get of ['getX','getY','getZ']) {
      points.push(position[get](center) + (position[get](index) - position[get](center)) * scale);
      normals.push(normal[get](index));
      colors.push(Math.round(255 * Math.min(1, Math.max(0, color[get](index)))));
    }
    return id;
  }
  function original(index) {
    if (!remap.has(index)) remap.set(index, push(index));
    return remap.get(index);
  }
  let leaf = 0;
  for (let i = 0; i < index.length;) {
    const c = index[i];
    const fan = i+17 < index.length && [3,6,9,12,15].every(j => samePoint(c, index[i+j])) &&
      [[1,5],[4,8],[7,11],[10,14],[13,17],[16,2]].every(([a,b]) => samePoint(index[i+a], index[i+b]));
    if (!fan) {
      triangles.push(original(c), original(index[i+1]), original(index[i+2]));
      i += 3;
      continue;
    }
    if (leaf++ % 3 === 0) {
      const mid = push(c);
      const rim = [2, 4, 7, 10].map(j => push(index[i+j], c, 1.96));
      for (let j = 0; j < 4; j++) {
        const a = rim[(j+1)%4], b = rim[j];
        triangles.push(mid, a, b);
        if (doubleWinding) triangles.push(mid, b, a);
      }
    }
    i += 18;
  }
  const g = new THREE.BufferGeometry();
  g.name = source.name;
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Uint8BufferAttribute(colors, 3, true));
  g.setIndex(triangles);
  return g;
}

