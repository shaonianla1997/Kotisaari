import * as THREE from 'three/webgpu';
import { cameraPosition, clamp, dot, exp, float, mix, normalize, positionWorld, pow, reflector, sin, cos, smoothstep, texture, time, uniform, vec2, vec3 } from 'three/tsl';

export function river(bed, survey, sunDirection) {
  const wind = uniform(0.72);
  const surface = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), surface);
  mesh.name = 'Kemijoki · river and both basins';
  mesh.rotation.x = -Math.PI / 2;

  const p = positionWorld.xz;
  // Two long wind waves break up the shorter capillary wave trains.
  const phase = sin(dot(p, vec2(.19, -.12)).add(time.mul(.24))).mul(.95);
  let slope = vec2(0, 0);
  for (const [x, z, k, amplitude, speed] of [
    [.94, .34, 1.43, .021, 1.17], [-.36, .93, 2.9, .016, 1.7],
    [.82, -.57, 6.5, .011, 2.35], [.44, .90, 12.2, .006, 3.12]
  ]) {
    const d = vec2(x, z);
    const angle = dot(p, d).mul(k).add(phase.mul(k * .24)).sub(time.mul(speed));
    slope = slope.add(d.mul(cos(angle)).mul(amplitude));
  }
  const ripple = slope.mul(wind);
  const normal = normalize(vec3(ripple.x.negate(), 1, ripple.y.negate()));
  const view = normalize(cameraPosition.sub(positionWorld));
  const fresnel = pow(float(1).sub(clamp(dot(normal, view), 0, 1)), 5);
  const reflection = reflector({ resolutionScale: .42, samples: 0 });
  mesh.add(reflection.target);
  const distance = cameraPosition.distance(positionWorld);
  reflection.uvNode = reflection.uvNode.add(ripple.mul(float(.12).add(float(.65).div(distance.max(2)))));
  const mapUV = vec2(p.x, p.y.negate()).sub(vec2(...survey.origin)).div(vec2(...survey.extent));
  const nearBed = texture(bed, mapUV.clamp(.0001, .9999)).r;
  const border = smoothstep(0, .012, mapUV.x).mul(smoothstep(0, .012, float(1).sub(mapUV.x)))
    .mul(smoothstep(0, .008, mapUV.y)).mul(smoothstep(0, .008, float(1).sub(mapUV.y)));
  const depth = float(1).sub(nearBed.mul(border)).mul(survey.maxDepth);
  const transmission = exp(depth.mul(-2.7));
  const body = mix(vec3(.009, .019, .024), vec3(.14, .103, .058), transmission);
  const mirror = mix(float(.64).sub(transmission.mul(.29)), .97, fresnel);
  const highlight = pow(dot(normal, normalize(view.add(uniform(sunDirection)))).max(0), 1250).mul(.85);
  surface.colorNode = mix(body, reflection.rgb, mirror).add(vec3(1, .91, .76).mul(highlight));
  return { mesh, wind };
}

