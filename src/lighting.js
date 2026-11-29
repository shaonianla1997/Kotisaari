import * as THREE from 'three/webgpu';
import { diffuseColor, mrt, normalView, output, packNormalToRGB, pass, sample, unpackRGBToNormal, vec4, velocity } from 'three/tsl';
import { ssgi } from 'three/addons/tsl/display/SSGINode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';

export function daylight(scene, pano, skylight) {
  pano.mapping = THREE.EquirectangularReflectionMapping;
  pano.colorSpace = THREE.SRGBColorSpace;
  skylight.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = skylight;
  scene.background = pano;
  scene.environmentIntensity = .65;
  scene.backgroundIntensity = 1.05;
  const sun = new THREE.DirectionalLight(0xffefd7, 3.05);
  sun.target.position.set(0, 0, -4);
  // The photographed solar disc is at azimuth +34.23°, elevation +47.86°.
  // Rotate both maps to retain the island's established shadow direction.
  const azimuth = Math.atan2(-34, 83);
  scene.backgroundRotation.y = THREE.MathUtils.degToRad(34.23) - azimuth;
  scene.environmentRotation.copy(scene.backgroundRotation);
  sun.position.set(83, Math.hypot(83, 34) * Math.tan(THREE.MathUtils.degToRad(47.86)), -34)
    .add(sun.target.position);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 76, bottom: -76, near: 1, far: 232 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -.00012;
  sun.shadow.normalBias = .045;
  sun.shadow.autoUpdate = false;
  sun.shadow.needsUpdate = true;
  scene.add(sun, sun.target, new THREE.HemisphereLight(0xe0eafa, 0x818d49, .54));
  return sun.position.clone().sub(sun.target.position).normalize();
}

export function indirectLight(renderer, scene, camera) {
  const pipe = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  scenePass.setMRT(mrt({ output, diffuseColor, normal: packNormalToRGB(normalView), velocity }));
  scenePass.getTexture('diffuseColor').type = THREE.UnsignedByteType;
  scenePass.getTexture('normal').type = THREE.UnsignedByteType;
  const base = scenePass.getTextureNode('output');
  const albedo = scenePass.getTextureNode('diffuseColor');
  const normalBuffer = scenePass.getTextureNode('normal');
  const normals = sample(uv => unpackRGBToNormal(normalBuffer.sample(uv)));
  const gi = ssgi(base, scenePass.getTextureNode('depth'), normals, camera);
  gi.useTemporalFiltering = true;
  gi.sliceCount.value = 2;
  gi.stepCount.value = 6;
  gi.radius.value = 4.2;
  gi.thickness.value = .48;
  gi.backfaceLighting.value = .3;
  gi.aoIntensity.value = .55;
  gi.giIntensity.value = 4;
  gi.resolutionScale = .65;
  const composite = vec4(base.rgb.mul(gi.getAONode().r).add(albedo.rgb.mul(gi.getGINode().rgb)), base.a);
  const temporal = color => traa(color, scenePass.getTextureNode('depth'), scenePass.getTextureNode('velocity'), camera);
  const lit = temporal(composite);
  const direct = temporal(base);
  pipe.outputNode = lit;
  return {
    render() { pipe.render(); },
    setGI(enabled) {
      const next = enabled ? lit : direct;
      next.setSize(1, 1);
      pipe.outputNode = next;
      pipe.needsUpdate = true;
    }
  };
}

