/**
 * AIPlayer — Intelligence artificielle adversaire
 */
import { Unit } from '../entities/Unit.js';
import { UNIT_TYPES } from '../data/units.js';
import { eventBus } from '../engine/EventBus.js';

const DECISION_INTERVAL = 45000; // 45 secondes

export class AIPlayer {
  constructor(id, behavior = 'balanced', difficulty = 'normal') {
    this.id = id;
    this.behavior = behavior; // 'builder' | 'military' | 'commercial' | 'balanced'
    this.difficulty = difficulty;
    this.name = this._generateName();

    // Modificateurs selon difficulté
    const DIFF = {
      easy: { prod: 0.7, aggression: 0.05, hpBonus: 1.0, startUnits: 0, decisionInterval: 6 },
      normal: { prod: 1.2, aggression: 0.30, hpBonus: 1.0, startUnits: 1, decisionInterval: 4 },
      hard: { prod: 1.6, aggression: 0.65, hpBonus: 1.3, startUnits: 2, decisionInterval: 3 },
      very_hard: { prod: 2.2, aggression: 0.90, hpBonus: 1.6, startUnits: 3, decisionInterval: 2 },
    };
    const cfg = DIFF[difficulty] || DIFF.normal;
    this.prodMultiplier = cfg.prod;
    this.aggression = cfg.aggression;
    this._hpBonus = cfg.hpBonus;
    this._startUnits = cfg.startUnits;
    this._decisionInterval = cfg.decisionInterval;

    if (behavior === 'military') this.aggression = Math.min(1, this.aggression + 0.2);

    // État interne
    this.resources = { food: 200, wood: 200, stone: 100, iron: 50, gold: 300 };
    this.army = [];
    this.age = 'stone';
    this.population = 30;

    this._lastDecision = Date.now();
    this._attitude = 'neutral'; // 'friendly' | 'neutral' | 'hostile'
    this._warCooldown = 0;

    // Propriétés visuelles
    this.civ = null; // Assigné dans main.js
    this.color = behavior === 'builder' ? '#4499FF' : behavior === 'military' ? '#FF4444' : '#FFD040';
    this.territory = null; // assigné depuis main.js : { col, row, size }
    this._decisionTurn = 0;
  }

  _generateName() {
    const names = ['Empire de Khal', 'Royaume d\'Oris', 'Clan des Aurores', 'Cité de Marath', 'Tribu des Ombres'];
    return names[this.id % names.length];
  }

  /** Appeler à chaque tick pour produire des ressources */
  tickProduction() {
    const m = this.prodMultiplier;
    this.resources.food += Math.floor(10 * m);
    this.resources.wood += Math.floor(8 * m);
    this.resources.stone += Math.floor(6 * m);
    this.resources.iron += Math.floor(4 * m);
    this.resources.gold += Math.floor(15 * m);
    this.population += Math.floor(2 * m);

    // Évolution de l'ère AI selon le tour (plus simple que conditions pop/tech)
    const turn = this._decisionTurn;
    if (turn > 200) this.age = 'industrial';
    else if (turn > 120) this.age = 'medieval';
    else if (turn > 60) this.age = 'iron';
    else if (turn > 20) this.age = 'bronze';

    // Caps de ressources AI (plus généreux en hard)
    const cap = this.difficulty === 'hard' ? 2000 : 1000;
    if (this.resources.food > cap) this.resources.food = cap;
    if (this.resources.wood > cap) this.resources.wood = cap;
    if (this.resources.stone > cap) this.resources.stone = cap;
    if (this.resources.iron > cap) this.resources.iron = cap;
  }

  /** Prise de décision IA */
  makeDecision(playerResources, playerPopulation, diplomacy, turn) {
    if (turn !== undefined) {
      if (turn - this._decisionTurn < this._decisionInterval) return null;
      this._decisionTurn = turn;
    } else {
      const now = Date.now();
      if (now - this._lastDecision < DECISION_INTERVAL) return null;
      this._lastDecision = now;
    }
    if (this._warCooldown > 0) this._warCooldown--;

    const actions = [];

    // Décision selon comportement
    switch (this.behavior) {
      case 'builder':
        actions.push(this._decideBuilding());
        if (Math.random() < 0.1) actions.push(this._decideTradeOffer(playerResources));
        break;
      case 'military':
        actions.push(this._decideMilitary(playerResources, playerPopulation, diplomacy));
        break;
      case 'commercial':
        actions.push(this._decideTradeOffer(playerResources));
        break;
      default: // balanced
        if (Math.random() < 0.4) actions.push(this._decideMilitary(playerResources, playerPopulation, diplomacy));
        else if (Math.random() < 0.3) actions.push(this._decideTradeOffer(playerResources));
        else actions.push(this._decideBuilding());
    }

    return actions.filter(Boolean);
  }

  _decideBuilding() {
    this.population = Math.min(200, this.population + 5);
    return null; // Building is handled by buildOnTurn()
  }

  _decideMilitary(playerRes, playerPop, diplomacy) {
    const rel = diplomacy?.getRelation(this.id);
    const isAtWar = rel?.state === 'war';

    // Entraîner une unité si assez de ressources
    const maxArmy = isAtWar ? (this.difficulty === 'hard' ? 8 : 6) : 4;
    if (this.resources.food >= 40 && this.army.length < maxArmy) {
      const era = this.age;
      let available = Object.values(UNIT_TYPES).filter(u => u.era === era || u.era === 'stone');
      
      // Ajouter l'unité unique si débloquée (Ère Fer+)
      if (this.civ?.uniqueUnit && ['iron', 'medieval', 'industrial'].includes(era)) {
        available.push(UNIT_TYPES[this.civ.uniqueUnit]);
      }

      if (available.length > 0) {
        const unitType = available[Math.floor(Math.random() * available.length)];
        if (this.resources.food >= (unitType.cost.food || 0)) {
          this.resources.food -= unitType.cost.food || 0;
          this.resources.iron -= unitType.cost.iron || 0;
          this.resources.gold -= unitType.cost.gold || 0;
          const unit = new Unit(unitType.id, `ai_${this.id}`);
          this.army.push(unit);
          return { type: 'recruit', unitType: unitType.id, aiId: this.id };
        }
      }
    }

    // Décider d'attaquer si agressif et assez fort
    const minArmy = this.difficulty === 'very_hard' ? 1 : 2;
    if (this.army.length >= minArmy && this._warCooldown === 0) {
      if (Math.random() < this.aggression && !isAtWar) {
        this._warCooldown = 3;
        return { type: 'attack', aiId: this.id };
      }
    }

    return null;
  }

  _decideTradeOffer(playerResources) {
    if (this.resources.gold < 100) return null;

    // Proposer ce que l'IA a en excès
    const offer = {};
    const want = {};

    if (this.resources.wood > 400) {
      offer.wood = 50;
      want.gold = 30;
    } else if (this.resources.stone > 300) {
      offer.stone = 40;
      want.gold = 25;
    } else {
      offer.gold = 50;
      want.food = 60;
    }

    return { type: 'trade_offer', aiId: this.id, offer, want };
  }

  /** Ajoute un bâtiment tous les 8 tours dans le territoire */
  buildOnTurn(turn, world, BuildingClass, buildingsData) {
    if (!this.territory || !world || !BuildingClass || !buildingsData) return;
    const interval = this.difficulty === 'hard' ? 6 : 8;
    if (turn % interval !== 0) return;

    // Priorisation intelligente
    let typeId = 'house';
    if (this.resources.food < 100) typeId = 'farm_basic';
    else if (this.army.length < 2) typeId = 'barracks_1';
    else if (this.resources.stone < 50) typeId = 'quarry';
    else if (this.resources.iron < 30) typeId = 'forge';
    else {
      const choices = ['house', 'market', 'tower', 'sawmill'];
      typeId = choices[Math.floor(Math.random() * choices.length)];
    }

    const t = this.territory;
    const col = t.col + 1 + Math.floor(Math.random() * (t.size - 2));
    const row = t.row + 1 + Math.floor(Math.random() * (t.size - 2));

    const def = buildingsData[typeId];
    if (def && world.canPlaceBuilding(col, row, def)) {
      world.placeBuilding(col, row, def, BuildingClass, `ai_${this.id}`);
    }
  }

  /** Génère une armée pour un combat */
  generateBattleArmy() {
    const era = this.age;
    const available = Object.values(UNIT_TYPES).filter(u => u.era === era || u.era === 'stone');
    const count = 3 + Math.floor(Math.random() * 3);
    const army = [];
    for (let i = 0; i < count; i++) {
      const type = available[Math.floor(Math.random() * available.length)];
      const unit = new Unit(type.id, `ai_${this.id}`);
      // Bonus difficulté
      unit.hp = Math.floor(unit.hp * this._hpBonus);
      unit.maxHp = unit.hp;
      unit.combatRow = i;
      army.push(unit);
    }
    return army;
  }

  serialize() {
    return {
      id: this.id,
      behavior: this.behavior,
      difficulty: this.difficulty,
      resources: this.resources,
      population: this.population,
      age: this.age,
      army: this.army.map(u => u.serialize()),
    };
  }

  static restore(data) {
    const ai = new AIPlayer(data.id, data.behavior, data.difficulty);
    ai.resources = data.resources || ai.resources;
    ai.population = data.population || ai.population;
    ai.age = data.age || 'stone';
    return ai;
  }
}
