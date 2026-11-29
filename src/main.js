import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshletDrawingPipeline } from 'three/addons/pipelines/MeshletDrawingPipeline.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { loadIsland } from './island.js';
import { daylight, indirectLight } from './lighting.js';
import { river } from './water.js';
import { WalkingController } from './walking.js';

const el = id => document.getElementById(id);
const views = {
  aerial: { eye:[0, 111.644, 81.114], at:[0,0,0] },
  cottage: { eye:[19, 13, 45], at:[1, 2.1, 22] },
  pond: { eye:[-25, 24, 3], at:[4, .4, -37] }
};
el('settings').onclick = () => {
  const open = el('panel').hidden;
  el('panel').hidden = !open;
  el('settings').setAttribute('aria-expanded', String(open));
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !el('panel').hidden) { el('settings').click(); el('settings').focus(); }
});
el('retry').onclick = () => location.reload();
function fail(err) {
  console.error(err);
  el('loading').hidden = false;
  el('load-text').textContent = '场景加载失败 · ' + (err?.message || String(err));
  el('progress').hidden = true;
  el('retry').hidden = false;
  el('status').textContent = '渲染已暂停';
}

async function start() {
  const preferGL = new URLSearchParams(location.search).get('backend') === 'webgl';
  const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance', forceWebGL: preferGL });
  await renderer.init();
  const gpu = renderer.backend.isWebGPUBackend === true;
  const label = gpu ? 'WebGPU' : 'WebGL 2';
  el('backend').textContent = label;
  el('debug').disabled = el('gi').disabled = el('wind').disabled = true;
  el('gi').checked = gpu;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan(632 / 1460)), 1, .3, 1650);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 4;
  controls.maxDistance = 240;
  controls.maxPolarAngle = Math.PI * .475;
  let walker;
  const viewButtons = [...document.querySelectorAll('nav [data-view]')];
  const orbitHint = matchMedia('(pointer:coarse)').matches
    ? '单指旋转 · 双指缩放和平移'
    : '拖动旋转 · 滚轮缩放 · WASD 进入漫游';
  el('gesture').textContent = orbitHint;
  function projection() {
    camera.near = walker?.active ? .08 : .3;
    camera.fov = walker?.active ? 69 :
      THREE.MathUtils.radToDeg(2 * Math.atan(632 / 1460 * Math.max(1, .72 / camera.aspect)));
    camera.updateProjectionMatrix();
  }
  const viewport = () => {
    const width = innerWidth, height = innerHeight;
    const pixelRatio = walker?.active ? Math.min(1, 1050 / width) : Math.min(1.3, 1600 / width);
    renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatio));
    renderer.setSize(width, height);
    camera.aspect = width / height;
    // On narrow screens retain enough horizontal field of view to fit the banks.
    projection();
  };
  viewport();
  window.addEventListener('resize', viewport);
  function selectView(key) {
    walker?.stop();
    const { eye, at } = views[key];
    camera.position.fromArray(eye); controls.target.fromArray(at); controls.update();
    viewButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === key)));
  }
  viewButtons.forEach(b => b.onclick = () => selectView(b.dataset.view));
  controls.addEventListener('start', () => viewButtons.forEach(b => b.setAttribute('aria-pressed', 'false')));
  selectView('aerial');
  el('stage').append(renderer.domElement);
  const meshlets = gpu ? new MeshletDrawingPipeline({ lodThreshold: .045, shadowLodThreshold: .07, occlusionCulling: false }) : null;
  if (meshlets) renderer.drawingPipeline = meshlets;
  const loader = new THREE.TextureLoader();
  const [island, sky, skylight, bed, survey] = await Promise.all([
    loadIsland(gpu, e => {
      el('load-text').textContent = '正在载入岛屿模型';
      if (e.total) el('progress').value = 100 * e.loaded / e.total;
    }),
    loader.loadAsync('/assets/kloofendal-sky-4k.jpg'),
    new HDRLoader().loadAsync('/assets/kloofendal-skylight.hdr'),
    loader.loadAsync('/assets/riverbed.png'),
    fetch('/assets/riverbed.json').then(r => { if (!r.ok) throw Error('河床数据不可用'); return r.json(); })
  ]);
  const lightDirection = daylight(scene, sky, skylight);
  const water = river(bed, survey, lightDirection);
  scene.add(island.root, water.mesh);
  const pipeline = gpu ? indirectLight(renderer, scene, camera) : null;
  el('wind').oninput = e => {
    water.wind.value = Number(e.target.value);
    el('wind-value').value = water.wind.value.toFixed(2);
  };
  el('gi').onchange = () => pipeline?.setGI(el('gi').checked);
  el('debug').onchange = () => {
    if (meshlets) meshlets.debug = el('debug').checked;
    el('gi').disabled = !gpu || el('debug').checked;
    if (!el('debug').checked) pipeline?.setGI(el('gi').checked);
  };
  el('load-text').textContent = gpu ? '正在构建 Meshlet 与光照管线' : '正在准备兼容渲染';
  el('progress').removeAttribute('value');
  await new Promise(requestAnimationFrame);
  await renderer.compileAsync(scene, camera);
  const orbitEye = new THREE.Vector3(), orbitTarget = new THREE.Vector3();
  let previousPreset;
  function walkHint(locked) {
    el('gesture').textContent = locked
      ? 'WASD 移动 · 鼠标转向 · Esc 退出'
      : 'WASD 移动 · 拖动转向 · 点「退出漫游」返回';
  }
  walker = new WalkingController(camera, renderer.domElement, island.groundAt, {
    panel: el('panel'), lookChanged: walkHint,
    modeChanged(active) {
      if (active) {
        orbitEye.copy(camera.position);
        orbitTarget.copy(controls.target);
        previousPreset = viewButtons.find(b => b.getAttribute('aria-pressed') === 'true');
        controls.enableDamping = false;
        controls.update();
        controls.enableDamping = true;
        viewButtons.forEach(b => b.setAttribute('aria-pressed', 'false'));
        el('panel').hidden = true;
        el('settings').setAttribute('aria-expanded', 'false');
        walkHint(false);
      } else {
        island.updateGroundCover(null);
        camera.position.copy(orbitEye);
        controls.target.copy(orbitTarget);
        controls.update();
        previousPreset?.setAttribute('aria-pressed', 'true');
        el('gesture').textContent = orbitHint;
      }
      controls.enabled = !active;
      if (meshlets) meshlets.lodThreshold = active ? .14 : .045;
      viewport();
      document.body.classList.toggle('walking', active);
      el('walk').setAttribute('aria-pressed', String(active));
      el('walk').textContent = active ? '退出漫游' : '步行漫游';
    }
  });
  el('walk').disabled = false;
  el('walk').onclick = () => walker.active ? walker.stop() : walker.start();
  if (new URLSearchParams(location.search).get('view') === 'walk') walker.start(false);
  el('debug').disabled = el('gi').disabled = !gpu;
  el('wind').disabled = false;
  el('status').textContent = label;
  let last = 0, frames = 0, previousFrame = performance.now();
  renderer.setAnimationLoop(() => {
    try {
      const now = performance.now();
      if (walker.active) {
        walker.update((now - previousFrame) / 1000);
        island.updateGroundCover(camera.position);
      } else controls.update();
      previousFrame = now;
      if (pipeline && !el('debug').checked) pipeline.render();
      else renderer.render(scene, camera);
      el('loading').hidden = true;
      if (last === 0) last = now;
      frames++;
      if (now - last > 700) {
        const fps = Math.round(frames * 1000 / (now - last));
        if (meshlets) {
          el('clusters').textContent = meshlets.info.clusters.toLocaleString();
          el('triangles').textContent = meshlets.info.triangles.toLocaleString();
        }
        el('status').textContent = label + '  ·  ' + fps + ' FPS';
        last = now; frames = 0;
      }
    } catch (err) { renderer.setAnimationLoop(null); fail(err); }
  });
}
start().catch(fail);

