/**
 * EventSystem — Système d'événements aléatoires
 *
 * Gère les bonus/malus temporaires et les déclenchements narratifs.
 */
import { eventBus } from '../engine/EventBus.js';

export const EVENTS = {
  golden_age: {
    id: 'golden_age', name: 'Âge d\'Or', emoji: '🌞',
    description: 'Une période de prospérité exceptionnelle ! Production +50%.',
    duration: 5,
    effects: { prodMult: 1.5, goldMult: 1.5, happiness: 20 },
    type: 'success'
  },
  plague: {
    id: 'plague', name: 'Grande Peste', emoji: '🧟',
    description: 'Une maladie se propage. La population et le bonheur chutent.',
    duration: 4,
    effects: { popMult: 0.9, happiness: -30, prodMult: 0.7 },
    type: 'danger'
  },
  harvest_moon: {
    id: 'harvest_moon', name: 'Moisson Céleste', emoji: '🌾',
    description: 'La terre est incroyablement fertile. Nourriture x2.',
    duration: 3,
    effects: { foodProdMult: 2.0 },
    type: 'success'
  },
  barbarian_raid: {
    id: 'barbarian_raid', name: 'Raid Barbare', emoji: '⚔️',
    description: 'Des pillards ont été repérés aux frontières !',
    duration: 0,
    special: 'spawn_enemies',
    type: 'warning'
  },
  meteorite: {
    id: 'meteorite', name: 'Chute de Météorite', emoji: '☄️',
    description: 'Un astre s\'est écrasé sur vos terres !',
    duration: 0,
    special: 'meteor_impact',
    type: 'danger'
  }
};

export class EventSystem {
  constructor(game) {
    this.game = game;
    this.activeEvents = []; // [{ eventId, remainingTurns }]
    this.history = [];
  }

  /** Appelé à chaque début de tour global */
  nextTurn() {
    // Diminuer la durée des événements actifs
    this.activeEvents = this.activeEvents.filter(ae => {
      ae.remainingTurns--;
      if (ae.remainingTurns <= 0) {
        eventBus.emit('notification', { message: `⌛ L'événement ${EVENTS[ae.eventId].name} est terminé.`, type: 'info' });
        return false;
      }
      return true;
    });

    // Chance de déclencher un nouvel événement (ex: 10%)
    if (Math.random() < 0.12 && this.activeEvents.length < 2) {
      this.triggerRandomEvent();
    }
  }

  triggerRandomEvent() {
    const keys = Object.keys(EVENTS);
    const eventId = keys[Math.floor(Math.random() * keys.length)];
    const event = EVENTS[eventId];

    // Vérifier si l'événement est déjà actif
    if (this.activeEvents.some(ae => ae.eventId === eventId)) return;

    this.applyEvent(eventId);
  }

  applyEvent(eventId) {
    const event = EVENTS[eventId];
    if (!event) return;

    if (event.duration > 0) {
      this.activeEvents.push({ eventId, remainingTurns: event.duration });
    }

    this.history.push({ eventId, turn: this.game.turn });

    eventBus.emit('notification', {
      message: `${event.emoji} ÉVÉNEMENT : ${event.name} ! ${event.description}`,
      type: event.type
    });

    // Effets spéciaux immédiats
    if (event.special === 'spawn_enemies') {
      this.game._spawnBarbarianRaiders();
    } else if (event.special === 'meteor_impact') {
      this.game._handleMeteorImpact();
    }

    this.game._recalculate();
  }

  /** Retourne les modificateurs cumulés des événements actifs */
  getModifiers() {
    const mods = {
      prodMult: 1.0,
      goldMult: 1.0,
      foodProdMult: 1.0,
      happinessBonus: 0
    };

    for (const ae of this.activeEvents) {
      const e = EVENTS[ae.eventId];
      if (e.effects) {
        if (e.effects.prodMult) mods.prodMult *= e.effects.prodMult;
        if (e.effects.goldMult) mods.goldMult *= e.effects.goldMult;
        if (e.effects.foodProdMult) mods.foodProdMult *= e.effects.foodProdMult;
        if (e.effects.happiness) mods.happinessBonus += e.effects.happiness;
      }
    }

    return mods;
  }

  serialize() {
    return { activeEvents: this.activeEvents, history: this.history };
  }

  restore(data) {
    if (data) {
      this.activeEvents = data.activeEvents || [];
      this.history = data.history || [];
    }
  }
}
