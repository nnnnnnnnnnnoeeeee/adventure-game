/**
 * MapUnitSystem — Gestion des unités visibles sur la carte monde
 */
import { UNIT_TYPES } from '../data/units.js';
import { TILE_W, TILE_H } from '../world/IsometricGrid.js';
import { eventBus } from '../engine/EventBus.js';
import { Pathfinding } from '../engine/Pathfinding.js';

let _mapUnitIdCounter = 0;

export class MapUnit {
  constructor(typeId, col, row, owner = 'player') {
    this.id = ++_mapUnitIdCounter;
    this.typeId = typeId;
    this.col = col;
    this.row = row;
    this.owner = owner; // 'player' or 'ai_N'
    this.path = []; // remaining steps [{col, row}]
    this.state = 'idle'; // 'idle' | 'moving'
    this._moveTimer = 0;
    this._moveSpeed = 600; // ms per tile
    // Visual interpolation
    this._renderX = 0;
    this._renderY = 0;
    this._prevX = 0;
    this._prevY = 0;
    this._lerpT = 1;

    // Combat
    this.hp = 100; // Will be synced from Unit entity
    this.maxHp = 100;
    this.attackRange = 1.5; // distance in tiles
    this.attackCooldown = 0;
    this.attackSpeed = 1500; // ms between attacks
    this.attackDamage = 10;
    this._attackTimer = 0; // Visuals

    // Element for bonus damage
    const def = UNIT_TYPES[this.typeId];
    this.element = def?.element || 'force';
  }
}

export class MapUnitSystem {
  constructor(world) {
    this.world = world;
    this.units = [];
    this.selectedUnitId = null;
    this.rallyPoints = new Map(); // buildingId → {col, row}
    this.defenseRating = 0; // synced from ResourceSystem
  }

  get selectedUnit() {
    return this.units.find(u => u.id === this.selectedUnitId) || null;
  }

  /** Spawn a unit at (col, row) on the world map */
  spawnUnit(typeId, col, row, owner = 'player') {
    const unit = new MapUnit(typeId, col, row, owner);
    this.units.push(unit);
    eventBus.emit('mapunit:spawned', { unit });
    return unit;
  }

  /** Try to select a unit at (col, row). Returns true if selected */
  trySelect(col, row) {
    const unit = this.units.find(u => u.col === col && u.row === row && u.owner === 'player');
    if (unit) {
      this.selectedUnitId = unit.id;
      return true;
    }
    return false;
  }

  deselect() {
    this.selectedUnitId = null;
  }

  moveSelectedTo(col, row, world) {
    const unit = this.selectedUnit;
    if (!unit) return;
    unit.path = Pathfinding.findPath(unit.col, unit.row, col, row, world, unit.owner);
    if (unit.path.length > 0) unit.state = 'moving';
  }

  /** Set a rally point for a barracks building */
  setRallyPoint(buildingId, col, row) {
    this.rallyPoints.set(buildingId, { col, row });
    eventBus.emit('notification', { message: '🚩 Point de ralliement défini.', type: '' });
  }

  clearRallyPoint(buildingId) {
    this.rallyPoints.delete(buildingId);
  }

  applyRallyPoint(unit, buildingId, world) {
    const rp = this.rallyPoints.get(buildingId);
    if (!rp) return;
    unit.path = Pathfinding.findPath(unit.col, unit.row, rp.col, rp.row, world, unit.owner);
    if (unit.path.length > 0) unit.state = 'moving';
  }

  removeUnit(unitId) {
    this.units = this.units.filter(u => u.id !== unitId);
    if (this.selectedUnitId === unitId) this.selectedUnitId = null;
  }

  /** Update movement and combat — dt in ms */
  tick(dt) {
    // 1. Movement
    for (const unit of this.units) {
      if (unit.state !== 'moving' || unit.path.length === 0) continue;
      unit._moveTimer += dt;
      if (unit._moveTimer >= unit._moveSpeed) {
        unit._moveTimer = 0;
        unit._prevX = unit._renderX;
        unit._prevY = unit._renderY;
        unit._lerpT = 0;
        const next = unit.path.shift();
        unit.col = next.col;
        unit.row = next.row;
        if (unit.path.length === 0) unit.state = 'idle';
      }
      // smooth lerp
      unit._lerpT = Math.min(1, unit._lerpT + dt / unit._moveSpeed);
    }

    // 2. Combat (Auto-attack enemies in range)
    for (const unit of this.units) {
      if (unit.attackCooldown > 0) unit.attackCooldown -= dt;
      if (unit._attackTimer > 0) unit._attackTimer -= dt;

      // Basic AI: Find nearest enemy or building
      let nearestTarget = null;
      let minH = Infinity;
      let isBuilding = false;

      // 1. Cibles unités
      for (const other of this.units) {
        if (unit.owner === other.owner) continue; // friendly
        const dh = Pathfinding.heuristic(unit.col, unit.row, other.col, other.row);
        if (dh < minH) {
          minH = dh;
          nearestTarget = other;
          isBuilding = false;
        }
      }

      // 2. Cibles bâtiments
      for (const bld of (this.world?.buildings?.values() ?? [])) {
        if (bld.owner === 'player' || (bld.owner && bld.owner.startsWith('ai_'))) {
          const def = bld.def;
          if (!def) continue;
          const [w, h] = def.size;
          const nearCol = Math.max(bld.col, Math.min(unit.col, bld.col + w - 1));
          const nearRow = Math.max(bld.row, Math.min(unit.row, bld.row + h - 1));
          const dh = Pathfinding.heuristic(unit.col, unit.row, nearCol, nearRow);
          if (dh < minH) {
            minH = dh;
            nearestTarget = bld;
            isBuilding = true;
          }
        }
      }

      if (nearestTarget && minH <= unit.attackRange) {
        // Ennemi à portée, on arrête d'avancer pour attaquer
        if (unit.state === 'moving' && unit.path.length > 0) {
          unit.path = [];
          unit.state = 'idle';
        }

        if (unit.attackCooldown <= 0) {
          // Attack!
          unit.attackCooldown = unit.attackSpeed;
          unit._attackTimer = 200; // 200ms of visual attack state

          let damage = unit.attackDamage;
          let advantage = false;

          if (!isBuilding) {
            // Apply Elemental Advantage
            if (_hasAdvantage(unit.element, nearestTarget.element)) {
              damage = Math.floor(damage * 1.25);
              advantage = true;
            }
            // Apply AoE4 Counter Logic (Lancier > Cavalier > Archer > Lancier)
            if (_hasAoE4Advantage(unit.typeId, nearestTarget.typeId)) {
              damage = Math.floor(damage * 1.50);
              advantage = true;
            }
          } else {
            // Siège de bâtiment
            damage = Math.floor(damage * 1.5);
            // Defense rating reduces damage on player buildings
            if (nearestTarget.owner === 'player' && this.defenseRating > 0) {
              damage = Math.max(1, damage - Math.floor(this.defenseRating * 0.5));
            }
            advantage = true;
          }

          nearestTarget.hp -= damage;

          let targetCol = nearestTarget.col;
          let targetRow = nearestTarget.row;
          if (isBuilding) {
            targetCol += Math.floor(nearestTarget.def.size[0] / 2);
            targetRow += Math.floor(nearestTarget.def.size[1] / 2);
          }

          eventBus.emit('fx:damage', {
            col: targetCol, row: targetRow,
            amount: damage,
            color: advantage ? '#FFD700' : '#FF3333'
          });

          if (nearestTarget.hp <= 0) {
            eventBus.emit('fx:death', { col: targetCol, row: targetRow });

            if (isBuilding) {
              const typeId = nearestTarget.typeId;
              const owner = nearestTarget.owner;
              this.world.removeBuilding(nearestTarget.id);
              if (typeId === 'capital') {
                eventBus.emit('notification', { message: `🔥 Bataille : Une Capitale a été rasée !`, type: 'gold' });
              } else {
                eventBus.emit('notification', { message: `💥 Un bâtiment a été détruit.`, type: '' });
              }
            } else {
              this.removeUnit(nearestTarget.id);
              eventBus.emit('mapunit:died', { unit: nearestTarget, killer: unit });
            }
          }
        }
      } else if (unit.owner.startsWith('ai_') && unit.state === 'idle') {
        // AI units behavior placeholder
      }
    }

    // 3. Tours de défense (Auto-attack)
    if (!this._towerCooldowns) this._towerCooldowns = new Map();
    for (const bld of (this.world?.buildings?.values() ?? [])) {
      if (bld.typeId !== 'tower' && bld.typeId !== 'castle') continue; // Les châteaux et tours tirent

      let cd = this._towerCooldowns.get(bld.id) || 0;
      if (cd > 0) {
        this._towerCooldowns.set(bld.id, cd - dt);
        continue;
      }

      const range = bld.typeId === 'castle' ? 4 : 3;
      const dmg = bld.typeId === 'castle' ? 25 : 15;

      let nearestTarget = null;
      let minH = Infinity;

      for (const unit of this.units) {
        if (unit.owner === bld.owner) continue;
        const dh = Pathfinding.heuristic(bld.col, bld.row, unit.col, unit.row);
        if (dh < minH && dh <= range) {
          minH = dh;
          nearestTarget = unit;
        }
      }

      if (nearestTarget) {
        this._towerCooldowns.set(bld.id, 2000); // 1 tir toutes les 2s
        nearestTarget.hp -= dmg;
        eventBus.emit('fx:damage', { col: nearestTarget.col, row: nearestTarget.row, amount: dmg, color: '#AEEEEE' });
        if (nearestTarget.hp <= 0) {
          eventBus.emit('fx:death', { col: nearestTarget.col, row: nearestTarget.row });
          this.removeUnit(nearestTarget.id);
          eventBus.emit('mapunit:died', { unit: nearestTarget, killer: bld });
        }
      }
    }
  }

  /** Render all map units and rally points */
  render(ctx, grid, fogSystem) {
    const hw = TILE_W / 2;
    const hh = TILE_H / 2;

    // Draw rally point flags first (below units)
    for (const [, rp] of this.rallyPoints) {
      const s = grid.tileToScreen(rp.col, rp.row);
      const cx = s.x, cy = s.y + hh;
      ctx.beginPath();
      ctx.moveTo(cx, cy + 2);
      ctx.lineTo(cx, cy - 18);
      ctx.strokeStyle = '#FFD040';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 18);
      ctx.lineTo(cx + 11, cy - 13);
      ctx.lineTo(cx, cy - 8);
      ctx.closePath();
      ctx.fillStyle = '#FFD040';
      ctx.fill();
    }

    // Draw units
    for (const unit of this.units) {
      const fogState = fogSystem ? fogSystem.getState(unit.col, unit.row) : 'visible';
      if (fogState === 'hidden') continue;

      const s = grid.tileToScreen(unit.col, unit.row);
      const cx = s.x;
      const cy = s.y + hh;

      // Update render position
      if (unit._lerpT < 1 && unit._prevX !== 0) {
        unit._renderX = unit._prevX + (cx - unit._prevX) * unit._lerpT;
        unit._renderY = unit._prevY + (cy - unit._prevY) * unit._lerpT;
      } else {
        unit._renderX = cx;
        unit._renderY = cy;
      }

      const rx = unit._renderX, ry = unit._renderY;
      const isSelected = unit.id === this.selectedUnitId;
      const isPlayer = unit.owner === 'player';
      const def = UNIT_TYPES[unit.typeId];
      const col = isPlayer ? '#4499FF' : '#FF4444';

      // Selection ring
      if (isSelected) {
        ctx.beginPath();
        ctx.ellipse(rx, ry + 3, hw * 0.55, hh * 0.4, 0, 0, Math.PI * 2);
        ctx.strokeStyle = '#00FF88';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Animated pulse
        ctx.beginPath();
        ctx.ellipse(rx, ry + 3, hw * 0.65, hh * 0.5, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0,255,136,0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Shadow
      ctx.beginPath();
      ctx.ellipse(rx, ry + 3, hw * 0.38, hh * 0.28, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fill();

      // Body circle
      ctx.beginPath();
      ctx.arc(rx, ry - 10, 9, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#00FF88' : 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Emoji & Attack visual
      ctx.font = '12px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      let emojiY = ry - 10;
      if (unit._attackTimer > 0) {
        emojiY -= 4; // Bump up during attack
        ctx.fillText('💥', rx + 8, ry - 14);
      }
      ctx.fillText(def?.emoji || '⚔️', rx, emojiY);

      // Health indicator (small bar)
      const hpPct = Math.max(0, unit.hp / unit.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(rx - 10, ry - 22, 20, 3);
      ctx.fillStyle = isPlayer ? '#44FF88' : '#FF4444';
      ctx.fillRect(rx - 10, ry - 22, 20 * hpPct, 3);

      // Owner label for AI units
      if (!isPlayer && fogState === 'visible') {
        ctx.font = '9px sans-serif';
        ctx.fillStyle = 'rgba(255,100,100,0.9)';
        ctx.textAlign = 'center';
        ctx.fillText('IA', rx, ry - 26);
      }
      // Moving indicator
      if (unit.state === 'moving') {
        ctx.font = '10px serif';
        ctx.fillText('→', rx + 12, ry - 14);
      }
    }
  }
}

function _hasAdvantage(attackerElem, targetElem) {
  const advantage = {
    'force': 'agilite',
    'agilite': 'chance',
    'chance': 'intel',
    'intel': 'force'
  };
  return advantage[attackerElem] === targetElem;
}

function _hasAoE4Advantage(attackerType, targetType) {
  const advantage = {
    'spearman': 'cavalry',
    'cavalry': 'archer',
    'archer': 'spearman'
  };
  return advantage[attackerType] === targetType;
}
