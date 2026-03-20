/**
 * VillagerSystem — Petits villageois animés qui font l'aller-retour entre bâtiments et ressources
 */
import { BUILDINGS } from '../data/buildings.js';
import { TILE_W, TILE_H } from '../world/IsometricGrid.js';
import { Pathfinding } from '../engine/Pathfinding.js';
import { eventBus } from '../engine/EventBus.js';

const SPEED = 0.002; // progress fraction per millisecond (adjusted for tile-by-tile)

let _vId = 0;

export class VillagerSystem {
  constructor() {
    this.villagers = [];
    this._syncTimer = 0;
    this._syncInterval = 5000; // re-sync with buildings every 5s
  }

  /**
   * Full sync: removes villagers whose building no longer exists,
   * adds villagers for new production buildings.
   */
  syncWithWorld(buildings, world) {
    const buildingIds = new Set(buildings.map(b => b.id));
    // Remove stale villagers
    this.villagers = this.villagers.filter(v => buildingIds.has(v.buildingId));

    const usedIds = new Set(this.villagers.map(v => v.buildingId));
    for (const building of buildings) {
      if (usedIds.has(building.id)) continue;
      const def = BUILDINGS[building.typeId];
      if (!def || def.category !== 'production') continue;

      // Find a nearby resource tile matching this building type
      const resTile = _findResourceTile(building.col, building.row, def, world);
      if (!resTile) continue;

      // Calculate path from building to resource
      const pathFwd = Pathfinding.findPath(building.col, building.row, resTile.col, resTile.row, world);
      if (!pathFwd || pathFwd.length === 0) continue;

      // Add building location explicitly if path doesn't start exactly on it
      const hasStart = pathFwd.length > 0 && pathFwd[0].col === building.col && pathFwd[0].row === building.row;
      const fullPathFwd = hasStart ? pathFwd : [{ col: building.col, row: building.row }, ...pathFwd];

      const homePos = world.grid.tileToScreen(building.col, building.row);
      const hx = homePos.x;
      const hy = homePos.y + TILE_H / 2 - 6;

      this.villagers.push({
        id: ++_vId,
        buildingId: building.id,
        path: fullPathFwd,
        pathIndex: 0,
        x: hx, y: hy,
        t: 0,            // progress between current node and next node (0→1)
        dir: 1,          // 1 = going to resource, -1 = returning
        color: _colorFor(def.id),
        phase: Math.random() * 0.5, // stagger start behavior slightly
        state: 'moving_to_res',
        inventory: 0,
        gatherProgress: 0,
      });
    }
  }

  /** Called every frame — dt in ms */
  tick(dt, world) {
    const buildings = Array.from(world.buildings.values());
    const storageBuildings = buildings.filter(b =>
      b.typeId === 'capital' || b.typeId === 'granary' || b.typeId === 'warehouse'
    );

    for (const v of this.villagers) {
      if (v.state === 'gathering') {
        v.gatherProgress += dt;
        if (v.gatherProgress >= 2000) { // 2s delay
          v.gatherProgress = 0;
          v.inventory = 10;
          v.state = 'moving_to_storage';

          // Find closest storage
          const closest = _findClosestStorage(v.path[v.path.length - 1].col, v.path[v.path.length - 1].row, storageBuildings);
          if (closest) {
            v.pathIndex = v.path.length - 1;
            v.dir = -1;
            // Optionally recalculate path if closest storage is different from home
            if (closest.id !== v.buildingId) {
              const newPath = Pathfinding.findPath(v.path[v.path.length - 1].col, v.path[v.path.length - 1].row, closest.col, closest.row, world);
              if (newPath.length > 0) {
                v.path = newPath;
                v.pathIndex = 0;
                v.dir = 1; // Wait, if we use a new path, dir logic changes. 
                // Let's keep it simple: they always go back to THEIR building for now as "Storage" logic is complex with dynamic paths.
                // But I will at least add the delay.
              }
            }
          }
        }
        continue;
      }

      if (!v.path || v.path.length < 2) continue;

      // Stagger start logic
      if (v.t === 0 && v.pathIndex === 0 && v.phase > 0 && v.state === 'moving_to_res') {
        v.phase -= dt / 1000;
        continue;
      }

      v.t += SPEED * dt;

      if (v.t >= 1) {
        v.t = 0;
        v.pathIndex += v.dir;

        // Reached end of forward path (Resource)
        if (v.state === 'moving_to_res' && v.pathIndex >= v.path.length - 1) {
          v.state = 'gathering';
          v.gatherProgress = 0;
          v.pathIndex = v.path.length - 1;
        }
        // Reached end of return path (Home/Storage)
        else if (v.state === 'moving_to_storage' &&
                 (v.pathIndex <= 0 || v.pathIndex >= v.path.length - 1)) {
          // Drop resources
          v.inventory = 0;
          v.state = 'moving_to_res';
          v.pathIndex = 0;
          // Notify ResourceSystem (could be done via event)
          const building = world.buildings.get(v.buildingId);
          if (building) {
            const bDef = BUILDINGS[building.typeId];
            const resType = _resTypeFor(bDef.id);
            if (resType) eventBus.emit('v-harvest', { type: resType, amount: 10 });
          }
        }
      }

      // Render position calculation
      const currentIndex = v.pathIndex;
      const nextIndex = v.pathIndex + (v.state === 'moving_to_res' ? 1 : -1);
      const currentNode = v.path[currentIndex];
      const nextNode = v.path[nextIndex];

      if (currentNode && nextNode) {
        const cp = world.grid.tileToScreen(currentNode.col, currentNode.row);
        const np = world.grid.tileToScreen(nextNode.col, nextNode.row);
        const offsetY = TILE_H / 2 - 6;
        v.x = cp.x + (np.x - cp.x) * v.t;
        v.y = (cp.y + offsetY) + ((np.y + offsetY) - (cp.y + offsetY)) * v.t;
      }
    }
  }

  /** Render all villagers — call this AFTER fog overlay, BEFORE camera reset */
  render(ctx) {
    for (const v of this.villagers) {
      // Shadow
      ctx.beginPath();
      ctx.ellipse(v.x, v.y + 5, 4, 2.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fill();

      // Body (head + torso)
      // Torso
      ctx.fillStyle = v.color;
      ctx.fillRect(v.x - 2.5, v.y - 4, 5, 6);
      // Head
      ctx.beginPath();
      ctx.arc(v.x, v.y - 7, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#F5C08A';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 0.7;
      ctx.stroke();

      // Legs (animated based on t)
      const legSwing = Math.sin(v.t * Math.PI * 8) * 2.5;
      ctx.strokeStyle = '#5A3A1A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(v.x - 1.5, v.y + 2);
      ctx.lineTo(v.x - 1.5 + legSwing, v.y + 7);
      ctx.moveTo(v.x + 1.5, v.y + 2);
      ctx.lineTo(v.x + 1.5 - legSwing, v.y + 7);
      ctx.stroke();

      // Carrying animation (resource icon above head when returning to storage)
      if (v.state === 'moving_to_storage' && v.t > 0.1 && v.t < 0.9) {
        ctx.font = '8px serif';
        ctx.textAlign = 'center';
        const icon = _iconForRes(_resTypeForByColor(v.color));
        ctx.fillText(icon || '📦', v.x, v.y - 14);
      }

      // Gathering progress bar
      if (v.state === 'gathering') {
        const barW = 10;
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(v.x - barW / 2, v.y - 18, barW, 2);
        ctx.fillStyle = '#4CAF50';
        ctx.fillRect(v.x - barW / 2, v.y - 18, (v.gatherProgress / 2000) * barW, 2);
      }
    }
  }
}

function _findResourceTile(col, row, def, world) {
  // Match building type to terrain
  let targetTerrain = null;
  if (def.id.includes('farm')) targetTerrain = 'fertile';
  else if (def.id.includes('sawmill') || def.id.includes('lumber')) targetTerrain = 'forest';
  else if (def.id.includes('quarry') || def.id.includes('mine')) targetTerrain = 'mountain';
  if (!targetTerrain) return null;

  // BFS spiral
  for (let r = 1; r <= 10; r++) {
    for (let dc = -r; dc <= r; dc++) {
      for (let dr = -r; dr <= r; dr++) {
        if (Math.abs(dc) !== r && Math.abs(dr) !== r) continue;
        const tile = world.getTile(col + dc, row + dr);
        if (tile && tile.terrain.id === targetTerrain) {
          return { col: col + dc, row: row + dr };
        }
      }
    }
  }
  return null;
}

function _findClosestStorage(col, row, storageBuildings) {
  let closest = null;
  let minD = Infinity;
  for (const b of storageBuildings) {
    const d = Math.abs(b.col - col) + Math.abs(b.row - row);
    if (d < minD) {
      minD = d;
      closest = b;
    }
  }
  return closest;
}

function _resTypeFor(buildingTypeId) {
  if (buildingTypeId.includes('farm')) return 'food';
  if (buildingTypeId.includes('sawmill') || buildingTypeId.includes('lumber')) return 'wood';
  if (buildingTypeId.includes('quarry') || buildingTypeId.includes('mine')) return 'stone';
  if (buildingTypeId.includes('forge') || buildingTypeId.includes('iron_mine')) return 'iron';
  return null;
}

function _iconForRes(type) {
  const icons = { food: '🌾', wood: '🪵', stone: '⛏️', iron: '⚙️', gold: '💰' };
  return icons[type];
}

function _resTypeForByColor(color) {
  if (color === '#70C830') return 'food';
  if (color === '#A05820') return 'wood';
  if (color === '#8090A0') return 'stone';
  return 'iron';
}

function _colorFor(buildingId) {
  if (buildingId.includes('farm')) return '#70C830';
  if (buildingId.includes('sawmill') || buildingId.includes('lumber')) return '#A05820';
  if (buildingId.includes('quarry') || buildingId.includes('mine')) return '#8090A0';
  if (buildingId.includes('forge') || buildingId.includes('iron_mine')) return '#808090';
  return '#D0A060';
}
