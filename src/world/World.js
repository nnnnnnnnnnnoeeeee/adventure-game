/**
 * World — Carte complète 40×40 tiles, gestion bâtiments et état monde
 */
import { Tile } from './Tile.js';
import { IsometricGrid, GRID_COLS, GRID_ROWS, TILE_W, TILE_H } from './IsometricGrid.js';
import { TerrainGenerator } from './TerrainGenerator.js';
import { BUILDINGS } from '../data/buildings.js';
import { Renderer } from '../engine/Renderer.js';
import { TILE_SPRITES } from '../data/sprites.js';
import { Building } from '../entities/Building.js';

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
        const terrainId = terrainMap[col] ? terrainMap[col][row] : 'grass';
        this.tiles[col].push(new Tile(col, row, terrainId));
      }
    }
  }

  getTile(col, row) {
    if (this.tiles && this.tiles[col] && this.tiles[col][row]) {
      return this.tiles[col][row];
    }
    return null;
  }

  /** Vérifie si un bâtiment peut être placé à (col, row) */
  canPlaceBuilding(col, row, buildingDef) {
    if (!buildingDef || !buildingDef.size) return false;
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
  placeBuilding(col, row, buildingDef, BuildingClass, owner = 'player') {
    if (!this.canPlaceBuilding(col, row, buildingDef)) return null;

    const id = ++this._buildingIdCounter;
    const [sw, sh] = buildingDef.size;
    const building = new BuildingClass(id, buildingDef.id, col, row, owner);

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

  setupAITerritories(aiPlayers) {
    this._aiPlayers = aiPlayers;
  }

  renderAITerritories(ctx, aiPlayers) {
    if (!aiPlayers) return;
    for (const ai of aiPlayers) {
      if (!ai.territory) continue;
      const { col: tc, row: tr, size } = ai.territory;
      const color = ai.color;

      const r = parseInt(color.slice(1, 3), 16);
      const g = parseInt(color.slice(3, 5), 16);
      const b = parseInt(color.slice(5, 7), 16);

      // Teinte des tiles du territoire
      for (let dc = 0; dc < size; dc++) {
        for (let dr = 0; dr < size; dr++) {
          const tile = this.tiles[tc + dc]?.[tr + dr];
          if (!tile) continue;
          const { x, y } = this.grid.tileToScreen(tc + dc, tr + dr);
          const hw = TILE_W / 2;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + hw, y + TILE_H / 2);
          ctx.lineTo(x, y + TILE_H);
          ctx.lineTo(x - hw, y + TILE_H / 2);
          ctx.closePath();
          ctx.fillStyle = `rgba(${r},${g},${b},0.12)`;
          ctx.fill();
        }
      }

      // Bordure en pointillés autour du territoire
      const corners = [
        this.grid.tileToScreen(tc, tr),
        this.grid.tileToScreen(tc + size, tr),
        this.grid.tileToScreen(tc + size, tr + size),
        this.grid.tileToScreen(tc, tr + size),
      ];
      const hw = TILE_W / 2, hh = TILE_H / 2;
      ctx.strokeStyle = `rgba(${r},${g},${b},0.5)`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y + hh);
      ctx.lineTo(corners[1].x, corners[1].y + hh);
      ctx.lineTo(corners[2].x, corners[2].y + hh);
      ctx.lineTo(corners[3].x, corners[3].y + hh);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);

      // Label du nom de la civilisation (au centre-ville)
      const capCol = tc + 2, capRow = tr + 2;
      const capScreen = this.grid.tileToScreen(capCol, capRow);

      ctx.save();
      ctx.font = 'bold 11px Cinzel, serif';
      ctx.fillStyle = color;
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 3;
      ctx.textAlign = 'center';
      const labelX = capScreen.x;
      const labelY = capScreen.y - 28;
      ctx.strokeText(ai.name, labelX, labelY);
      ctx.fillText(ai.name, labelX, labelY);
      ctx.restore();
    }
  }

  /** Mise à jour des entités du monde (Unités) */
  update(dt, playerArmy = [], aiPlayers = []) {
    for (const unit of playerArmy) {
      unit.update(dt, this.grid);
    }
    for (const ai of aiPlayers) {
      for (const unit of ai.army) {
        unit.update(dt, this.grid);
      }
    }
  }

  /** Rendu de la carte */
  render(ctx, camera, selectedBuilding, placementMode, mouseWorldPos, time, aiPlayers, playerArmy = [], selectedUnit = null) {
    this._time = time;

    // Tri painter's algorithm : rendu row+col croissant
    const cols = this.tiles.length;
    const rows = cols > 0 ? this.tiles[0].length : 0;

    for (let depth = 0; depth < cols + rows - 1; depth++) {
      for (let col = 0; col < cols; col++) {
        const row = depth - col;
        if (row < 0 || row >= rows) continue;
        const tile = this.tiles[col][row];
        if (tile) this._renderTile(ctx, tile, time);
      }
    }

    // Territoires IA
    this.renderAITerritories(ctx, aiPlayers);

    // Récupération de toutes les entités dynamiques (bâtiments + unités)
    const renderables = [];

    // Bâtiments
    for (const building of this.buildings.values()) {
      const def = BUILDINGS[building.typeId];
      // Profondeur du bâtiment (basée sur son coin inférieur le plus bas)
      const depth = building.col + def.size[0] - 1 + building.row + def.size[1] - 1;
      renderables.push({ type: 'building', entity: building, depth });
    }

    // Unités Joueur
    for (const unit of playerArmy) {
      if (unit.worldX !== undefined && unit.hp > 0) {
        renderables.push({ type: 'unit', entity: unit, depth: unit.col + unit.row });
      }
    }

    // Unités IA
    if (aiPlayers) {
      for (const ai of aiPlayers) {
        for (const unit of ai.army) {
          if (unit.worldX !== undefined && unit.hp > 0) {
            renderables.push({ type: 'unit', entity: unit, depth: unit.col + unit.row });
          }
        }
      }
    }

    // Tri (Painter's algorithm)
    renderables.sort((a, b) => a.depth - b.depth);

    // Rendu
    for (const item of renderables) {
      if (item.type === 'building') {
        item.entity.render(ctx, this.grid, selectedBuilding?.id === item.entity.id, time, false, this.game.particles);
      } else if (item.type === 'unit') {
        const isSel = (selectedUnit && selectedUnit.id === item.entity.id);
        item.entity.render(ctx, this.grid, isSel, time);
      }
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
        const sway = Math.sin(time * 0.8 + tile.col * 0.5 + tile.row * 0.3) * 5;
        if (tile.buildingId === null) this._drawTileDecoration(ctx, tile, x, y, hw, hh, sway);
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
    ctx.moveTo(x, y);
    ctx.lineTo(x + hw, y + hh);
    ctx.lineTo(x, y + TILE_H);
    ctx.lineTo(x - hw, y + hh);
    ctx.closePath();
    ctx.fillStyle = topColor;
    ctx.fill();

    if (depth > 0) {
      // Face gauche
      ctx.beginPath();
      ctx.moveTo(x - hw, y + hh);
      ctx.lineTo(x, y + TILE_H);
      ctx.lineTo(x, y + TILE_H + depth);
      ctx.lineTo(x - hw, y + hh + depth);
      ctx.closePath();
      ctx.fillStyle = leftColor;
      ctx.fill();

      // Face droite
      ctx.beginPath();
      ctx.moveTo(x, y + TILE_H);
      ctx.lineTo(x + hw, y + hh);
      ctx.lineTo(x + hw, y + hh + depth);
      ctx.lineTo(x, y + TILE_H + depth);
      ctx.closePath();
      ctx.fillStyle = rightColor;
      ctx.fill();
    }

    // Bordure subtile
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + hw, y + hh);
    ctx.lineTo(x, y + TILE_H);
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
      ctx.moveTo(x, y);
      ctx.lineTo(x + hw, y + hh);
      ctx.lineTo(x, y + TILE_H);
      ctx.lineTo(x - hw, y + hh);
      ctx.closePath();
      ctx.fillStyle = tile.validPlacement
        ? 'rgba(63,185,80,0.35)'
        : 'rgba(248,81,73,0.35)';
      ctx.fill();
    }
  }

  // ── DÉCORATIONS ────────────────────────────────────────────────────
  _drawTileDecoration(ctx, tile, x, y, hw, hh, sway = 0) {
    // Centre de la tile en screen space
    const tcx = x;
    const tcy = y + hh;

    switch (tile.terrain.id) {
      case 'forest':
        for (const off of tile._decorOffsets) {
          const tx = tcx + off.dx * hw * 0.75;
          const ty = tcy + off.dy * hh * 1.2;
          this._drawTree(ctx, tx, ty, 9 * tile._decorSize, sway);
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
          this._drawGrassTuft(ctx, tcx + off.dx * hw * 0.5, tcy + off.dy * hh * 0.8, sway);
        }
        break;
      case 'fertile':
        for (const off of tile._decorOffsets.slice(0, 2)) {
          this._drawFlower(ctx, tcx + off.dx * hw * 0.55, tcy + off.dy * hh * 0.8, tile.col, tile.row, sway);
        }
        break;
      case 'desert':
        if (tile._decorSize > 1.2) {
          const off = tile._decorOffsets[0];
          this._drawCactus(ctx, tcx + off.dx * hw * 0.4, tcy + off.dy * hh * 0.6, sway);
        }
        break;
    }
  }

  _drawTree(ctx, cx, cy, size, sway = 0) {
    // Ombre au sol
    ctx.beginPath();
    ctx.ellipse(cx, cy + 3, size * 0.55, size * 0.18, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();

    // Appliquer le sway au feuillage
    const sx = cx + sway;

    // Tronc (fixé au sol)
    ctx.fillStyle = '#5C3A1E';
    ctx.fillRect(cx - 2, cy - size * 0.3, 4, size * 0.38);

    // Feuillage bas (plus sombre)
    ctx.beginPath();
    ctx.arc(sx, cy - size * 0.42, size * 0.58, 0, Math.PI * 2);
    ctx.fillStyle = '#1A4018';
    ctx.fill();
    // Feuillage milieu
    ctx.beginPath();
    ctx.arc(sx - size * 0.05, cy - size * 0.62, size * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = '#2D6A28'; 
    ctx.fill();
    // Feuillage haut
    ctx.beginPath();
    ctx.arc(sx, cy - size * 0.82, size * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#3D8030';
    ctx.fill();
    // Reflet lumineux
    ctx.beginPath();
    ctx.arc(sx - size * 0.22, cy - size * 0.85, size * 0.15, 0, Math.PI * 2);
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

  _drawGrassTuft(ctx, cx, cy, sway = 0) {
    ctx.strokeStyle = '#4D7A2C';
    ctx.lineWidth = 1.5;
    const sx = cx + sway * 0.5;
    for (let i = -2; i <= 2; i += 2) {
      ctx.beginPath();
      ctx.moveTo(cx + i, cy);
      ctx.quadraticCurveTo(cx + i + sway, cy - 6, sx + i * 1.5, cy - 10);
      ctx.stroke();
    }
  }

  _drawFlower(ctx, cx, cy, col, row, sway = 0) {
    const hue = (col * 31 + row * 17) % 360;
    const sx = cx + sway * 0.4;
    // Tige
    ctx.strokeStyle = '#2D5A1B';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(sx, cy - 6);
    ctx.stroke();
    // Pétales
    ctx.fillStyle = `hsl(${hue}, 70%, 60%)`;
    ctx.beginPath();
    ctx.arc(sx, cy - 7, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawCactus(ctx, cx, cy, sway = 0) {
    const sx = cx + sway * 0.3;
    ctx.fillStyle = '#2D5A1B';
    // Tronc
    ctx.fillRect(cx - 2, cy - 12, 4, 12);
    // Bras (un peu de sway sur les bras aussi)
    ctx.fillRect(sx - 6, cy - 8, 4, 2);
    ctx.fillRect(sx - 6, cy - 11, 2, 5);
    ctx.fillRect(sx + 2, cy - 10, 4, 2);
    ctx.fillRect(sx + 4, cy - 14, 2, 6);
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

    // Ghost building rendering
    if (canPlace) {
      if (!this._ghostBuilding || this._ghostBuilding.typeId !== buildingDef.id) {
        this._ghostBuilding = new Building('ghost', buildingDef.id, col, row, 'player');
      }
      this._ghostBuilding.col = col;
      this._ghostBuilding.row = row;
      this._ghostBuilding.render(ctx, this.grid, false, this._time, true);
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
      const building = new BuildingClass(bData.id, bData.typeId, bData.col, bData.row, bData.owner || 'player');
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
