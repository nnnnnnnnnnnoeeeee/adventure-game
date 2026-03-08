/**
 * CombatSystem — Batailles tour par tour sur grille
 */
import { Unit } from '../entities/Unit.js';
import { UNIT_TYPES } from '../data/units.js';
import { eventBus } from '../engine/EventBus.js';

const COMBAT_COLS = 8;
const COMBAT_ROWS = 6;
const CELL_W = 80;
const CELL_H = 70;

export class CombatSystem {
  constructor() {
    this.active = false;
    this.playerUnits = [];
    this.enemyUnits  = [];
    this.currentTurn = 'player'; // 'player' | 'enemy'
    this.round = 1;
    this.selectedUnit = null;
    this.battlesWon = 0;
    this.battlesLost = 0;
    this._canvas = null;
    this._ctx = null;
    this._pendingAttack = null;
  }

  initCanvas(canvas) {
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d');
  }

  /** Lance une bataille */
  startBattle(playerArmy, enemyArmy) {
    this.active = true;
    this.round = 1;
    this.currentTurn = 'player';
    this.selectedUnit = null;

    // Positionner les unités sur la grille
    this.playerUnits = playerArmy.map((u, i) => {
      u.combatCol = 1;
      u.combatRow = i;
      u.resetTurn();
      return u;
    });

    this.enemyUnits = enemyArmy.map((u, i) => {
      u.combatCol = COMBAT_COLS - 2;
      u.combatRow = i;
      u.resetTurn();
      return u;
    });

    eventBus.emit('combat:started');
    this._updateCombatUI();
  }

  selectUnit(unit) {
    if (unit.owner !== 'player') return;
    if (unit.hasActed && unit.movesLeft === 0) return;
    this.selectedUnit = unit;
    eventBus.emit('combat:unitSelected', { unit });
  }

  /** Clic sur une case de combat */
  handleCombatClick(col, row) {
    if (this.currentTurn !== 'player' || !this.selectedUnit) return;
    const sel = this.selectedUnit;

    // Vérifier si une unité ennemie est sur cette case
    const enemy = this.enemyUnits.find(u => u.combatCol === col && u.combatRow === row && u.isAlive);
    if (enemy) {
      if (sel.canAttack(col, row)) {
        const dmg = sel.attackUnit(enemy);
        eventBus.emit('notification', { message: `⚔️ ${sel.name} inflige ${dmg} dégâts à ${enemy.name}!`, type: '' });
        if (!enemy.isAlive) {
          eventBus.emit('notification', { message: `💀 ${enemy.name} est éliminé !`, type: 'danger' });
        }
        this._checkEndBattle();
        this.selectedUnit = null;
        this._updateCombatUI();
      }
      return;
    }

    // Déplacement
    const occupied = [...this.playerUnits, ...this.enemyUnits].find(
      u => u.combatCol === col && u.combatRow === row && u.isAlive
    );
    if (!occupied && sel.canMoveTo(col, row) && !sel.hasActed) {
      sel.moveTo(col, row);
      this._updateCombatUI();
    }
  }

  endPlayerTurn() {
    if (this.currentTurn !== 'player') return;
    this.currentTurn = 'enemy';
    eventBus.emit('combat:statusChange', { status: 'Tour ennemi...' });
    setTimeout(() => this._aiTurn(), 600);
  }

  _aiTurn() {
    const alive = this.enemyUnits.filter(u => u.isAlive);
    for (const enemy of alive) {
      enemy.resetTurn();
      // IA simple : avancer et attaquer si possible
      const target = this.playerUnits
        .filter(u => u.isAlive)
        .sort((a, b) => {
          const da = Math.abs(a.combatCol - enemy.combatCol) + Math.abs(a.combatRow - enemy.combatRow);
          const db = Math.abs(b.combatCol - enemy.combatCol) + Math.abs(b.combatRow - enemy.combatRow);
          return da - db;
        })[0];

      if (!target) continue;

      if (enemy.canAttack(target.combatCol, target.combatRow)) {
        const dmg = enemy.attackUnit(target);
        if (!target.isAlive) {
          eventBus.emit('notification', { message: `💀 ${target.name} est éliminé !`, type: 'danger' });
        }
      } else {
        // Se déplacer vers la cible
        const dx = Math.sign(target.combatCol - enemy.combatCol);
        const dy = Math.sign(target.combatRow - enemy.combatRow);
        const newCol = enemy.combatCol + dx;
        const newRow = enemy.combatRow + dy;
        const occ = [...this.playerUnits, ...this.enemyUnits].find(
          u => u.combatCol === newCol && u.combatRow === newRow && u.isAlive
        );
        if (!occ) enemy.moveTo(newCol, newRow);
      }
    }

    this._checkEndBattle();
    if (this.active) {
      this.round++;
      this.currentTurn = 'player';
      this.playerUnits.filter(u => u.isAlive).forEach(u => u.resetTurn());
      this.selectedUnit = null;
      eventBus.emit('combat:statusChange', { status: `Votre tour — Round ${this.round}` });
      this._updateCombatUI();
    }
  }

  _checkEndBattle() {
    const playerAlive = this.playerUnits.filter(u => u.isAlive).length;
    const enemyAlive  = this.enemyUnits.filter(u => u.isAlive).length;

    if (enemyAlive === 0) {
      this.battlesWon++;
      this.active = false;
      eventBus.emit('combat:victory', { playerUnits: this.playerUnits.filter(u => u.isAlive) });
      eventBus.emit('notification', { message: '🏆 Victoire ! Vos ennemis sont vaincus.', type: 'success' });
    } else if (playerAlive === 0) {
      this.battlesLost++;
      this.active = false;
      eventBus.emit('combat:defeat');
      eventBus.emit('notification', { message: '💔 Défaite ! Vos troupes ont été anéanties.', type: 'danger' });
    }
  }

  retreat() {
    this.battlesLost++;
    this.active = false;
    eventBus.emit('combat:retreat');
    eventBus.emit('notification', { message: '🏃 Vous vous repliez !', type: '' });
  }

  _updateCombatUI() {
    eventBus.emit('combat:updated', {
      playerUnits: this.playerUnits,
      enemyUnits: this.enemyUnits,
      turn: this.currentTurn,
      round: this.round,
      selectedUnit: this.selectedUnit,
    });
  }

  /** Rendu de la grille de combat */
  render() {
    if (!this._ctx || !this.active) return;
    const ctx = this._ctx;
    const canvas = this._canvas;

    ctx.fillStyle = '#0a1520';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const offsetX = (canvas.width  - COMBAT_COLS * CELL_W) / 2;
    const offsetY = (canvas.height - COMBAT_ROWS * CELL_H) / 2;

    // Grille
    for (let c = 0; c < COMBAT_COLS; c++) {
      for (let r = 0; r < COMBAT_ROWS; r++) {
        const x = offsetX + c * CELL_W;
        const y = offsetY + r * CELL_H;

        ctx.fillStyle = (c + r) % 2 === 0 ? '#111822' : '#0d1520';
        ctx.fillRect(x, y, CELL_W, CELL_H);
        ctx.strokeStyle = '#1a2a3a';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, y, CELL_W, CELL_H);
      }
    }

    // Zone joueur / ennemi
    ctx.fillStyle = 'rgba(63,185,80,0.05)';
    ctx.fillRect(offsetX, offsetY, CELL_W * 3, CELL_H * COMBAT_ROWS);
    ctx.fillStyle = 'rgba(248,81,73,0.05)';
    ctx.fillRect(offsetX + CELL_W * 5, offsetY, CELL_W * 3, CELL_H * COMBAT_ROWS);

    // Highlight sélection
    if (this.selectedUnit) {
      const sel = this.selectedUnit;
      const sx = offsetX + sel.combatCol * CELL_W;
      const sy = offsetY + sel.combatRow * CELL_H;

      // Cases atteignables
      for (let c = 0; c < COMBAT_COLS; c++) {
        for (let r = 0; r < COMBAT_ROWS; r++) {
          const dist = Math.abs(c - sel.combatCol) + Math.abs(r - sel.combatRow);
          if (dist > 0 && dist <= sel.movesLeft && !sel.hasActed) {
            const occ = [...this.playerUnits, ...this.enemyUnits].find(u => u.combatCol === c && u.combatRow === r && u.isAlive);
            if (!occ) {
              ctx.fillStyle = 'rgba(56,139,253,0.25)';
              ctx.fillRect(offsetX + c * CELL_W, offsetY + r * CELL_H, CELL_W, CELL_H);
            }
          }
          // Cases à portée d'attaque
          if (dist > 0 && dist <= sel.range) {
            const enemy = this.enemyUnits.find(u => u.combatCol === c && u.combatRow === r && u.isAlive);
            if (enemy) {
              ctx.fillStyle = 'rgba(248,81,73,0.35)';
              ctx.fillRect(offsetX + c * CELL_W, offsetY + r * CELL_H, CELL_W, CELL_H);
            }
          }
        }
      }

      ctx.strokeStyle = '#E8B84B';
      ctx.lineWidth = 2;
      ctx.strokeRect(sx + 1, sy + 1, CELL_W - 2, CELL_H - 2);
    }

    // Unités joueur
    for (const unit of this.playerUnits.filter(u => u.isAlive)) {
      this._renderUnit(ctx, unit, offsetX, offsetY, '#3FB950');
    }
    // Unités ennemies
    for (const unit of this.enemyUnits.filter(u => u.isAlive)) {
      this._renderUnit(ctx, unit, offsetX, offsetY, '#F85149');
    }
  }

  _renderUnit(ctx, unit, ox, oy, color) {
    const x = ox + unit.combatCol * CELL_W;
    const y = oy + unit.combatRow * CELL_H;
    const cx = x + CELL_W / 2;
    const cy = y + CELL_H / 2;

    // Fond
    ctx.fillStyle = color + '33';
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = unit.hasActed ? 1 : 2;
    ctx.stroke();

    // Emoji
    ctx.font = '22px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = unit.hasActed ? 0.5 : 1;
    ctx.fillText(unit.emoji, cx, cy - 6);
    ctx.globalAlpha = 1;

    // Barre HP
    const barW = CELL_W - 8;
    ctx.fillStyle = '#1a2a1a';
    ctx.fillRect(x + 4, y + CELL_H - 12, barW, 6);
    ctx.fillStyle = unit.hpPercent > 0.5 ? '#3FB950' : unit.hpPercent > 0.25 ? '#E8B84B' : '#F85149';
    ctx.fillRect(x + 4, y + CELL_H - 12, Math.floor(barW * unit.hpPercent), 6);

    // Nom
    ctx.fillStyle = '#E6EDF3';
    ctx.font = '9px JetBrains Mono, monospace';
    ctx.fillText(unit.name, cx, y + CELL_H - 18);
  }

  screenToCell(mouseX, mouseY, canvasW, canvasH) {
    const offsetX = (canvasW  - COMBAT_COLS * CELL_W) / 2;
    const offsetY = (canvasH - COMBAT_ROWS * CELL_H) / 2;
    const col = Math.floor((mouseX - offsetX) / CELL_W);
    const row = Math.floor((mouseY - offsetY) / CELL_H);
    return { col, row };
  }

  serialize() {
    return { battlesWon: this.battlesWon, battlesLost: this.battlesLost };
  }

  restore(data) {
    this.battlesWon  = data.battlesWon || 0;
    this.battlesLost = data.battlesLost || 0;
  }
}
