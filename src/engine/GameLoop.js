/**
 * GameLoop — requestAnimationFrame, delta time, tick système
 */
import { eventBus } from './EventBus.js';

export class GameLoop {
  constructor(game) {
    this.game = game;
    this.running = false;
    this.paused = false;
    this._lastTime = 0; // consistent with _loop usage
    this.lastTime = 0;
    this.turn = 0;
    this.elapsedReal = 0;
    this.tickInterval = 30000;
    this.lastTickTime = 0;
    this._rafId = null;
    this._updateFn = null;
    this._renderFn = null;
  }

  start(updateFn, renderFn) {
    this._updateFn = updateFn;
    this._renderFn = renderFn;
    this.running = true;
    this.lastTime = performance.now();
    this.lastTickTime = this.lastTime;
    this._loop(this.lastTime);
  }

  stop() {
    this.running = false;
    if (this._rafId) cancelAnimationFrame(this._rafId);
  }

  togglePause() {
    this.paused = !this.paused;
    eventBus.emit('pause', { paused: this.paused });
    return this.paused;
  }

  _loop(timestamp) {
    if (!this.running) return;

    // Calculate dt for renderer.time
    const dt = (timestamp - this._lastTime) / 1000;
    this._lastTime = timestamp;

    if (this.game.renderer) {
      this.game.renderer.time += dt;
    }

    this._rafId = requestAnimationFrame(this._loop.bind(this));

    const delta = Math.min(timestamp - this.lastTime, 100); // cap 100ms
    this.lastTime = timestamp;

    if (!this.paused) {
      this.elapsedReal += delta;

      // Tick de production toutes les `tickInterval` ms
      if (timestamp - this.lastTickTime >= this.tickInterval) {
        this.lastTickTime = timestamp;
        this.turn++;
        eventBus.emit('tick', { turn: this.turn });
      }

      this._updateFn(delta);

      if (this.game.particles) {
        this.game.particles.update(delta / 1000);
      }
    }

    this._renderFn(delta);

    if (this.game.particles && this.game.renderer) {
      this.game.particles.render(this.game.renderer.ctx);
    }
  }

  setTickInterval(ms) {
    this.tickInterval = ms;
  }

  /** Déclenche un tick immédiatement (bouton Fin de Tour) */
  forceTick() {
    this.turn++;
    this.lastTickTime = performance.now();
    eventBus.emit('tick', { turn: this.turn });
  }

  /** Retourne secondes avant prochain tick */
  timeToNextTick() {
    return Math.max(0, this.tickInterval - (performance.now() - this.lastTickTime)) / 1000;
  }
}
