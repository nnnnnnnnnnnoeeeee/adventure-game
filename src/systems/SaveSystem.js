/**
 * SaveSystem — Sauvegarde dans localStorage
 */
import { eventBus } from '../engine/EventBus.js';

const SAVE_KEY = 'aether-empire-save';
const SAVE_VERSION = '1.0';
const AUTO_SAVE_INTERVAL = 120000; // 2 minutes

export class SaveSystem {
  constructor(game) {
    this.game = game;
    this._lastAutoSave = Date.now();
  }

  save() {
    try {
      const state = {
        version: SAVE_VERSION,
        timestamp: Date.now(),
        turn: this.game.loop.turn,
        currentAge: this.game.currentAge,
        resources: this.game.resources.serialize(),
        population: this.game.population.serialize(),
        research: this.game.research.serialize(),
        combat: this.game.combat.serialize(),
        diplomacy: this.game.diplomacy.serialize(),
        quests: this.game.quests.serialize(),
        world: this.game.world.serialize(),
        army: this.game.army.map(u => u.serialize()),
        unlockedUnits: Array.from(this.game.unlockedUnits),
        builtWonders:  Array.from(this.game._builtWonders),
        events:        this.game.events.serialize(),
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
      eventBus.emit('notification', { message: '💾 Partie sauvegardée.', type: 'success' });
      return true;
    } catch (e) {
      eventBus.emit('notification', { message: '❌ Erreur de sauvegarde.', type: 'danger' });
      return false;
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  hasSave() {
    return !!localStorage.getItem(SAVE_KEY);
  }

  deleteSave() {
    localStorage.removeItem(SAVE_KEY);
  }

  getSaveInfo() {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    try {
      const data = JSON.parse(raw);
      return {
        timestamp: data.timestamp,
        turn: data.turn,
        age: data.currentAge,
        date: new Date(data.timestamp).toLocaleString('fr-FR'),
      };
    } catch {
      return null;
    }
  }

  /** Appelé à chaque frame — auto-save toutes les 2 min */
  tick() {
    if (Date.now() - this._lastAutoSave >= AUTO_SAVE_INTERVAL) {
      this._lastAutoSave = Date.now();
      this.save();
    }
  }
}
