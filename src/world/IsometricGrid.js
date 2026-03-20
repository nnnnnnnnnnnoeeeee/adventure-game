/**
 * IsometricGrid — Projection isométrique 2:1, conversion de coordonnées
 */
export const TILE_W = 128;
export const TILE_H = 64;
export let GRID_COLS = 70;
export let GRID_ROWS = 70;

export function setGridSize(cols, rows) {
  GRID_COLS = cols;
  GRID_ROWS = rows;
}

export class IsometricGrid {
  constructor(offsetX = 0, offsetY = 0) {
    this.offsetX = offsetX;
    this.offsetY = offsetY;
  }

  /** Coordonnées monde (col, row) → coordonnées écran (sx, sy) */
  tileToScreen(col, row) {
    const sx = (col - row) * (TILE_W / 2) + this.offsetX;
    const sy = (col + row) * (TILE_H / 2) + this.offsetY;
    return { x: sx, y: sy };
  }

  /** Coordonnées écran (mouseX, mouseY) → tile monde (col, row) */
  screenToTile(mouseX, mouseY) {
    const mx = mouseX - this.offsetX;
    const my = mouseY - this.offsetY;
    const col = Math.floor((mx / (TILE_W / 2) + my / (TILE_H / 2)) / 2);
    const row = Math.floor((my / (TILE_H / 2) - mx / (TILE_W / 2)) / 2);
    return { col, row };
  }

  /** Vérifie si (col, row) est dans les limites de la grille */
  isValid(col, row) {
    return col >= 0 && col < GRID_COLS && row >= 0 && row < GRID_ROWS;
  }

  /** Retourne les tiles qui forment un bâtiment size[w, h] à partir de (col, row) */
  getBuildingTiles(col, row, sizeW, sizeH) {
    const tiles = [];
    for (let dc = 0; dc < sizeW; dc++) {
      for (let dr = 0; dr < sizeH; dr++) {
        tiles.push({ col: col + dc, row: row + dr });
      }
    }
    return tiles;
  }

  /** Ordre de rendu : du plus loin au plus proche (painter's algorithm) */
  getRenderOrder(tiles) {
    return [...tiles].sort((a, b) => (a.col + a.row) - (b.col + b.row));
  }

  /** Profondeur de tri pour un bâtiment (pour le z-order) */
  getBuildingDepth(col, row, sizeW, sizeH) {
    return (col + sizeW - 1) + (row + sizeH - 1);
  }

  /** Centre de la grille en coordonnées écran */
  getCenter() {
    const cx = (GRID_COLS / 2 - GRID_ROWS / 2) * (TILE_W / 2) + this.offsetX;
    const cy = (GRID_COLS / 2 + GRID_ROWS / 2) * (TILE_H / 2) + this.offsetY;
    return { x: cx, y: cy };
  }
}
