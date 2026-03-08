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
    this.prodMultiplier = difficulty === 'easy' ? 1.0 : difficulty === 'normal' ? 1.2 : 1.5;

    // État interne
    this.resources = { food: 200, wood: 200, stone: 100, iron: 50, gold: 300 };
    this.army = [];
    this.age = 'stone';
    this.population = 30;
    this.aggression = behavior === 'military' ? 0.7 : 0.3;

    this._lastDecision = Date.now();
    this._attitude = 'neutral'; // 'friendly' | 'neutral' | 'hostile'
    this._warCooldown = 0;
  }

  _generateName() {
    const names = ['Empire de Khal', 'Royaume d\'Oris', 'Clan des Aurores', 'Cité de Marath', 'Tribu des Ombres'];
    return names[this.id % names.length];
  }

  /** Appeler à chaque tick pour produire des ressources */
  tickProduction() {
    const m = this.prodMultiplier;
    this.resources.food  = Math.min(999, this.resources.food  + Math.floor(8  * m));
    this.resources.wood  = Math.min(999, this.resources.wood  + Math.floor(6  * m));
    this.resources.stone = Math.min(999, this.resources.stone + Math.floor(4  * m));
    this.resources.iron  = Math.min(999, this.resources.iron  + Math.floor(3  * m));
    this.resources.gold  = Math.min(9999,this.resources.gold  + Math.floor(10 * m));
    this.population = Math.min(200, this.population + 1);
  }

  /** Prise de décision IA */
  makeDecision(playerResources, playerPopulation, diplomacy) {
    const now = Date.now();
    if (now - this._lastDecision < DECISION_INTERVAL) return null;
    this._lastDecision = now;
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
    return { type: 'build', result: 'AI construit un bâtiment.' };
  }

  _decideMilitary(playerRes, playerPop, diplomacy) {
    const rel = diplomacy?.getRelation(this.id);
    const isAtWar = rel?.state === 'war';

    // Entraîner une unité si assez de ressources
    if (this.resources.food >= 30 && this.army.length < 5) {
      const era = this.age;
      const available = Object.values(UNIT_TYPES).filter(u => u.era === era);
      if (available.length > 0) {
        const unitType = available[Math.floor(Math.random() * available.length)];
        this.resources.food -= unitType.cost.food || 0;
        this.resources.iron -= unitType.cost.iron || 0;
        const unit = new Unit(unitType.id, `ai_${this.id}`);
        this.army.push(unit);
        return { type: 'recruit', unitType: unitType.id };
      }
    }

    // Décider d'attaquer si agressif et assez fort
    if (this.army.length >= 3 && this._warCooldown === 0) {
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
    const want  = {};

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
      if (this.difficulty === 'hard') {
        unit.hp = Math.floor(unit.hp * 1.3);
        unit.maxHp = unit.hp;
      }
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
