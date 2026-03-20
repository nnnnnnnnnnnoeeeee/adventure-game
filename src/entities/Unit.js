/**
 * Unit — Unité militaire avec stats RPG tactiques
 *
 * PA (apLeft / maxAp)  : Points d'Action, dépensés pour lancer des sorts
 * PM (mpLeft / maxMp)  : Points de Mouvement, dépensés pour se déplacer
 * initiative           : Détermine l'ordre de la Timeline de combat
 * element              : Affinité élémentaire ('force' | 'agilite' | 'chance' | 'intel')
 * spells               : Tableau d'IDs de sorts équipés
 */
import { UNIT_TYPES } from '../data/units.js';

let _unitIdCounter = 0;

export class Unit {
  constructor(typeId, owner = 'player') {
    this.id = ++_unitIdCounter;
    this.typeId = typeId;
    this.owner = owner; // 'player' | 'ai'

    const type = UNIT_TYPES[typeId];
    this.hp = type.maxHp;
    this.maxHp = type.maxHp;
    this.def = type.def;

    // PA / PM
    this.maxAp = type.ap;
    this.apLeft = type.ap;
    this.maxMp = type.mp;
    this.mpLeft = type.mp;

    // RPG
    this.initiative = type.initiative;
    this.element = type.element;
    this.spells = [...type.spells]; // IDs des sorts

    // Effets de statut actifs : [{ type, duration }]
    this.statusEffects = [];

    // Position sur la grille de combat (Legacy or CombatSystem specific)
    this.combatCol = 0;
    this.combatRow = 0;

    // Position Physique sur le monde
    this.col = 0;
    this.row = 0;
    this.worldX = undefined;
    this.worldY = undefined;
    this.state = 'IDLE';
    this.path = [];
    this.speed = 0.08; // pixels par ms

    // Progression
    this.xp = 0;
    this.level = 1;
    this.xpToNext = 100;
  }

  // ── Accesseurs ────────────────────────────────────────────
  get type() { return UNIT_TYPES[this.typeId]; }
  get name() { return this.type.name; }
  get emoji() { return this.type.emoji; }
  get color() { return this.type.color; }
  get hpPercent() { return this.hp / this.maxHp; }
  get isAlive() { return this.hp > 0; }

  /** L'unité peut encore agir (PA ou PM restants) */
  get canAct() { return this.apLeft > 0 || this.mpLeft > 0; }

  // ── Tour ──────────────────────────────────────────────────
  /** Appelé au début du tour de cette unité */
  resetTurn() {
    this.apLeft = this.maxAp;
    this.mpLeft = this.maxMp;
    this._tickStatusEffects();
  }

  // ── Sorts ─────────────────────────────────────────────────
  canCastSpell(spell) {
    return this.apLeft >= spell.apCost;
  }

  spendAp(amount) {
    this.apLeft = Math.max(0, this.apLeft - amount);
  }

  // ── Déplacement ───────────────────────────────────────────
  canMoveTo(col, row) {
    const dist = Math.abs(col - this.combatCol) + Math.abs(row - this.combatRow);
    return dist > 0 && dist <= this.mpLeft;
  }

  moveTo(col, row) {
    const dist = Math.abs(col - this.combatCol) + Math.abs(row - this.combatRow);
    this.mpLeft = Math.max(0, this.mpLeft - dist);
    this.combatCol = col;
    this.combatRow = row;
  }

  // ── Effets de statut ──────────────────────────────────────
  addStatusEffect(type, duration) {
    const existing = this.statusEffects.find(e => e.type === type);
    if (existing) {
      existing.duration = Math.max(existing.duration, duration);
    } else {
      this.statusEffects.push({ type, duration });
    }
  }

  hasStatus(type) {
    return this.statusEffects.some(e => e.type === type);
  }

  _tickStatusEffects() {
    this.statusEffects = this.statusEffects
      .map(e => ({ ...e, duration: e.duration - 1 }))
      .filter(e => e.duration > 0);
  }

  /** Retourne true si l'unité est étourdie (doit passer son tour) */
  get isStunned() { return this.statusEffects.some(e => e.type === 'stun'); }
  /** Retourne true si l'unité est gelée (PM = 0) */
  get isFrozen() { return this.statusEffects.some(e => e.type === 'freeze'); }
  /** Retourne true si l'unité est en feu (burn = poison feu) */
  get isBurning() { return this.statusEffects.some(e => e.type === 'burn'); }

  // ── WORLD MOVEMENT & REAL-TIME ─────────────────────────────
  setGridPosition(col, row, grid) {
    this.col = col;
    this.row = row;
    const pos = grid.tileToScreen(col, row);
    this.worldX = pos.x;
    this.worldY = pos.y;
    this.path = [];
    this.state = 'IDLE';
  }

  setPath(path) {
    if (!path || path.length === 0) return;
    this.path = path;
    // Si la première étape est la case actuelle, on l'ignore
    if (this.path[0].col === this.col && this.path[0].row === this.row) {
      this.path.shift();
    }
    if (this.path.length > 0) {
      this.state = 'MOVING';
    }
  }

  update(dt, grid) {
    if (this.state === 'MOVING' && this.path.length > 0) {
      const targetNode = this.path[0];
      const targetPos = grid.tileToScreen(targetNode.col, targetNode.row);

      const dx = targetPos.x - this.worldX;
      const dy = targetPos.y - this.worldY;
      const dist = Math.hypot(dx, dy);

      const moveDist = this.speed * dt;

      if (dist <= moveDist) {
        // Atteint le prochain nœud
        this.worldX = targetPos.x;
        this.worldY = targetPos.y;
        this.col = targetNode.col;
        this.row = targetNode.row;
        this.path.shift();

        if (this.path.length === 0) {
          this.state = 'IDLE';
        }
      } else {
        this.worldX += (dx / dist) * moveDist;
        this.worldY += (dy / dist) * moveDist;
      }
    }
  }

  render(ctx, grid, isSelected, time) {
    if (this.worldX === undefined || this.worldY === undefined) return;

    // Ombre
    ctx.beginPath();
    ctx.ellipse(this.worldX, this.worldY + 12, 12, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fill();

    // Effet de rebond pdt mouvement
    let bounce = 0;
    if (this.state === 'MOVING') {
      bounce = Math.abs(Math.sin(time / 80)) * 6;
    }

    ctx.font = '24px Arial'; // ou serif selon emoji
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(this.emoji, this.worldX, this.worldY + 10 - bounce);

    // Halo de sélection
    if (isSelected) {
      ctx.beginPath();
      ctx.ellipse(this.worldX, this.worldY + 12, 16, 8, 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(63,185,80,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // ── Progression ───────────────────────────────────────────
  /**
   * Gagne de l'XP. Retourne true si l'unité passe au niveau suivant.
   */
  gainXp(amount) {
    this.xp += amount;
    if (this.xp >= this.xpToNext) {
      this.level++;
      this.xp -= this.xpToNext;
      this.xpToNext = Math.floor(this.xpToNext * 1.5);
      // Bonus niveau : +10% HP max, +1 PA (max 10)
      this.maxHp = Math.floor(this.maxHp * 1.10);
      this.hp = Math.min(this.hp + 15, this.maxHp);
      this.maxAp = Math.min(this.maxAp + 1, 10);
      return true;
    }
    return false;
  }

  // ── Sérialisation ─────────────────────────────────────────
  serialize() {
    return {
      id: this.id,
      typeId: this.typeId,
      owner: this.owner,
      hp: this.hp,
      maxHp: this.maxHp,
      def: this.def,
      apLeft: this.apLeft,
      maxAp: this.maxAp,
      mpLeft: this.mpLeft,
      maxMp: this.maxMp,
      initiative: this.initiative,
      element: this.element,
      spells: [...this.spells],
      statusEffects: [...this.statusEffects],
      combatCol: this.combatCol,
      combatRow: this.combatRow,
      col: this.col,
      row: this.row,
      state: this.state,
      worldX: this.worldX,
      worldY: this.worldY,
      path: this.path,
      xp: this.xp,
      level: this.level,
      xpToNext: this.xpToNext,
    };
  }

  static deserialize(data) {
    const u = new Unit(data.typeId, data.owner);
    u.id = data.id;
    u.hp = data.hp;
    u.maxHp = data.maxHp;
    u.def = data.def ?? u.def;
    u.apLeft = data.apLeft ?? u.maxAp;
    u.maxAp = data.maxAp ?? u.maxAp;
    u.mpLeft = data.mpLeft ?? u.maxMp;
    u.maxMp = data.maxMp ?? u.maxMp;
    u.initiative = data.initiative ?? u.initiative;
    u.element = data.element ?? u.element;
    u.spells = data.spells ? [...data.spells] : u.spells;
    u.statusEffects = data.statusEffects ? [...data.statusEffects] : [];
    u.combatCol = data.combatCol ?? 0;
    u.combatRow = data.combatRow ?? 0;
    u.col = data.col ?? 0;
    u.row = data.row ?? 0;
    u.worldX = data.worldX;
    u.worldY = data.worldY;
    u.state = data.state ?? 'IDLE';
    u.path = data.path ?? [];
    u.xp = data.xp ?? 0;
    u.level = data.level ?? 1;
    u.xpToNext = data.xpToNext ?? 100;
    return u;
  }
}
