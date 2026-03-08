/**
 * TerrainGenerator — Génération procédurale du terrain via bruit de Perlin simplifié
 */
import { GRID_COLS, GRID_ROWS } from './IsometricGrid.js';

/** Interpolation smoothstep */
function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

/** Interpolation linéaire */
function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Génère une grille de valeurs aléatoires */
function makeGradient(size, seed) {
  const rng = mulberry32(seed);
  const g = [];
  for (let i = 0; i < size; i++) {
    g.push([]);
    for (let j = 0; j < size; j++) {
      g[i].push(rng() * 2 - 1);
    }
  }
  return g;
}

/** PRNG déterministe (Mulberry32) */
function mulberry32(a) {
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/** Noise 2D basique (Value noise avec interpolation) */
function valueNoise(x, y, gradients, scale) {
  const xi = Math.floor(x / scale);
  const yi = Math.floor(y / scale);
  const xf = (x / scale) - xi;
  const yf = (y / scale) - yi;

  const g = gradients;
  const size = g.length;

  const v00 = g[((xi)   % size + size) % size][((yi)   % size + size) % size];
  const v10 = g[((xi+1) % size + size) % size][((yi)   % size + size) % size];
  const v01 = g[((xi)   % size + size) % size][((yi+1) % size + size) % size];
  const v11 = g[((xi+1) % size + size) % size][((yi+1) % size + size) % size];

  const sx = smoothstep(xf);
  const sy = smoothstep(yf);

  return lerp(lerp(v00, v10, sx), lerp(v01, v11, sx), sy);
}

/** Octave noise (bruit fractal) */
function octaveNoise(x, y, gradients1, gradients2, octaves = 4) {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxValue = 0;

  for (let i = 0; i < octaves; i++) {
    const g = i % 2 === 0 ? gradients1 : gradients2;
    value += valueNoise(x * frequency, y * frequency, g, 8) * amplitude;
    maxValue += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return value / maxValue;
}

export class TerrainGenerator {
  generate(seed = 42) {
    const g1 = makeGradient(32, seed);
    const g2 = makeGradient(32, seed + 999);
    const g3 = makeGradient(32, seed + 5555); // pour humidité
    const terrainMap = [];

    for (let col = 0; col < GRID_COLS; col++) {
      terrainMap.push([]);
      for (let row = 0; row < GRID_ROWS; row++) {
        const elevation = octaveNoise(col, row, g1, g2, 4);
        const moisture  = octaveNoise(col + 100, row + 100, g2, g3, 3);

        terrainMap[col].push(this._classify(elevation, moisture));
      }
    }

    // Assure que le centre est constructible (zone de départ)
    const startZone = 5;
    const cx = Math.floor(GRID_COLS / 2);
    const cy = Math.floor(GRID_ROWS / 2);
    for (let dc = -startZone; dc <= startZone; dc++) {
      for (let dr = -startZone; dr <= startZone; dr++) {
        const c = cx + dc;
        const r = cy + dr;
        if (c >= 0 && c < GRID_COLS && r >= 0 && r < GRID_ROWS) {
          const dist = Math.abs(dc) + Math.abs(dr);
          if (dist <= 3) terrainMap[c][r] = 'grass';
          else if (terrainMap[c][r] === 'water') terrainMap[c][r] = 'grass';
        }
      }
    }

    return terrainMap;
  }

  _classify(elevation, moisture) {
    // Eau : zones très basses
    if (elevation < -0.35) return 'water';
    // Montagne : zones très hautes
    if (elevation > 0.45) return 'mountain';
    // Désert : zones hautes et sèches
    if (elevation > 0.2 && moisture < -0.2) return 'desert';
    // Forêt : zones humides et moyennes
    if (moisture > 0.2 && elevation > -0.1) return 'forest';
    // Fertile : zones humides et basses
    if (moisture > 0.3 && elevation < 0.1) return 'fertile';
    // Herbe par défaut
    return 'grass';
  }
}
