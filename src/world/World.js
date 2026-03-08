/**
 * World — Carte complète 40×40 tiles, gestion bâtiments et état monde
 */
import { Tile } from './Tile.js';
import { IsometricGrid, GRID_COLS, GRID_ROWS, TILE_W, TILE_H } from './IsometricGrid.js';
import { TerrainGenerator } from './TerrainGenerator.js';
import { BUILDINGS } from '../data/buildings.js';
import { Renderer } from '../engine/Renderer.js';
import { TILE_SPRITES } from '../data/sprites.js';

export class World {
  constructor() {
    this.grid = new IsometricGrid(0, 200); // offset Y pour centrage
    this.tiles = [];
    this.buildings = new Map(); // buildingId → Building instance
    this._buildingIdCounter = 0;
    this._time = 0;
    this.assets = null; // injecté depuis main.js après chargement
  }

  generate(seed = Math.floor(Math.random() * 99999)) {
    this.seed = seed;
    const gen = new TerrainGenerator();
    const terrainMap = gen.generate(seed);

    this.tiles = [];
    for (let col = 0; col < GRID_COLS; col++) {
      this.tiles.push([]);
      for (let row = 0; row < GRID_ROWS; row++) {
        this.tiles[col].push(new Tile(col, row, terrainMap[col][row]));
      }
    }
  }

  getTile(col, row) {
    if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return null;
    return this.tiles[col][row];
  }

  /** Vérifie si un bâtiment peut être placé à (col, row) */
  canPlaceBuilding(col, row, buildingDef) {
    const [sw, sh] = buildingDef.size;
    for (let dc = 0; dc < sw; dc++) {
      for (let dr = 0; dr < sh; dr++) {
        const tile = this.getTile(col + dc, row + dr);
        if (!tile || !tile.isBuildable()) return false;
      }
    }
    return true;
  }

  /** Place un bâtiment (retourne l'ID ou null) */
  placeBuilding(col, row, buildingDef, BuildingClass) {
    if (!this.canPlaceBuilding(col, row, buildingDef)) return null;

    const id = ++this._buildingIdCounter;
    const [sw, sh] = buildingDef.size;
    const building = new BuildingClass(id, buildingDef.id, col, row);

    this.buildings.set(id, building);

    // Marquer les tiles
    for (let dc = 0; dc < sw; dc++) {
      for (let dr = 0; dr < sh; dr++) {
        const tile = this.getTile(col + dc, row + dr);
        tile.buildingId = id;
        tile.buildingAnchor = (dc === 0 && dr === 0);
      }
    }

    return id;
  }

  /** Démolir un bâtiment */
  removeBuilding(buildingId) {
    const b = this.buildings.get(buildingId);
    if (!b) return false;
    const def = BUILDINGS[b.typeId];
    const [sw, sh] = def.size;
    for (let dc = 0; dc < sw; dc++) {
      for (let dr = 0; dr < sh; dr++) {
        const tile = this.getTile(b.col + dc, b.row + dr);
        if (tile) { tile.buildingId = null; tile.buildingAnchor = false; }
      }
    }
    this.buildings.delete(buildingId);
    return true;
  }

  getBuildingAt(col, row) {
    const tile = this.getTile(col, row);
    if (!tile || !tile.buildingId) return null;
    return this.buildings.get(tile.buildingId) || null;
  }

  getBuildings() {
    return Array.from(this.buildings.values()).map(b => b.serialize());
  }

  /** Rendu de la carte */
  render(ctx, camera, selectedBuilding, placementMode, mouseWorldPos, time) {
    this._time = time;

    // Tri painter's algorithm : rendu row+col croissant
    for (let depth = 0; depth < GRID_COLS + GRID_ROWS - 1; depth++) {
      for (let col = 0; col < GRID_COLS; col++) {
        const row = depth - col;
        if (row < 0 || row >= GRID_ROWS) continue;
        const tile = this.tiles[col][row];
        this._renderTile(ctx, tile, time);
      }
    }

    // Rendu bâtiments dans l'ordre de profondeur
    const buildingsArr = Array.from(this.buildings.values());
    buildingsArr.sort((a, b) => {
      const da = BUILDINGS[a.typeId];
      const db = BUILDINGS[b.typeId];
      return (a.col + da.size[0] - 1 + a.row + da.size[1] - 1) - (b.col + db.size[0] - 1 + b.row + db.size[1] - 1);
    });
    for (const building of buildingsArr) {
      building.render(ctx, this.grid, selectedBuilding?.id === building.id, time);
    }

    // Prévisualisation placement
    if (placementMode && mouseWorldPos) {
      this._renderPlacementPreview(ctx, placementMode, mouseWorldPos);
    }
  }

  _renderTile(ctx, tile, time) {
    const { x, y } = this.grid.tileToScreen(tile.col, tile.row);
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;

    // ── Sprite SVG si disponible ──────────────────────────────
    if (this.assets) {
      const meta = TILE_SPRITES[tile.terrain.id];
      const sprite = meta && this.assets.get(`tile_${tile.terrain.id}`);
      if (sprite) {
        ctx.drawImage(sprite, x - meta.ax, y - meta.ay, meta.w, meta.h);
        // Highlight placement/sélection (toujours rendu)
        if (tile.highlighted) {
          ctx.beginPath();
          ctx.moveTo(x, y); ctx.lineTo(x + hw, y + hh);
          ctx.lineTo(x, y + TILE_H); ctx.lineTo(x - hw, y + hh);
          ctx.closePath();
          ctx.fillStyle = tile.validPlacement ? 'rgba(63,185,80,0.4)' : 'rgba(248,81,73,0.4)';
          ctx.fill();
        }
        // Décorations (arbres, rochers…)
        if (tile.buildingId === null) this._drawTileDecoration(ctx, tile, x, y, hw, hh);
        return;
      }
    }

    // ── Fallback procédural ───────────────────────────────────
    const topColor = tile.getTerrainColor(time);
    const leftColor = Renderer.darken(tile.terrain.color, 0.3);
    const rightColor = Renderer.darken(tile.terrain.color, 0.15);
    const depth = tile.terrain.id === 'water' ? 0 : 8;

    // Face top (losange)
    ctx.beginPath();
    ctx.moveTo(x,      y);
    ctx.lineTo(x + hw, y + hh);
    ctx.lineTo(x,      y + TILE_H);
    ctx.lineTo(x - hw, y + hh);
    ctx.closePath();
    ctx.fillStyle = topColor;
    ctx.fill();

    if (depth > 0) {
      // Face gauche
      ctx.beginPath();
      ctx.moveTo(x - hw, y + hh);
      ctx.lineTo(x,      y + TILE_H);
      ctx.lineTo(x,      y + TILE_H + depth);
      ctx.lineTo(x - hw, y + hh + depth);
      ctx.closePath();
      ctx.fillStyle = leftColor;
      ctx.fill();

      // Face droite
      ctx.beginPath();
      ctx.moveTo(x,      y + TILE_H);
      ctx.lineTo(x + hw, y + hh);
      ctx.lineTo(x + hw, y + hh + depth);
      ctx.lineTo(x,      y + TILE_H + depth);
      ctx.closePath();
      ctx.fillStyle = rightColor;
      ctx.fill();
    }

    // Bordure subtile
    ctx.beginPath();
    ctx.moveTo(x,      y);
    ctx.lineTo(x + hw, y + hh);
    ctx.lineTo(x,      y + TILE_H);
    ctx.lineTo(x - hw, y + hh);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(0,0,0,0.2)';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // Décorations naturelles (arbres, rochers, herbe)
    if (tile.buildingId === null) {
      this._drawTileDecoration(ctx, tile, x, y, hw, hh);
    }

    // Highlight sélection/placement
    if (tile.highlighted) {
      ctx.beginPath();
      ctx.moveTo(x,      y);
      ctx.lineTo(x + hw, y + hh);
      ctx.lineTo(x,      y + TILE_H);
      ctx.lineTo(x - hw, y + hh);
      ctx.closePath();
      ctx.fillStyle = tile.validPlacement
        ? 'rgba(63,185,80,0.35)'
        : 'rgba(248,81,73,0.35)';
      ctx.fill();
    }
  }

  // ── DÉCORATIONS ────────────────────────────────────────────────────
  _drawTileDecoration(ctx, tile, x, y, hw, hh) {
    // Centre de la tile en screen space
    const tcx = x;
    const tcy = y + hh;

    switch (tile.terrain.id) {
      case 'forest':
        for (const off of tile._decorOffsets) {
          const tx = tcx + off.dx * hw * 0.75;
          const ty = tcy + off.dy * hh * 1.2;
          this._drawTree(ctx, tx, ty, 9 * tile._decorSize);
        }
        break;
      case 'mountain':
        for (const off of tile._decorOffsets.slice(0, 2)) {
          const rx = tcx + off.dx * hw * 0.55;
          const ry = tcy + off.dy * hh * 0.8;
          this._drawRock(ctx, rx, ry, 8 * tile._decorSize);
        }
        break;
      case 'grass':
        if (tile._decorSize > 1.1) {
          const off = tile._decorOffsets[0];
          this._drawGrassTuft(ctx, tcx + off.dx * hw * 0.5, tcy + off.dy * hh * 0.8);
        }
        break;
      case 'fertile':
        for (const off of tile._decorOffsets.slice(0, 2)) {
          this._drawFlower(ctx, tcx + off.dx * hw * 0.55, tcy + off.dy * hh * 0.8, tile.col, tile.row);
        }
        break;
      case 'desert':
        if (tile._decorSize > 1.2) {
          const off = tile._decorOffsets[0];
          this._drawCactus(ctx, tcx + off.dx * hw * 0.4, tcy + off.dy * hh * 0.6);
        }
        break;
    }
  }

  _drawTree(ctx, cx, cy, size) {
    // Ombre au sol
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, size * 0.55, size * 0.18, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();
    // Tronc
    ctx.fillStyle = '#5C3A1E';
    ctx.fillRect(cx - 2, cy - size * 0.3, 4, size * 0.38);
    // Feuillage bas (plus sombre)
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.42, size * 0.58, 0, Math.PI * 2);
    ctx.fillStyle = '#1A4018';
    ctx.fill();
    // Feuillage milieu
    ctx.beginPath();
    ctx.arc(cx - size * 0.05, cy - size * 0.62, size * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = '#2D6A28';
    ctx.fill();
    // Feuillage haut
    ctx.beginPath();
    ctx.arc(cx, cy - size * 0.82, size * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#3D8030';
    ctx.fill();
    // Reflet lumineux
    ctx.beginPath();
    ctx.arc(cx - size * 0.22, cy - size * 0.85, size * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(100,210,80,0.32)';
    ctx.fill();
  }

  _drawRock(ctx, cx, cy, size) {
    // Ombre
    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 0.22, size * 0.85, size * 0.25, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();
    // Corps rocher principal
    ctx.beginPath();
    ctx.ellipse(cx, cy - size * 0.1, size * 0.9, size * 0.62, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#636363';
    ctx.fill();
    // Face éclairée gauche
    ctx.beginPath();
    ctx.ellipse(cx - size * 0.22, cy - size * 0.28, size * 0.58, size * 0.38, -0.35, 0, Math.PI * 2);
    ctx.fillStyle = '#909090';
    ctx.fill();
    // Reflet haut
    ctx.beginPath();
    ctx.ellipse(cx - size * 0.3, cy - size * 0.42, size * 0.24, size * 0.14, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    // Petit rocher à côté
    if (size > 6) {
      ctx.beginPath();
      ctx.ellipse(cx + size * 0.7, cy + size * 0.05, size * 0.38, size * 0.26, 0.2, 0, Math.PI * 2);
      ctx.fillStyle = '#555';
      ctx.fill();
    }
  }

  _drawGrassTuft(ctx, cx, cy) {
    ctx.lineWidth = 1.5;
    const blades = [[-5, -11, -3, -6], [-2, -13, 0, -6], [2, -12, 4, -6], [5, -10, 3, -6]];
    const bladeColors = ['#6DBF44', '#52A030', '#6DBF44', '#4FA028'];
    for (let i = 0; i < blades.length; i++) {
      const [bx, by, ex, ey] = blades[i];
      ctx.beginPath();
      ctx.moveTo(cx + ex, cy - ey * 0.1);
      ctx.quadraticCurveTo(cx + bx * 0.5, cy + by * 0.6, cx + bx, cy + by);
      ctx.strokeStyle = bladeColors[i];
      ctx.stroke();
    }
  }

  _drawFlower(ctx, cx, cy, col, row) {
    const colors = ['#FF7070', '#FFD060', '#FF90B0', '#80D870'];
    const color = colors[(col * 3 + row * 7) & 3];
    // Tige
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - 9);
    ctx.strokeStyle = '#4A8030';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Pétales
    ctx.beginPath();
    ctx.arc(cx, cy - 9, 4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    // Centre
    ctx.beginPath();
    ctx.arc(cx, cy - 9, 1.8, 0, Math.PI * 2);
    ctx.fillStyle = '#FFE060';
    ctx.fill();
  }

  _drawCactus(ctx, cx, cy) {
    // Corps principal
    ctx.fillStyle = '#4A8040';
    ctx.fillRect(cx - 4, cy - 22, 8, 22);
    // Bras gauche
    ctx.fillRect(cx - 12, cy - 16, 8, 5);
    ctx.fillRect(cx - 12, cy - 22, 5, 8);
    // Bras droit
    ctx.fillRect(cx + 4, cy - 14, 8, 5);
    ctx.fillRect(cx + 7, cy - 20, 5, 8);
    // Contour foncé
    ctx.strokeStyle = '#2A5020';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(cx - 4, cy - 22, 8, 22);
    // Épines
    ctx.strokeStyle = '#C8D090';
    ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + 4, cy - 5 - i * 5);
      ctx.lineTo(cx + 8, cy - 3 - i * 5);
      ctx.stroke();
    }
  }

  _renderPlacementPreview(ctx, buildingDef, mouseWorldPos) {
    const { col, row } = this.grid.screenToTile(mouseWorldPos.x, mouseWorldPos.y);
    const [sw, sh] = buildingDef.size;

    // Reset all highlights
    for (let c = 0; c < GRID_COLS; c++) {
      for (let r = 0; r < GRID_ROWS; r++) {
        this.tiles[c][r].highlighted = false;
        this.tiles[c][r].validPlacement = false;
      }
    }

    const canPlace = this.canPlaceBuilding(col, row, buildingDef);
    for (let dc = 0; dc < sw; dc++) {
      for (let dr = 0; dr < sh; dr++) {
        const t = this.getTile(col + dc, row + dr);
        if (t) {
          t.highlighted = true;
          t.validPlacement = canPlace;
        }
      }
    }
    return { col, row, canPlace };
  }

  clearHighlights() {
    for (let c = 0; c < GRID_COLS; c++) {
      for (let r = 0; r < GRID_ROWS; r++) {
        this.tiles[c][r].highlighted = false;
        this.tiles[c][r].validPlacement = false;
      }
    }
  }

  /** Sérialisation pour sauvegarde */
  serialize() {
    return {
      seed: this.seed,
      buildings: Array.from(this.buildings.entries()).map(([id, b]) => ({
        id, ...b.serialize()
      })),
    };
  }

  /** Restauration depuis sauvegarde */
  restore(data, BuildingClass) {
    this.generate(data.seed);
    for (const bData of data.buildings) {
      const def = BUILDINGS[bData.typeId];
      if (!def) continue;
      const building = new BuildingClass(bData.id, bData.typeId, bData.col, bData.row);
      building.level = bData.level || 1;
      this.buildings.set(bData.id, building);
      const [sw, sh] = def.size;
      for (let dc = 0; dc < sw; dc++) {
        for (let dr = 0; dr < sh; dr++) {
          const tile = this.getTile(bData.col + dc, bData.row + dr);
          if (tile) { tile.buildingId = bData.id; tile.buildingAnchor = dc === 0 && dr === 0; }
        }
      }
      if (bData.id >= this._buildingIdCounter) this._buildingIdCounter = bData.id + 1;
    }
  }
}
