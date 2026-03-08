/**
 * QuestSystem — Quêtes et objectifs progressifs
 */
import { QUESTS } from '../data/quests.js';
import { eventBus } from '../engine/EventBus.js';

export class QuestSystem {
  constructor(resourceSystem, populationSystem, researchSystem, combatSystem) {
    this.resources = resourceSystem;
    this.population = populationSystem;
    this.research = researchSystem;
    this.combat = combatSystem;
    this.completed = new Set();
    this.active = new Map(); // questId → progress
    this._buildingCounts = {};
    this._totalBuildings = 0;
    this._armySize = 0;

    // Init toutes les quêtes comme actives
    for (const q of QUESTS) {
      this.active.set(q.id, 0);
    }
  }

  updateBuildingInfo(buildings) {
    this._totalBuildings = buildings.length;
    this._buildingCounts = {};
    for (const b of buildings) {
      this._buildingCounts[b.typeId] = (this._buildingCounts[b.typeId] || 0) + 1;
    }
  }

  updateArmySize(size) {
    this._armySize = size;
  }

  /** Vérifie toutes les quêtes actives */
  checkAll(currentAge) {
    const state = {
      resources: this.resources.resources,
      population: this.population.population,
      techCount: this.research.acquired.size,
      battlesWon: this.combat.battlesWon,
      buildingCounts: this._buildingCounts,
      totalBuildings: this._totalBuildings,
      armySize: this._armySize,
      currentAge,
    };

    for (const quest of QUESTS) {
      if (this.completed.has(quest.id)) continue;

      const prog = quest.progress(state);
      this.active.set(quest.id, prog);

      if (quest.condition(state)) {
        this._complete(quest, state);
      }
    }
  }

  _complete(quest, state) {
    if (this.completed.has(quest.id)) return;
    this.completed.add(quest.id);
    this.active.delete(quest.id);

    // Donner récompenses
    this.resources.add(quest.reward);

    const rewardStr = Object.entries(quest.reward)
      .map(([k, v]) => `+${v} ${k}`)
      .join(', ');

    eventBus.emit('notification', {
      message: `📜 Quête accomplie : "${quest.title}" — ${rewardStr}`,
      type: 'gold',
    });

    eventBus.emit('quest:completed', { quest });

    // Victoire ?
    if (quest.id === 'victory') {
      eventBus.emit('game:victory');
    }
  }

  getQuestList() {
    return QUESTS.map(q => ({
      ...q,
      completed: this.completed.has(q.id),
      progress: this.active.get(q.id) || { current: 0, max: 1 },
    }));
  }

  serialize() {
    return { completed: Array.from(this.completed) };
  }

  restore(data) {
    this.completed = new Set(data.completed || []);
  }
}
