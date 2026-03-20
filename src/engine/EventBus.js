/**
 * EventBus — Système d'événements global pub/sub
 */
export class EventBus {
  constructor() {
    this._listeners = new Map();
  }

  on(event, callback) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, []);
    }
    this._listeners.get(event).push(callback);
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (!this._listeners.has(event)) return;
    const arr = this._listeners.get(event).filter(cb => cb !== callback);
    this._listeners.set(event, arr);
  }

  emit(event, data) {
    if (!this._listeners.has(event)) return;
    this._listeners.get(event).forEach(cb => cb(data));
  }

  once(event, callback) {
    const unsub = this.on(event, (data) => {
      callback(data);
      unsub();
    });
  }

  clear() {
    this._listeners.clear();
  }

  /** Remove all listeners added via returned unsubscribe functions */
  removeGroup(unsubs) {
    if (!unsubs) return;
    for (const unsub of unsubs) {
      if (typeof unsub === 'function') unsub();
    }
    unsubs.length = 0;
  }
}

export const eventBus = new EventBus();
