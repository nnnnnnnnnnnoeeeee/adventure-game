/**
 * CombatSystem — Combat tactique au tour par tour sur grille
 *
 * Architecture :
 *   - Timeline individuelle triée par Initiative (style Dofus/Wakfu)
 *   - Chaque unité joue séparément : regagne PA+PM, agit, passe la main
 *   - PA (apLeft) : dépensés pour lancer des sorts
 *   - PM (mpLeft) : dépensés pour se déplacer (grille Manhattan)
 *   - IA : se déplace vers la cible la plus proche, lance le sort le plus puissant en range
 */
import { SPELLS, spellSystem, ELEMENT_COLORS } from './SpellSystem.js';
import { eventBus } from '../engine/EventBus.js';

const COMBAT_COLS = 8;
const COMBAT_ROWS = 6;
const CELL_W = 80;
const CELL_H = 70;

export class CombatSystem {
  constructor(game) {
    this.game = game;
    this.active       = false;
    this.playerUnits  = [];
    this.enemyUnits   = [];
    this.timeline     = []; // unités triées par initiative décroissante
    this.currentIndex = 0;  // index de l'unité qui joue en ce moment
    this.round        = 1;
    this.selectedSpell = null; // sort sélectionné dans la barre UI
    this.battlesWon   = 0;
    this.battlesLost  = 0;
    this._canvas = null;
    this._ctx    = null;
    // Hover preview AoE
    this._hoverCell  = null; // { col, row }
    // Flash cells après un sort : [{ col, row, color, life }]
    this._flashCells = [];
    // Phase : 'placement' | 'active'
    this.phase = 'active';
    this._unplacedUnits = []; // unités à placer en phase placement
    // Screen shake
    this._shakeX = 0;
    this._shakeY = 0;

    eventBus.on('combat:shake', ({ intensity }) => {
      this._shakeX = (Math.random() - 0.5) * intensity * 2;
      this._shakeY = (Math.random() - 0.5) * intensity * 2;
    });
  }

  // ── Accesseurs ────────────────────────────────────────────
  get activeUnit()    { return this.timeline[this.currentIndex] ?? null; }
  get isPlayerTurn()  { return this.activeUnit?.owner === 'player'; }

  // ── Initialisation ────────────────────────────────────────
  initCanvas(canvas) {
    this._canvas = canvas;
    this._ctx    = canvas.getContext('2d');
  }

  /** Lance une bataille — phase de placement d'abord */
  startBattle(playerArmy, enemyArmy) {
    this.active        = true;
    this.round         = 1;
    this.currentIndex  = 0;
    this.selectedSpell = null;
    this.phase         = 'placement';
    this._flashCells   = [];

    // Positionner les ennemis immédiatement
    this.enemyUnits = enemyArmy.map((u, i) => {
      u.combatCol = COMBAT_COLS - 2; u.combatRow = Math.min(i, COMBAT_ROWS - 1); u.resetTurn(); return u;
    });

    // Stocker les unités joueur à placer
    this._unplacedUnits = [...playerArmy];
    this.playerUnits    = [];

    eventBus.emit('combat:started');
    eventBus.emit('combat:placement', { unplaced: this._unplacedUnits });
    this._updateCombatUI();
  }

  /** Placer une unité sur la grille (phase placement) */
  placeUnit(col, row) {
    if (this.phase !== 'placement') return;
    if (col > 2 || col < 0 || row < 0 || row >= COMBAT_ROWS) return;

    // Vérifier que la case est libre
    const occ = this.playerUnits.find(u => u.combatCol === col && u.combatRow === row);
    if (occ) return;

    const unit = this._unplacedUnits.shift();
    if (!unit) return;

    unit.combatCol = col;
    unit.combatRow = row;
    unit.resetTurn();
    this.playerUnits.push(unit);

    eventBus.emit('combat:placement', { unplaced: this._unplacedUnits });
    this._updateCombatUI();

    // Auto-start si toutes les unités sont placées
    if (this._unplacedUnits.length === 0) {
      this._startBattlePhase();
    }
  }

  /** Démarre la phase active (après placement) */
  _startBattlePhase() {
    this.phase = 'active';
    this._buildTimeline();
    eventBus.emit('combat:placementDone');
    this._startCurrentTurn();
  }

  // ── Timeline ──────────────────────────────────────────────
  _buildTimeline() {
    const all = [...this.playerUnits, ...this.enemyUnits].filter(u => u.isAlive);
    this.timeline = all.sort((a, b) => b.initiative - a.initiative);
  }

  _startCurrentTurn() {
    const unit = this.activeUnit;
    if (!unit) return;

    // Dégâts de poison avant de réinitialiser le tour
    if (unit.hasStatus('poison')) {
      const poisonDmg = Math.max(1, Math.floor(unit.maxHp * 0.08));
      unit.hp = Math.max(0, unit.hp - poisonDmg);
      eventBus.emit('notification', { message: `☠️ ${unit.name} subit ${poisonDmg} dégâts de poison !`, type: 'danger' });
      eventBus.emit('combat:log', { message: `☠️ ${unit.name} subit ${poisonDmg} dégâts de poison.`, type: 'danger' });
      this._checkEndBattle();
      if (!this.active) return;
    }

    // Dégâts de brûlure
    if (unit.hasStatus('burn')) {
      const burnDmg = Math.max(1, Math.floor(unit.maxHp * 0.06));
      unit.hp = Math.max(0, unit.hp - burnDmg);
      eventBus.emit('notification', { message: `🔥 ${unit.name} subit ${burnDmg} dégâts de brûlure !`, type: 'danger' });
      eventBus.emit('combat:log', { message: `🔥 ${unit.name} subit ${burnDmg} dégâts de brûlure.`, type: 'danger' });
      this._checkEndBattle();
      if (!this.active) return;
    }

    eventBus.emit('combat:log', {
      message: `➡️ Tour de : ${unit.name} (${unit.owner === 'player' ? 'Joueur' : 'IA'})`,
      type: 'info'
    });

    unit.resetTurn();
    this.selectedSpell = null;

    // Gel : PM = 0
    if (unit.isFrozen) {
      unit.mpLeft = 0;
      eventBus.emit('notification', { message: `❄️ ${unit.name} est gelé et ne peut pas se déplacer !`, type: '' });
    }

    // Étourdissement : passe automatiquement le tour
    if (unit.isStunned) {
      eventBus.emit('notification', { message: `💫 ${unit.name} est étourdi et passe son tour !`, type: '' });
      eventBus.emit('combat:statusChange', { status: `${unit.name} est étourdi !` });
      this._updateCombatUI();
      setTimeout(() => this._advanceTimeline(), 600);
      return;
    }

    if (unit.owner === 'player') {
      eventBus.emit('combat:statusChange', { status: `Tour de ${unit.name} (PA:${unit.apLeft} PM:${unit.mpLeft})` });
    } else {
      eventBus.emit('combat:statusChange', { status: `${unit.name} réfléchit...` });
      setTimeout(() => this._aiTurnForUnit(unit), 500);
    }
    this._updateCombatUI();
  }

  _advanceTimeline() {
    this._checkEndBattle();
    if (!this.active) return;

    // Avancer en sautant les unités mortes
    do {
      this.currentIndex++;
      if (this.currentIndex >= this.timeline.length) {
        this.round++;
        this.currentIndex = 0;
        this._buildTimeline();
        eventBus.emit('combat:newRound', { round: this.round });
        if (this.timeline.length === 0) return;
      }
    } while (!this.timeline[this.currentIndex]?.isAlive);

    this._startCurrentTurn();
  }

  // ── Actions joueur ────────────────────────────────────────
  selectSpell(spell) {
    // Toggle : re-cliquer sur le sort sélectionné le désélectionne
    this.selectedSpell = this.selectedSpell?.id === spell.id ? null : spell;
    this._hoverCell = null;
    this._updateCombatUI();
  }

  /** Survol d'une cellule — met à jour le preview AoE */
  handleCombatHover(col, row) {
    if (col < 0 || col >= COMBAT_COLS || row < 0 || row >= COMBAT_ROWS) {
      this._hoverCell = null;
    } else {
      this._hoverCell = { col, row };
    }
  }

  /** Fin de tour manuelle du joueur */
  endCurrentUnitTurn() {
    if (!this.isPlayerTurn) return;
    this._advanceTimeline();
  }

  /** Clic sur une case de la grille de combat */
  handleCombatClick(col, row) {
    // Phase de placement
    if (this.phase === 'placement') {
      this.placeUnit(col, row);
      return;
    }

    if (!this.isPlayerTurn) return;
    const unit = this.activeUnit;
    if (!unit) return;

    if (this.selectedSpell) {
      this._tryCastSpell(unit, this.selectedSpell, col, row);
      return;
    }

    // Déplacement vers une case libre
    const occupied = [...this.playerUnits, ...this.enemyUnits].find(
      u => u.combatCol === col && u.combatRow === row && u.isAlive
    );
    if (!occupied && unit.canMoveTo(col, row)) {
      unit.moveTo(col, row);
      eventBus.emit('combat:statusChange', {
        status: `Tour de ${unit.name} (PA:${unit.apLeft} PM:${unit.mpLeft})`,
      });
      this._updateCombatUI();
      return;
    }

    // Indice si on clique un ennemi sans sort sélectionné
    if (this.enemyUnits.find(u => u.combatCol === col && u.combatRow === row && u.isAlive)) {
      eventBus.emit('notification', { message: '💡 Sélectionne un sort pour attaquer !', type: '' });
    }
  }

  // ── Sorts ─────────────────────────────────────────────────
  _tryCastSpell(caster, spell, targetCol, targetRow) {
    if (!caster.canCastSpell(spell)) return;

    const dist = Math.abs(targetCol - caster.combatCol) + Math.abs(targetRow - caster.combatRow);
    if (dist < spell.rangeMin || dist > spell.rangeMax) return;

    // Les sorts 'line' nécessitent un axe cardinal strict
    if (spell.aoe === 'line' &&
        targetCol !== caster.combatCol &&
        targetRow !== caster.combatRow) {
      eventBus.emit('notification', { message: '🚫 Les sorts en ligne nécessitent un axe droit !', type: '' });
      return;
    }

    const targets = spell.targetType === 'ally'
      ? this._getAllyTargets(spell, caster, targetCol, targetRow)
      : this._getEnemyTargets(spell, caster, targetCol, targetRow);
    if (targets.length === 0) {
      eventBus.emit('notification', { message: '🚫 Aucune cible dans la zone !', type: '' });
      return;
    }

    // Flash sur les cellules touchées
    const hitCells = spellSystem.getAoeCells(spell, caster.combatCol, caster.combatRow, targetCol, targetRow);
    const flashColor = ELEMENT_COLORS[spell.element] ?? '#ffffff';
    for (const c of hitCells) {
      this._flashCells.push({ col: c.col, row: c.row, color: flashColor, life: 1.0 });
    }

    spellSystem.applySpell(spell, caster, targets);

    // Émettre des étincelles pour chaque cible touchée
    if (this.game.particles) {
      const flashColor = ELEMENT_COLORS[spell.element] ?? '#ffffff';
      const offsetX = (this._canvas.width  - COMBAT_COLS * CELL_W) / 2;
      const offsetY = (this._canvas.height - COMBAT_ROWS * CELL_H) / 2;

      for (const t of targets) {
        const tx = offsetX + t.combatCol * CELL_W + CELL_W / 2;
        const ty = offsetY + t.combatRow * CELL_H + CELL_H / 2;
        this.game.particles.createSpark(tx, ty, flashColor);
      }
    }

    caster.spendAp(spell.apCost);
    this.selectedSpell = null;
    this._hoverCell = null;

    this._checkEndBattle();
    eventBus.emit('combat:statusChange', {
      status: `Tour de ${caster.name} (PA:${caster.apLeft} PM:${caster.mpLeft})`,
    });
    this._updateCombatUI();
  }

  _getEnemyTargets(spell, caster, targetCol, targetRow) {
    const cells   = spellSystem.getAoeCells(spell, caster.combatCol, caster.combatRow, targetCol, targetRow);
    const enemies = (caster.owner === 'player' ? this.enemyUnits : this.playerUnits)
      .filter(u => u.isAlive);
    return enemies.filter(u => cells.some(c => c.col === u.combatCol && c.row === u.combatRow));
  }

  _getAllyTargets(spell, caster, targetCol, targetRow) {
    const cells  = spellSystem.getAoeCells(spell, caster.combatCol, caster.combatRow, targetCol, targetRow);
    const allies = (caster.owner === 'player' ? this.playerUnits : this.enemyUnits)
      .filter(u => u.isAlive);
    return allies.filter(u => cells.some(c => c.col === u.combatCol && c.row === u.combatRow));
  }

  // ── IA ────────────────────────────────────────────────────
  _aiTurnForUnit(unit) {
    // Retraite si très désavantagée (1 IA vs 3+ joueurs)
    const aiAlive     = this.enemyUnits.filter(u => u.isAlive).length;
    const playerAlive = this.playerUnits.filter(u => u.isAlive).length;
    if (aiAlive === 1 && playerAlive >= 3 && Math.random() < 0.45) {
      this.battlesLost++;
      this.active = false;
      eventBus.emit('combat:retreat');
      eventBus.emit('notification', { message: `🏃 ${unit.name} bat en retraite face à vos forces !`, type: '' });
      return;
    }

    const players = this.playerUnits.filter(u => u.isAlive);
    const target  = players.sort((a, b) => {
      const da = Math.abs(a.combatCol - unit.combatCol) + Math.abs(a.combatRow - unit.combatRow);
      const db = Math.abs(b.combatCol - unit.combatCol) + Math.abs(b.combatRow - unit.combatRow);
      return da - db;
    })[0];

    if (!target) { this._advanceTimeline(); return; }

    // Tente de se rapprocher si hors portée
    const dist = () => Math.abs(target.combatCol - unit.combatCol) + Math.abs(target.combatRow - unit.combatRow);

    if (unit.mpLeft > 0) {
      const dx = Math.sign(target.combatCol - unit.combatCol);
      const dy = Math.sign(target.combatRow - unit.combatRow);
      const tries = dx !== 0 ? [[dx, 0], [0, Math.sign(dy)]] : [[0, dy], [Math.sign(dx), 0]];
      for (const [dc, dr] of tries) {
        const nc = unit.combatCol + dc;
        const nr = unit.combatRow + dr;
        const occ = [...this.playerUnits, ...this.enemyUnits].find(
          u => u.combatCol === nc && u.combatRow === nr && u.isAlive
        );
        if (!occ && nc >= 0 && nc < COMBAT_COLS && nr >= 0 && nr < COMBAT_ROWS) {
          unit.moveTo(nc, nr);
          break;
        }
      }
    }

    // Cherche le meilleur sort en portée
    const d = dist();

    // Sorts de soin : vérifier si des alliés sont blessés
    const healSpell = unit.spells
      .map(id => SPELLS[id])
      .find(s => s && s.targetType === 'ally' && s.healAmount > 0 && unit.apLeft >= s.apCost);
    if (healSpell) {
      const woundedAllies = (unit.owner === 'player' ? this.playerUnits : this.enemyUnits)
        .filter(u => u.isAlive && u.hp < u.maxHp * 0.6);
      if (woundedAllies.length > 0) {
        const healTarget = woundedAllies.sort((a, b) => a.hp - b.hp)[0];
        const distToAlly = Math.abs(healTarget.combatCol - unit.combatCol) + Math.abs(healTarget.combatRow - unit.combatRow);
        if (distToAlly >= healSpell.rangeMin && distToAlly <= healSpell.rangeMax) {
          const targets = this._getAllyTargets(healSpell, unit, healTarget.combatCol, healTarget.combatRow);
          if (targets.length > 0) {
            spellSystem.applySpell(healSpell, unit, targets);
            unit.spendAp(healSpell.apCost);
            this._checkEndBattle();
            if (this.active) setTimeout(() => this._advanceTimeline(), 350);
            return;
          }
        }
      }
    }

    const spell = unit.spells
      .map(id => SPELLS[id])
      .filter(s => {
        if (!s || unit.apLeft < s.apCost) return false;
        if (s.targetType === 'ally') return false; // handled above
        if (d < s.rangeMin || d > s.rangeMax) return false;
        if (s.aoe === 'line' &&
            target.combatCol !== unit.combatCol &&
            target.combatRow !== unit.combatRow) return false;
        return true;
      })
      .sort((a, b) => b.baseDamage - a.baseDamage)[0];

    if (spell) {
      const targets = this._getEnemyTargets(spell, unit, target.combatCol, target.combatRow);
      if (targets.length > 0) {
        // Flash IA
        const hitCells = spellSystem.getAoeCells(spell, unit.combatCol, unit.combatRow, target.combatCol, target.combatRow);
        const flashColor = ELEMENT_COLORS[spell.element] ?? '#ffffff';
        for (const c of hitCells) {
          this._flashCells.push({ col: c.col, row: c.row, color: flashColor, life: 1.0 });
        }
        spellSystem.applySpell(spell, unit, targets);

        // Émettre des étincelles (IA)
        if (this.game.particles) {
          const flashColor = ELEMENT_COLORS[spell.element] ?? '#ffffff';
          const offsetX = (this._canvas.width  - COMBAT_COLS * CELL_W) / 2;
          const offsetY = (this._canvas.height - COMBAT_ROWS * CELL_H) / 2;
          for (const t of targets) {
            const tx = offsetX + t.combatCol * CELL_W + CELL_W / 2;
            const ty = offsetY + t.combatRow * CELL_H + CELL_H / 2;
            this.game.particles.createSpark(tx, ty, flashColor);
          }
        }

        unit.spendAp(spell.apCost);
      }
    }

    this._checkEndBattle();
    if (this.active) {
      setTimeout(() => this._advanceTimeline(), 350);
    }
  }

  // ── Fin de bataille ───────────────────────────────────────
  _checkEndBattle() {
    if (!this.active) return;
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

  // ── Mise à jour UI ────────────────────────────────────────
  _updateCombatUI() {
    eventBus.emit('combat:updated', {
      playerUnits:   this.playerUnits,
      enemyUnits:    this.enemyUnits,
      timeline:      this.timeline,
      currentIndex:  this.currentIndex,
      activeUnit:    this.activeUnit,
      selectedSpell: this.selectedSpell,
    });
  }

  // ── Rendu Canvas ──────────────────────────────────────────
  render() {
    if (!this._ctx || !this.active) return;
    const ctx    = this._ctx;
    const canvas = this._canvas;

    // Screen shake
    const _shaking = this._shakeX !== 0 || this._shakeY !== 0;
    if (_shaking) {
      ctx.save();
      ctx.translate(this._shakeX, this._shakeY);
    }
    this._shakeX *= 0.75;
    this._shakeY *= 0.75;
    if (Math.abs(this._shakeX) < 0.3) this._shakeX = 0;
    if (Math.abs(this._shakeY) < 0.3) this._shakeY = 0;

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

    // Zones de départ (couleur de fond légère)
    ctx.fillStyle = 'rgba(63,185,80,0.05)';
    ctx.fillRect(offsetX, offsetY, CELL_W * 3, CELL_H * COMBAT_ROWS);
    ctx.fillStyle = 'rgba(248,81,73,0.05)';
    ctx.fillRect(offsetX + CELL_W * 5, offsetY, CELL_W * 3, CELL_H * COMBAT_ROWS);

    // Highlights pour l'unité active
    const active = this.activeUnit;
    if (active && active.owner === 'player') {
      if (this.selectedSpell) {
        // Portée du sort sélectionné
        const spell = this.selectedSpell;
        const elemColor = ELEMENT_COLORS[spell.element] ?? '#888';
        for (let c = 0; c < COMBAT_COLS; c++) {
          for (let r = 0; r < COMBAT_ROWS; r++) {
            const dist = Math.abs(c - active.combatCol) + Math.abs(r - active.combatRow);
            if (dist >= spell.rangeMin && dist <= spell.rangeMax) {
              ctx.fillStyle = elemColor + '44';
              ctx.fillRect(offsetX + c * CELL_W, offsetY + r * CELL_H, CELL_W, CELL_H);
              // Ennemis dans la portée : surbrillance rouge
              const enemy = this.enemyUnits.find(u => u.combatCol === c && u.combatRow === r && u.isAlive);
              if (enemy) {
                ctx.fillStyle = 'rgba(248,81,73,0.35)';
                ctx.fillRect(offsetX + c * CELL_W, offsetY + r * CELL_H, CELL_W, CELL_H);
              }
            }
          }
        }

        // Preview AoE au survol
        if (this._hoverCell) {
          const hc = this._hoverCell;
          const dist = Math.abs(hc.col - active.combatCol) + Math.abs(hc.row - active.combatRow);
          if (dist >= spell.rangeMin && dist <= spell.rangeMax) {
            const aoeCells = spellSystem.getAoeCells(spell, active.combatCol, active.combatRow, hc.col, hc.row);
            for (const cell of aoeCells) {
              if (cell.col < 0 || cell.col >= COMBAT_COLS || cell.row < 0 || cell.row >= COMBAT_ROWS) continue;
              ctx.fillStyle = elemColor + 'AA';
              ctx.fillRect(offsetX + cell.col * CELL_W + 2, offsetY + cell.row * CELL_H + 2, CELL_W - 4, CELL_H - 4);
            }
          }
        }
      } else {
        // Cases de déplacement accessibles
        for (let c = 0; c < COMBAT_COLS; c++) {
          for (let r = 0; r < COMBAT_ROWS; r++) {
            const dist = Math.abs(c - active.combatCol) + Math.abs(r - active.combatRow);
            if (dist > 0 && dist <= active.mpLeft) {
              const occ = [...this.playerUnits, ...this.enemyUnits].find(
                u => u.combatCol === c && u.combatRow === r && u.isAlive
              );
              if (!occ) {
                ctx.fillStyle = 'rgba(56,139,253,0.22)';
                ctx.fillRect(offsetX + c * CELL_W, offsetY + r * CELL_H, CELL_W, CELL_H);
              }
            }
          }
        }
      }

      // Contour doré sur l'unité active
      const sx = offsetX + active.combatCol * CELL_W;
      const sy = offsetY + active.combatRow * CELL_H;
      ctx.strokeStyle = '#E8B84B';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(sx + 1, sy + 1, CELL_W - 2, CELL_H - 2);
    }

    // Flash cells (effets de sorts)
    for (const flash of this._flashCells) {
      const alpha = Math.floor(flash.life * 0xCC).toString(16).padStart(2, '0');
      ctx.fillStyle = flash.color + alpha;
      ctx.fillRect(offsetX + flash.col * CELL_W, offsetY + flash.row * CELL_H, CELL_W, CELL_H);
    }
    this._flashCells = this._flashCells
      .map(f => ({ ...f, life: f.life - 0.05 }))
      .filter(f => f.life > 0);

    // Unités joueur
    for (const unit of this.playerUnits.filter(u => u.isAlive)) {
      this._renderUnit(ctx, unit, offsetX, offsetY, '#3FB950');
    }
    // Unités ennemies
    for (const unit of this.enemyUnits.filter(u => u.isAlive)) {
      this._renderUnit(ctx, unit, offsetX, offsetY, '#F85149');
    }

    if (_shaking) {
      ctx.restore();
    }
  }

  _renderUnit(ctx, unit, ox, oy, color) {
    const x  = ox + unit.combatCol * CELL_W;
    const y  = oy + unit.combatRow * CELL_H;
    const cx = x + CELL_W / 2;
    const cy = y + CELL_H / 2;

    const isActive   = this.activeUnit?.id === unit.id;
    const timelineIdx = this.timeline.findIndex(u => u.id === unit.id);
    const hasActed   = timelineIdx !== -1 && timelineIdx < this.currentIndex;

    // Fond circulaire
    ctx.fillStyle = color + '33';
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isActive ? '#E8B84B' : color;
    ctx.lineWidth   = isActive ? 3 : (hasActed ? 1 : 2);
    ctx.stroke();

    // Emoji
    ctx.font         = '22px serif';
    ctx.textAlign    = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha  = hasActed ? 0.40 : 1;
    ctx.fillText(unit.emoji, cx, cy - 6);
    ctx.globalAlpha  = 1;

    // Barre HP
    const barW = CELL_W - 8;
    ctx.fillStyle = '#1a2a1a';
    ctx.fillRect(x + 4, y + CELL_H - 12, barW, 6);
    ctx.fillStyle = unit.hpPercent > 0.5 ? '#3FB950' : unit.hpPercent > 0.25 ? '#E8B84B' : '#F85149';
    ctx.fillRect(x + 4, y + CELL_H - 12, Math.floor(barW * unit.hpPercent), 6);

    // Nom
    ctx.fillStyle = '#E6EDF3';
    ctx.font      = '9px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(unit.name, cx, y + CELL_H - 18);

    // PA/PM mini-label au dessus si c'est l'unité active
    if (isActive && unit.owner === 'player') {
      ctx.fillStyle = '#E8B84B';
      ctx.font      = '8px JetBrains Mono, monospace';
      ctx.fillText(`PA${unit.apLeft} PM${unit.mpLeft}`, cx, y + 5);
    }

    // Icônes effets de statut (en haut à gauche de la cellule)
    if (unit.statusEffects.length > 0) {
      ctx.font         = '11px serif';
      ctx.textAlign    = 'left';
      ctx.textBaseline = 'top';
      ctx.globalAlpha  = 1;
      const STATUS_ICONS = { poison: '☠', def_down: '↓🛡', stun: '💫', freeze: '❄', burn: '🔥' };
      let sx = x + 2;
      for (const eff of unit.statusEffects) {
        ctx.fillText(STATUS_ICONS[eff.type] ?? '?', sx, y + 2);
        sx += 13;
      }
    }

    // Badge niveau (si niveau > 1)
    if ((unit.level ?? 1) > 1) {
      ctx.fillStyle    = '#E8B84B';
      ctx.font         = 'bold 8px JetBrains Mono, monospace';
      ctx.textAlign    = 'right';
      ctx.textBaseline = 'top';
      ctx.globalAlpha  = 1;
      ctx.fillText(`Nv${unit.level}`, x + CELL_W - 2, y + 2);
    }
  }

  // ── Coordonnées ───────────────────────────────────────────
  screenToCell(mouseX, mouseY, canvasW, canvasH) {
    const offsetX = (canvasW  - COMBAT_COLS * CELL_W) / 2;
    const offsetY = (canvasH - COMBAT_ROWS * CELL_H) / 2;
    const col = Math.floor((mouseX - offsetX) / CELL_W);
    const row = Math.floor((mouseY - offsetY) / CELL_H);
    return { col, row };
  }

  // ── Sauvegarde ────────────────────────────────────────────
  serialize() {
    return { battlesWon: this.battlesWon, battlesLost: this.battlesLost };
  }

  restore(data) {
    this.battlesWon  = data.battlesWon  || 0;
    this.battlesLost = data.battlesLost || 0;
  }
}
