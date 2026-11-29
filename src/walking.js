const directionKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
const eyeHeight = 1.67;
const walkingSpeed = 2.4; // metres per second

export class WalkingController {
  constructor(camera, canvas, groundAt, { modeChanged, lookChanged, panel }) {
    this.camera = camera;
    this.canvas = canvas;
    this.groundAt = groundAt;
    this.modeChanged = modeChanged;
    this.active = false;
    this.keys = new Set();
    this.touchKeys = new Map();
    this.x = 4.5;
    this.z = 15.5;
    this.yaw = -.35;
    this.pitch = -.045;
    canvas.tabIndex = 0;

    window.addEventListener('keydown', event => {
      if (event.key === 'Escape' && this.active) {
        this.stop();
        return;
      }
      if (!directionKeys.has(event.code) || event.altKey || event.ctrlKey || event.metaKey ||
          !panel.hidden || event.target.closest?.('input, textarea, select, [contenteditable=true]')) return;
      event.preventDefault();
      document.body.classList.add('keyboard-walk');
      if (!this.active) this.start(!event.repeat);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', event => this.keys.delete(event.code));
    window.addEventListener('pointerdown', event => {
      document.body.classList.toggle('keyboard-walk', event.pointerType === 'mouse');
    }, { capture: true });
    const clear = () => {
      this.keys.clear();
      this.touchKeys.clear();
      this.drag = null;
    };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      if (locked && !this.active) { document.exitPointerLock(); return; }
      if (!locked && this.locked && this.active) this.stop();
      this.locked = locked;
      if (this.active) lookChanged(locked);
    });
    document.addEventListener('mousemove', e => {
      if (this.active && document.pointerLockElement === canvas) this.look(e.movementX, e.movementY);
    });
    canvas.addEventListener('pointerdown', e => {
      if (!this.active || document.pointerLockElement === canvas || e.button !== 0 || this.drag) return;
      canvas.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (e.pointerType === 'mouse') this.lockMouse();
    });
    canvas.addEventListener('pointermove', e => {
      if (!this.active || this.drag?.id !== e.pointerId || document.pointerLockElement === canvas) return;
      this.look(e.clientX - this.drag.x, e.clientY - this.drag.y);
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    canvas.addEventListener('lostpointercapture', e => {
      if (this.drag?.id === e.pointerId) this.drag = null;
    });
    for (const button of document.querySelectorAll('#walk-pad [data-key]')) {
      button.addEventListener('pointerdown', e => {
        if (!this.active) return;
        e.preventDefault();
        button.setPointerCapture(e.pointerId);
        this.touchKeys.set(e.pointerId, button.dataset.key);
      });
      button.addEventListener('lostpointercapture', e => this.touchKeys.delete(e.pointerId));
    }
  }

  start(lockMouse = true) {
    if (this.active) return;
    const ground = this.groundAt(this.x, this.z);
    if (!Number.isFinite(ground)) return;
    this.active = true;
    this.modeChanged(true);
    this.camera.position.set(this.x, ground + eyeHeight, this.z);
    this.look(0, 0);
    this.canvas.focus({ preventScroll: true });
    if (lockMouse && matchMedia('(pointer:fine)').matches) this.lockMouse();
  }

  lockMouse() {
    // Embedded browsers may disallow pointer lock. Drag-look stays available.
    try { this.canvas.requestPointerLock?.()?.catch(() => {}); } catch {}
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.keys.clear();
    this.touchKeys.clear();
    this.drag = null;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.modeChanged(false);
  }

  look(dx, dy) {
    this.yaw -= dx * .0022;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * .0022));
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  step(x, z) {
    const height = this.groundAt(x, z);
    if (!Number.isFinite(height) || Math.abs(height + eyeHeight - this.camera.position.y) > .32) return false;
    this.x = x;
    this.z = z;
    this.camera.position.set(x, height + eyeHeight, z);
    return true;
  }

  update(seconds) {
    const held = this.touchKeys.size ? new Set([...this.keys, ...this.touchKeys.values()]) : this.keys;
    const side = Number(held.has('KeyD')) - Number(held.has('KeyA'));
    const forward = Number(held.has('KeyW')) - Number(held.has('KeyS'));
    const length = Math.hypot(side, forward);
    if (!length) return;
    const distance = walkingSpeed * Math.min(seconds, .22);
    const steps = Math.max(1, Math.ceil(distance / .10));
    const stride = distance / (length * steps);
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const dx = (cos * side - sin * forward) * stride;
    const dz = (-sin * side - cos * forward) * stride;
    for (let i = 0; i < steps; i++) {
      if (!this.step(this.x + dx, this.z + dz)) {
        if (dx) this.step(this.x + dx, this.z);
        if (dz) this.step(this.x, this.z + dz);
      }
    }
  }
}
