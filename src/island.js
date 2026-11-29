import * as THREE from 'three/webgpu';
import { attribute, mx_noise_float, positionLocal, vec3 } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { canopyGeometry } from './canopy.js';
import { createWalkSurface } from './walk-surface.js';

// Keep glTF's authored linear COLOR_0. The Meshlet vertex-pulling context can
// read named attributes; r187 excludes materials using its vertexColors flag.
function surface(original, meshlet, foliage, building) {
  const material = new THREE.MeshStandardNodeMaterial();
  material.name = original.name;
  material.roughness = original.roughness;
  material.metalness = original.metalness;
  material.side = foliage && !meshlet ? THREE.DoubleSide : THREE.FrontSide;
  material.colorNode = attribute('islandColor', 'vec3');
  if (building && !/window/i.test(original.name)) {
    const metal = original.metalness > .1;
    const grain = mx_noise_float(positionLocal.mul(metal ? vec3(9, 2.1, .7) : vec3(24, 1.2, 23)));
    const patina = mx_noise_float(positionLocal.mul(1.8));
    material.colorNode = material.colorNode.mul(grain.mul(metal ? .27 : .22).add(patina.mul(.12)).add(1));
    if (metal) material.roughnessNode = patina.mul(.16).add(.70);
  }
  return material;
}

export async function loadIsland(webgpu, progress) {
  const { scene: original } = await new GLTFLoader().loadAsync('/assets/Kotisaari_Land.glb', progress);
  original.updateMatrixWorld(true);
  const root = new THREE.Group();
  root.name = 'Kotisaari';
  const prepared = new Set();
  const crowns = new Map();
  const materials = new Map();
  const batch = new Map();
  const groundCover = [];
  original.traverse(mesh => {
    if (!mesh.isMesh) return;
    let g = mesh.geometry;
    const foliage = mesh.material.side === THREE.DoubleSide;
    let group = mesh.parent;
    while (group && group.parent !== original) group = group.parent;
    const canopy = foliage && group?.name.startsWith('04');
    const building = group?.name.startsWith('02');
    if (!g.name) g.name = mesh.name;
    const gpu = webgpu && (!foliage || canopy);
    if (canopy) {
      if (!crowns.has(g)) crowns.set(g, canopyGeometry(g, gpu));
      g = crowns.get(g);
    }
    if (!prepared.has(g)) {
      g.setAttribute('islandColor', g.getAttribute('color'));
      g.deleteAttribute('color');
      prepared.add(g);
    }
    const key = [mesh.material.uuid, gpu, building].join(':');
    if (!materials.has(key)) materials.set(key, surface(mesh.material, gpu, foliage, building));
    const bkey = g.uuid + ':' + key;
    const coverRange = group?.name.startsWith('06') ? 28 : group?.name.startsWith('05') ? 52 : 0;
    if (!batch.has(bkey)) batch.set(bkey, { g, m: materials.get(key), foliage, canopy, coverRange, placements: [] });
    batch.get(bkey).placements.push({ name: mesh.name, matrix: mesh.matrixWorld.clone() });
  });
  for (const { g, m, foliage, canopy, coverRange, placements } of batch.values()) {
    let object;
    if (placements.length === 1) {
      object = new THREE.Mesh(g, m);
      object.applyMatrix4(placements[0].matrix);
      object.name = placements[0].name;
    } else {
      object = new THREE.InstancedMesh(g, m, placements.length);
      placements.forEach(({ matrix }, i) => object.setMatrixAt(i, matrix));
      object.instanceMatrix.needsUpdate = true;
      object.name = g.name;
      object.userData.instanceNames = placements.map(p => p.name);
      object.computeBoundingSphere();
      if (coverRange) groundCover.push({
        object, range: coverRange, all: object.instanceMatrix.array.slice(), names: object.userData.instanceNames
      });
    }
    object.receiveShadow = true;
    object.castShadow = !foliage || canopy || /scrub/i.test(g.name);
    root.add(object);
  }
  // The double-sided ground cover uses ordinary instancing. Keep nearby clumps
  // dense at eye level, and restore the authored placements for aerial views.
  let lastX = Infinity, lastZ = Infinity;
  function updateGroundCover(position) {
    if (position && Math.hypot(position.x - lastX, position.z - lastZ) < 1) return;
    lastX = position?.x ?? Infinity;
    lastZ = position?.z ?? Infinity;
    for (const { object, all, range, names } of groundCover) {
      const buffer = object.instanceMatrix.array;
      let count = 0;
      if (position) {
        const visibleNames = [];
        for (let i = 0; i < all.length; i += 16) {
          const distance = Math.hypot(all[i + 12] - lastX, all[i + 14] - lastZ);
          const keep = THREE.MathUtils.clamp(1.8 - 1.8 * distance / range, 0, 1);
          const sample = ((Math.imul(i / 16 + 1, 2654435761) >>> 0) + .5) / 4294967296;
          if (sample >= keep) continue;
          buffer.set(all.subarray(i, i + 16), 16 * count++);
          visibleNames.push(names[i / 16]);
        }
        object.userData.instanceNames = visibleNames;
      } else {
        buffer.set(all);
        count = all.length / 16;
        object.userData.instanceNames = names;
      }
      object.count = count;
      object.instanceMatrix.needsUpdate = true;
    }
  }
  return { root, groundAt: createWalkSurface(original), updateGroundCover };
}

