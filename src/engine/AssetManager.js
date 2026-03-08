/**
 * AssetManager — Chargement et cache des sprites SVG
 */
export class AssetManager {
  constructor() {
    this._sprites = new Map();
    this._pending = [];
    this.ready = false;
  }

  /** Enregistre un SVG à charger : key, chemin, largeur, hauteur */
  queue(key, path, width, height) {
    const img = new Image(width, height);
    const p = new Promise((resolve) => {
      img.onload  = () => { this._sprites.set(key, img); resolve(true); };
      img.onerror = () => { console.warn(`AssetManager: échec chargement "${key}" (${path})`); resolve(false); };
    });
    img.src = path;
    this._pending.push(p);
  }

  /** Attend que tous les assets soient chargés */
  async loadAll() {
    await Promise.allSettled(this._pending);
    this._pending = [];
    this.ready = true;
  }

  /** Retourne l'image ou null */
  get(key) {
    return this._sprites.get(key) ?? null;
  }

  has(key) {
    return this._sprites.has(key);
  }
}
