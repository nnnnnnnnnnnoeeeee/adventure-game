/**
 * InputManager — Souris, clavier, drag
 */
import { eventBus } from './EventBus.js';

export class InputManager {
  constructor(canvas, camera) {
    this.canvas = canvas;
    this.camera = camera;

    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0 };
    this.isDragging = false;
    this.dragStart = { x: 0, y: 0 };
    this.dragDelta = { x: 0, y: 0 };
    this.hasDragged = false;
    this.keys = new Set();

    this._bind();
  }

  _bind() {
    const c = this.canvas;
    c.addEventListener('mousemove', this._onMouseMove.bind(this));
    c.addEventListener('mousedown', this._onMouseDown.bind(this));
    c.addEventListener('mouseup',   this._onMouseUp.bind(this));
    c.addEventListener('wheel',     this._onWheel.bind(this), { passive: false });
    c.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', this._onKeyDown.bind(this));
    window.addEventListener('keyup',   this._onKeyUp.bind(this));
  }

  _updateWorldCoords() {
    const w = this.camera.screenToWorld(this.mouse.x, this.mouse.y);
    this.mouse.worldX = w.x;
    this.mouse.worldY = w.y;
  }

  _onMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.x = e.clientX - rect.left;
    this.mouse.y = e.clientY - rect.top;
    this._updateWorldCoords();

    if (this.isDragging) {
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      this.dragDelta = { x: dx, y: dy };
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        this.hasDragged = true;
        this.camera.pan(dx, dy);
        this.dragStart = { x: e.clientX, y: e.clientY };
      }
    }

    eventBus.emit('mousemove', this.mouse);
  }

  _onMouseDown(e) {
    if (e.button === 0 || e.button === 1) {
      this.isDragging = true;
      this.hasDragged = false;
      this.dragStart = { x: e.clientX, y: e.clientY };
    }
    eventBus.emit('mousedown', { ...this.mouse, button: e.button });
  }

  _onMouseUp(e) {
    this.isDragging = false;
    if (!this.hasDragged && e.button === 0) {
      eventBus.emit('click', { ...this.mouse, button: 0 });
    }
    if (e.button === 2) {
      eventBus.emit('rightclick', { ...this.mouse });
    }
    this.hasDragged = false;
    eventBus.emit('mouseup', { ...this.mouse, button: e.button });
  }

  _onWheel(e) {
    e.preventDefault();
    this.camera.zoomAt(this.mouse.x, this.mouse.y, e.deltaY < 0 ? 1 : -1);
    this._updateWorldCoords();
    eventBus.emit('zoom', { zoom: this.camera.zoom });
  }

  _onKeyDown(e) {
    this.keys.add(e.code);
    eventBus.emit('keydown', { code: e.code, key: e.key });
    // Escape : annuler placement
    if (e.code === 'Escape') eventBus.emit('escape');
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
    eventBus.emit('keyup', { code: e.code });
  }

  isKeyDown(code) {
    return this.keys.has(code);
  }
}
