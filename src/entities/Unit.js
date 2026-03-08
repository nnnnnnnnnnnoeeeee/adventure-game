/**
 * Unit — Unité militaire (pour le système de combat)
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
    this.atk = type.atk;
    this.def = type.def;
    this.range = type.range;
    this.move = type.move;
    this.movesLeft = type.move;
    this.hasActed = false;

    // Position sur la grille de combat hex (6 colonnes × 8 lignes)
    this.combatCol = 0;
    this.combatRow = 0;
  }

  get def_stat() { return this.def; }
  get type() { return UNIT_TYPES[this.typeId]; }
  get name() { return this.type.name; }
  get emoji() { return this.type.emoji; }
  get color() { return this.type.color; }
  get hpPercent() { return this.hp / this.maxHp; }
  get isAlive() { return this.hp > 0; }

  resetTurn() {
    this.movesLeft = this.move;
    this.hasActed = false;
  }

  /** Calcule les dégâts infligés à une unité cible */
  attackUnit(target) {
    const dmg = Math.max(1, Math.floor(
      (this.atk * (0.85 + Math.random() * 0.3)) - (target.def_stat * 0.5)
    ));
    target.hp = Math.max(0, target.hp - dmg);
    this.hasActed = true;
    return dmg;
  }

  /** Peut-on attaquer la cible depuis cette position ? */
  canAttack(targetCol, targetRow) {
    const dist = Math.abs(targetCol - this.combatCol) + Math.abs(targetRow - this.combatRow);
    return dist <= this.range && !this.hasActed;
  }

  /** Peut-on se déplacer vers cette case ? */
  canMoveTo(col, row) {
    const dist = Math.abs(col - this.combatCol) + Math.abs(row - this.combatRow);
    return dist <= this.movesLeft;
  }

  moveTo(col, row) {
    const dist = Math.abs(col - this.combatCol) + Math.abs(row - this.combatRow);
    this.movesLeft -= dist;
    this.combatCol = col;
    this.combatRow = row;
  }

  serialize() {
    return {
      id: this.id,
      typeId: this.typeId,
      owner: this.owner,
      hp: this.hp,
      maxHp: this.maxHp,
    };
  }

  static deserialize(data) {
    const u = new Unit(data.typeId, data.owner);
    u.id = data.id;
    u.hp = data.hp;
    u.maxHp = data.maxHp;
    return u;
  }
}
