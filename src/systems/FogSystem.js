/**
 * FogSystem — Brouillard de guerre
 * États : 0=caché (noir), 1=exploré (sombre), 2=visible (normal)
 */
import { TILE_W, TILE_H } from '../world/IsometricGrid.js';

export class FogSystem {
  constructor() {
    this.fog = null;   // Uint8Array 2D: fog[col][row]
    this._cols = 0;
    this._rows = 0;
    this._dirty = true;
  }

  init(gridCols, gridRows) {
    this._cols = gridCols;
    this._rows = gridRows;
    this.fog = [];
    for (let c = 0; c < gridCols; c++) {
      this.fog.push(new Uint8Array(gridRows)); // all 0 = hidden
    }
    this._dirty = true;
  }

  /** Révèle immédiatement une zone (état 'visible') sans passer par update() */
  revealArea(col, row, radius) {
    if (!this.fog) return;
    this._reveal(col, row, radius);
  }

  getState(col, row) {
    if (!this.fog) return 'visible';
    if (col < 0 || col >= this._cols || row < 0 || row >= this._rows) return 'visible';
    const v = this.fog[col][row];
    if (v === 2) return 'visible';
    if (v === 1) return 'explored';
    return 'hidden';
  }

  /**
   * Recalculate visibility.
   * @param {Building[]} buildings - player buildings
   * @param {MapUnit[]} mapUnits - all map units
   */
  update(buildings, mapUnits) {
    if (!this.fog) return;
    const cols = this._cols, rows = this._rows;

    // Downgrade visible → explored
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (this.fog[c][r] === 2) this.fog[c][r] = 1;
      }
    }

    // Player buildings: radius 5
    for (const b of buildings) {
      this._reveal(b.col, b.row, 5);
    }

    // Player map units: radius 4
    for (const u of mapUnits) {
      if (u.owner === 'player') {
        this._reveal(u.col, u.row, 4);
      }
    }
    this._dirty = true;
  }

  _reveal(col, row, radius) {
    const cols = this._cols, rows = this._rows;
    const r2 = radius * radius;
    for (let dc = -radius; dc <= radius; dc++) {
      for (let dr = -radius; dr <= radius; dr++) {
        if (dc * dc + dr * dr > r2) continue;
        const c = col + dc, r = row + dr;
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
        this.fog[c][r] = 2;
      }
    }
  }

  /**
   * Render fog overlay using painter's algorithm (same depth order as tiles).
   * Call this AFTER all buildings are drawn, BEFORE units/villagers.
   */
  renderOverlay(ctx, grid, gridCols, gridRows) {
    if (!this.fog) return;
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;

    for (let depth = 0; depth < gridCols + gridRows - 1; depth++) {
      for (let col = 0; col < gridCols; col++) {
        const row = depth - col;
        if (row < 0 || row >= gridRows) continue;
        const state = (this.fog[col]?.[row]) ?? 2;
        if (state === 2) continue; // fully visible

        const { x, y } = grid.tileToScreen(col, row);
        const alpha = state === 0 ? 0.88 : 0.48;

        ctx.beginPath();
        ctx.moveTo(x,      y);
        ctx.lineTo(x + hw, y + hh);
        ctx.lineTo(x,      y + TILE_H);
        ctx.lineTo(x - hw, y + hh);
        ctx.closePath();
        ctx.fillStyle = `rgba(8,10,18,${alpha})`;
        ctx.fill();
      }
    }
  }
}
