/**
 * sprites.js — Métadonnées des sprites SVG
 *
 * ax, ay = position du "tile top vertex" dans le SVG (anchor point)
 * w, h   = dimensions du SVG en pixels
 */

// ── TILES ──────────────────────────────────────────────────────────
// Tuiles 128×72 : le sommet du losange est à (64, 0)
export const TILE_SPRITES = {
  grass:    { path: '/assets/svg/tiles/grass.svg',    w: 128, h: 72,  ax: 64, ay: 0 },
  water:    { path: '/assets/svg/tiles/water.svg',    w: 128, h: 72,  ax: 64, ay: 0 },
  mountain: { path: '/assets/svg/tiles/mountain.svg', w: 128, h: 72,  ax: 64, ay: 0 },
  forest:   { path: '/assets/svg/tiles/forest.svg',   w: 128, h: 72,  ax: 64, ay: 0 },
  desert:   { path: '/assets/svg/tiles/desert.svg',   w: 128, h: 72,  ax: 64, ay: 0 },
  fertile:  { path: '/assets/svg/tiles/fertile.svg',  w: 128, h: 72,  ax: 64, ay: 0 },
};

// ── BUILDINGS ──────────────────────────────────────────────────────
// ax,ay = position du tile-top-vertex dans le SVG
export const BUILDING_SPRITES = {
  // 1×1, buildH=40, 128×104, tile-top=(64,40)
  tent:        { path: '/assets/svg/buildings/tent.svg',     w: 128, h: 104, ax: 64,  ay: 40 },
  hut:         { path: '/assets/svg/buildings/hut.svg',      w: 128, h: 104, ax: 64,  ay: 40 },
  campfire:    { path: '/assets/svg/buildings/tent.svg',     w: 128, h: 104, ax: 64,  ay: 40 }, // fallback

  // 1×1, buildH=56, 128×120, tile-top=(64,56)
  house:       { path: '/assets/svg/buildings/house.svg',    w: 128, h: 120, ax: 64,  ay: 56 },
  market:      { path: '/assets/svg/buildings/market.svg',   w: 128, h: 120, ax: 64,  ay: 56 },

  // 1×1, buildH=76, 128×140, tile-top=(64,76)
  temple:      { path: '/assets/svg/buildings/temple.svg',   w: 128, h: 140, ax: 64,  ay: 76 },

  // 2×1, buildH=40, 192×136, tile-top=(64,40)
  sawmill:     { path: '/assets/svg/buildings/sawmill.svg',  w: 192, h: 136, ax: 64,  ay: 40 },
  quarry:      { path: '/assets/svg/buildings/sawmill.svg',  w: 192, h: 136, ax: 64,  ay: 40 }, // fallback

  // 2×2, buildH=50, 256×178, tile-top=(128,50)
  farm_basic:  { path: '/assets/svg/buildings/farm.svg',     w: 256, h: 178, ax: 128, ay: 50 },
  barracks_1:  { path: '/assets/svg/buildings/barracks.svg', w: 256, h: 178, ax: 128, ay: 50 },

  // 2×2, buildH=92, 256×220, tile-top=(128,92)
  castle:      { path: '/assets/svg/buildings/castle.svg',   w: 256, h: 220, ax: 128, ay: 92 },
};

// ── UNITS ──────────────────────────────────────────────────────────
// 64×80, anchor au bas du sprite (pied du personnage)
export const UNIT_SPRITES = {
  warrior: { path: '/assets/svg/units/warrior.svg', w: 64, h: 80, ax: 32, ay: 72 },
  archer:  { path: '/assets/svg/units/archer.svg',  w: 64, h: 80, ax: 32, ay: 72 },
  knight:  { path: '/assets/svg/units/knight.svg',  w: 64, h: 80, ax: 32, ay: 72 },
};

// ── EFFETS ─────────────────────────────────────────────────────────
export const EFFECT_SPRITES = {
  fire:    { path: '/assets/svg/effects/fire.svg',    w: 32, h: 48, ax: 16, ay: 48 },
  smoke:   { path: '/assets/svg/effects/smoke.svg',   w: 32, h: 48, ax: 16, ay: 48 },
  sparkle: { path: '/assets/svg/effects/sparkle.svg', w: 32, h: 32, ax: 16, ay: 16 },
};

/** Enregistre tous les assets dans un AssetManager */
export function registerAllSprites(assets) {
  for (const [key, meta] of Object.entries(TILE_SPRITES)) {
    assets.queue(`tile_${key}`, meta.path, meta.w, meta.h);
  }
  for (const [key, meta] of Object.entries(BUILDING_SPRITES)) {
    assets.queue(`building_${key}`, meta.path, meta.w, meta.h);
  }
  for (const [key, meta] of Object.entries(UNIT_SPRITES)) {
    assets.queue(`unit_${key}`, meta.path, meta.w, meta.h);
  }
  for (const [key, meta] of Object.entries(EFFECT_SPRITES)) {
    assets.queue(`effect_${key}`, meta.path, meta.w, meta.h);
  }
}
