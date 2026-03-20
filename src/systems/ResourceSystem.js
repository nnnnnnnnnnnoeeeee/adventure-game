/**
 * ResourceSystem — Gestion ressources & production
 */
import { BUILDINGS } from '../data/buildings.js';
import { eventBus } from '../engine/EventBus.js';

export const INITIAL_RESOURCES = {
  food: { amount: 100, max: 500, production: 0, consumption: 0 },
  wood: { amount: 80, max: 999, production: 0, consumption: 0 },
  stone: { amount: 50, max: 999, production: 0, consumption: 0 },
  iron: { amount: 0, max: 999, production: 0, consumption: 0 },
  gold: { amount: 200, max: 9999, production: 5, consumption: 0 },
  happiness: { amount: 60, max: 100, production: 0, consumption: 0 },
};

export class ResourceSystem {
  constructor() {
    this.resources = JSON.parse(JSON.stringify(INITIAL_RESOURCES));
    this.techEffects = {}; // effets des technologies actives
    this.defenseRating = 0;

    this._eventMods = { prodMult: 1, goldMult: 1, foodProdMult: 1, happinessBonus: 0 };
    // Listen for villager harvests
    eventBus.on('v-harvest', ({ type, amount }) => {
      if (this.resources[type]) {
        this.add({ [type]: amount });
      }
    });
  }

  setEventModifiers(mods) {
    this._eventMods = mods || { prodMult: 1, goldMult: 1, foodProdMult: 1, happinessBonus: 0 };
  }

  /** Recalcule la production à partir des bâtiments */
  recalculate(buildings, population) {
    const r = this.resources;

    // Reset production (garder l'or de base)
    r.food.production = 0;
    r.wood.production = 0;
    r.stone.production = 0;
    r.iron.production = 0;
    r.gold.production = 5; // base
    r.happiness.production = 0;
    this.defenseRating = 0;

    let foodBonusMultiplier = 1;
    let ironBonusMultiplier = 1;
    let hasGranary = false;
    let hasBlacksmith = false;

    for (const building of buildings) {
      if (building.owner !== 'player') continue;
      const def = BUILDINGS[building.typeId];
      if (!def) continue;
      const lvl = building.level;
      const mult = 1 + (lvl - 1) * 0.5;

      const prod = def.production;
      if (prod.food) r.food.production += Math.floor(prod.food * mult);
      if (prod.wood) r.wood.production += Math.floor(prod.wood * mult);
      if (prod.stone) r.stone.production += Math.floor(prod.stone * mult);
      if (prod.iron) r.iron.production += Math.floor(prod.iron * mult);
      if (prod.gold) r.gold.production += Math.floor(prod.gold * mult);
      if (prod.happiness) r.happiness.production += Math.floor(prod.happiness * mult);
      if (prod.defense) this.defenseRating += Math.floor(prod.defense * mult);
      if (prod.research) { } // géré par ResearchSystem
      if (prod.foodBonus) hasGranary = true;
      if (prod.ironBonus) hasBlacksmith = true;
    }

    // Multiplicateurs bâtiments spéciaux
    if (hasGranary) r.food.production = Math.floor(r.food.production * 1.5);
    if (hasBlacksmith) r.iron.production = Math.floor(r.iron.production * 1.5);

    // Consommation nourriture par pop
    r.food.consumption = Math.max(0, Math.floor(population * 0.5));

    // Effets technologiques
    this._applyTechEffects();

    // Modificateurs bonheur
    const happinessMod = this._getHappinessMod();
    if (happinessMod !== 1) {
      r.food.production = Math.floor(r.food.production * happinessMod);
      r.wood.production = Math.floor(r.wood.production * happinessMod);
      r.stone.production = Math.floor(r.stone.production * happinessMod);
      r.iron.production = Math.floor(r.iron.production * happinessMod);
    }

    // Capacité max via technologie poterie
    if (this.techEffects.storageBonus) {
      r.food.max = 800;
      r.wood.max = 1500;
      r.stone.max = 1500;
      r.iron.max = 1500;
    }

    // Modificateurs de civilisation
    if (this._civEffects) {
      if (this._civEffects.goldProdMult) r.gold.production = Math.floor(r.gold.production * this._civEffects.goldProdMult);
      if (this._civEffects.woodProdMult) r.wood.production = Math.floor(r.wood.production * this._civEffects.woodProdMult);
      if (this._civEffects.stoneProdMult) r.stone.production = Math.floor(r.stone.production * this._civEffects.stoneProdMult);
    }

    // Modificateurs d'événements
    if (this._eventMods) {
      r.food.production = Math.floor(r.food.production * this._eventMods.foodProdMult);
      r.gold.production = Math.floor(r.gold.production * this._eventMods.goldMult);
      
      const m = this._eventMods.prodMult;
      r.food.production = Math.floor(r.food.production * m);
      r.wood.production = Math.floor(r.wood.production * m);
      r.stone.production = Math.floor(r.stone.production * m);
      r.iron.production = Math.floor(r.iron.production * m);
    }
  }

  _getHappinessMod() {
    const h = this.resources.happiness.amount;
    if (h < 50) return 0.7;
    if (h > 80) return 1.2;
    return 1;
  }

  _applyTechEffects() {
    const t = this.techEffects;
    const r = this.resources;
    if (t.foodBonus) r.food.production = Math.floor(r.food.production * 1.5);
    if (t.foodBonus2) r.food.production = Math.floor(r.food.production * 1.25);
    if (t.ironBonus) r.iron.production = Math.floor(r.iron.production * 1.25);
    if (t.goldProd) r.gold.production += 10;
    if (t.goldBonus) r.gold.production = Math.floor(r.gold.production * 1.3);
    if (t.tradeBonus) r.gold.production = Math.floor(r.gold.production * 2.0);
    if (t.navBonus) r.gold.production = Math.floor(r.gold.production * 1.5);
    if (t.happinessBonus) r.happiness.amount = Math.min(100, r.happiness.amount + 15);
  }

  /** Applique un tick de production */
  tick() {
    const r = this.resources;

    r.food.amount = Math.max(0, Math.min(r.food.max, r.food.amount + r.food.production - r.food.consumption));
    r.wood.amount = Math.min(r.wood.max, r.wood.amount + r.wood.production);
    r.stone.amount = Math.min(r.stone.max, r.stone.amount + r.stone.production);
    r.iron.amount = Math.min(r.iron.max, r.iron.amount + r.iron.production);
    r.gold.amount = Math.min(r.gold.max, r.gold.amount + r.gold.production);

    // Alchimie : convertit ressources en or
    if (this.techEffects.alchemyGold) {
      r.gold.amount = Math.min(r.gold.max, r.gold.amount + 5);
    }

    // Bonheur : décroît lentement si pas de sources, remonte si sources actives
    const bonus = this._eventMods?.happinessBonus || 0;
    const targetHappiness = Math.min(100, r.happiness.production * 2 + 20 + bonus);
    if (r.happiness.amount < targetHappiness) {
      r.happiness.amount = Math.min(100, r.happiness.amount + 2);
    } else if (r.happiness.amount > targetHappiness) {
      r.happiness.amount = Math.max(0, r.happiness.amount - 1);
    }
    r.happiness.amount = Math.max(0, Math.min(100, r.happiness.amount));

    // Alertes
    if (r.food.amount === 0) {
      eventBus.emit('notification', { message: '⚠️ Famine ! Votre peuple manque de nourriture.', type: 'danger' });
    }

    eventBus.emit('resources:updated', this.getSnapshot());
  }

  /** Vérifie si le joueur peut payer un coût */
  canAfford(cost) {
    for (const [key, amount] of Object.entries(cost)) {
      if ((this.resources[key]?.amount || 0) < amount) return false;
    }
    return true;
  }

  /** Débite les ressources */
  spend(cost) {
    if (!this.canAfford(cost)) return false;
    for (const [key, amount] of Object.entries(cost)) {
      this.resources[key].amount -= amount;
    }
    eventBus.emit('resources:updated', this.getSnapshot());
    return true;
  }

  /** Ajoute des ressources (récompense) */
  add(rewards) {
    for (const [key, amount] of Object.entries(rewards)) {
      if (this.resources[key]) {
        this.resources[key].amount = Math.min(
          this.resources[key].max,
          this.resources[key].amount + amount
        );
      }
    }
    eventBus.emit('resources:updated', this.getSnapshot());
  }

  getSnapshot() {
    const snap = {};
    for (const [key, val] of Object.entries(this.resources)) {
      snap[key] = { ...val };
    }
    return snap;
  }

  applyTechEffect(effectId) {
    this.techEffects[effectId] = true;
  }

  setCivEffects(effects) {
    this._civEffects = effects || {};
  }

  serialize() {
    return { resources: this.getSnapshot(), techEffects: { ...this.techEffects } };
  }

  restore(data) {
    if (data.resources) {
      for (const [key, val] of Object.entries(data.resources)) {
        if (this.resources[key]) this.resources[key] = { ...val };
      }
    }
    if (data.techEffects) this.techEffects = { ...data.techEffects };
  }
}
