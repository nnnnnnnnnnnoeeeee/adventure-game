/**
 * Tile — Données d'une case de la grille
 */
export const TERRAIN_TYPES = {
  grass:   { id: 'grass',   name: 'Herbe',    color: '#5D8A3C', buildable: true,  resourceBonus: {} },
  forest:  { id: 'forest',  name: 'Forêt',    color: '#2D5A1B', buildable: false, resourceBonus: { wood: 2 } },
  mountain:{ id: 'mountain',name: 'Montagne', color: '#7A7A7A', buildable: false, resourceBonus: { stone: 2, iron: 1 } },
  water:   { id: 'water',   name: 'Eau',      color: '#3A7BD5', buildable: false, resourceBonus: {} },
  desert:  { id: 'desert',  name: 'Désert',   color: '#C4A35A', buildable: true,  resourceBonus: {}, productionPenalty: 0.7 },
  fertile: { id: 'fertile', name: 'Fertile',  color: '#7DBF4E', buildable: true,  resourceBonus: { food: 2 } },
};

/** Hash déterministe pour la variation de couleur et décorations */
function tileHash(col, row) {
  let h = (col * 374761393 + row * 1234567891) >>> 0;
  h = ((h ^ (h >>> 13)) * 1540483477) >>> 0;
  h = (h ^ (h >>> 15)) >>> 0;
  return h;
}

export class Tile {
  constructor(col, row, terrainId) {
    this.col = col;
    this.row = row;
    this.terrain = TERRAIN_TYPES[terrainId] || TERRAIN_TYPES.grass;
    this.buildingId = null;
    this.buildingAnchor = false;
    this.selected = false;
    this.highlighted = false;
    this.validPlacement = false;
    this._waterAnim = Math.random() * Math.PI * 2;

    // Variation de couleur déterministe par tile (±8%)
    const h = tileHash(col, row);
    this._colorVar = ((h & 0xFF) / 255) * 0.16 - 0.08;

    // Positions de décoration (normalisées [-0.4, 0.4])
    const decorCount = 1 + ((h >>> 8) & 3); // 1–4 décorations
    this._decorOffsets = [];
    let s = (h >>> 16) | ((h & 0xFFFF) << 16);
    for (let i = 0; i < decorCount; i++) {
      s = ((s * 1664525 + 1013904223) >>> 0);
      const dx = ((s & 0xFF) / 255) * 0.72 - 0.36;
      s = ((s * 1664525 + 1013904223) >>> 0);
      const dy = ((s & 0xFF) / 255) * 0.36 - 0.18;
      this._decorOffsets.push({ dx, dy });
    }
    this._decorSize = 0.5 + ((h >>> 24) / 255) * 0.9; // 0.5–1.4

    // Précalcul de la couleur variée (stable, pas recalculée chaque frame)
    if (terrainId !== 'water') {
      const base = (TERRAIN_TYPES[terrainId] || TERRAIN_TYPES.grass).color;
      const r = parseInt(base.slice(1, 3), 16);
      const g = parseInt(base.slice(3, 5), 16);
      const b = parseInt(base.slice(5, 7), 16);
      const v = this._colorVar;
      const rr = Math.min(255, Math.max(0, Math.floor(r * (1 + v))));
      const gg = Math.min(255, Math.max(0, Math.floor(g * (1 + v))));
      const bb = Math.min(255, Math.max(0, Math.floor(b * (1 + v))));
      this._variedColor = `rgb(${rr},${gg},${bb})`;
    } else {
      this._variedColor = null;
    }
  }

  isBuildable() {
    return this.terrain.buildable && this.buildingId === null;
  }

  isFree() {
    return this.buildingId === null;
  }

  getTerrainColor(time) {
    if (this.terrain.id === 'water') {
      const phase = Math.sin(time * 0.001 + this._waterAnim);
      const r = Math.floor(58 + phase * 8);
      const g = Math.floor(123 + phase * 5);
      const b = Math.floor(213 + phase * 8);
      return `rgb(${r},${g},${b})`;
    }
    return this._variedColor || this.terrain.color;
  }
}
