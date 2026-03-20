/**
 * PopulationSystem — Croissance, bonheur, capacité
 */
import { BUILDINGS } from '../data/buildings.js';
import { eventBus } from '../engine/EventBus.js';

export class PopulationSystem {
  constructor() {
    this.population = 5;
    this.maxPopulation = 0;
    this.popGrowthBonus = 1; // multiplicateur techn
  }

  /** Recalcule la capacité max selon les bâtiments résidentiels */
  recalculateMax(buildings) {
    let max = 0;
    for (const building of buildings) {
      if (building.owner !== 'player') continue;
      const def = BUILDINGS[building.typeId];
      if (!def) continue;
      const lvl = building.level;
      const mult = 1 + (lvl - 1) * 0.5;
      if (def.production.population) {
        max += Math.floor(def.production.population * mult);
      }
    }
    this.maxPopulation = max;
  }

  /** Tick : croissance de la population */
  tick(resources) {
    const food = resources.food.amount;
    const happiness = resources.happiness.amount;

    const foodOk = food > resources.food.consumption * 2;
    const happyOk = happiness >= 50;

    if (foodOk && happyOk && this.population < this.maxPopulation) {
      const growthRate = happiness > 80
        ? 2 * this.popGrowthBonus
        : 1 * this.popGrowthBonus;
      this.population = Math.min(this.maxPopulation, this.population + growthRate);
    } else if (!foodOk && this.population > 1) {
      // Famine : perte de population
      this.population = Math.max(1, this.population - 1);
      eventBus.emit('notification', { message: '💀 La famine décime votre peuple !', type: 'danger' });
    }

    this.population = Math.max(0, Math.floor(this.population));
    eventBus.emit('population:updated', { population: this.population, max: this.maxPopulation });
    return this.population;
  }

  setGrowthBonus(mult) {
    this.popGrowthBonus = mult;
  }

  /** Production bonus des habitants */
  getProductionBonus() {
    return this.population * 0.5;
  }

  serialize() {
    return { population: this.population, maxPopulation: this.maxPopulation };
  }

  restore(data) {
    this.population = data.population || 5;
    this.maxPopulation = data.maxPopulation || 0;
  }
}
