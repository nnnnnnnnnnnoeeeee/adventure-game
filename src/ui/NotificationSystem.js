/**
 * NotificationSystem — Toasts et alertes
 */
import { eventBus } from '../engine/EventBus.js';

export class NotificationSystem {
  constructor() {
    this.container = document.getElementById('notifications');
    this._queue = [];
    this._active = 0;
    this._maxActive = 4;

    eventBus.on('notification', ({ message, type }) => {
      this.show(message, type);
    });
  }

  show(message, type = '') {
    if (this._active >= this._maxActive) {
      this._queue.push({ message, type });
      return;
    }
    this._show(message, type);
  }

  _show(message, type) {
    this._active++;
    const toast = document.createElement('div');
    toast.className = `toast${type ? ' ' + type : ''}`;
    toast.textContent = message;
    this.container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
      this._active--;
      if (this._queue.length > 0) {
        const next = this._queue.shift();
        this._show(next.message, next.type);
      }
    }, 4000);
  }

  /** Notification de particules d'or (visuelle sur canvas) */
  spawnGoldParticles(x, y, amount) {
    eventBus.emit('fx:goldParticles', { x, y, amount });
  }
}
