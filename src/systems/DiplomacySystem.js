/**
 * DiplomacySystem — Relations avec les IA voisins
 */
import { eventBus } from '../engine/EventBus.js';

export const RELATION_STATES = {
  PEACE:   'peace',
  WAR:     'war',
  TRADE:   'trade',
  NEUTRAL: 'neutral',
  ALLIANCE: 'alliance'
};

export class DiplomacySystem {
  constructor() {
    this.relations = new Map(); // aiId → { state, score }
    this.pendingOffers = [];
  }

  addRelation(aiId) {
    this.relations.set(aiId, {
      state: RELATION_STATES.NEUTRAL,
      score: 50,
      peaceTurns: 0,
      allianceTurns: 0
    });
  }

  getRelation(aiId) {
    return this.relations.get(aiId) || { state: RELATION_STATES.NEUTRAL, score: 50 };
  }

  /** L'IA propose une offre commerciale */
  receiveTradeOffer(aiId, offer) {
    this.pendingOffers.push({ aiId, type: 'trade', offer, timestamp: Date.now() });
    eventBus.emit('diplomacy:offer', { aiId, type: 'trade', offer });
  }

  /** L'IA déclare la guerre */
  receiveWarDeclaration(aiId) {
    const rel = this.getRelation(aiId);
    rel.state = RELATION_STATES.WAR;
    rel.score = Math.max(0, rel.score - 30);
    eventBus.emit('diplomacy:war', { aiId });
    eventBus.emit('notification', { message: `⚔️ L'IA ${aiId} vous déclare la guerre !`, type: 'danger' });
  }

  /** Accepter une offre */
  acceptOffer(offerId) {
    const offer = this.pendingOffers.find(o => o.aiId === offerId);
    if (!offer) return false;
    const rel = this.getRelation(offer.aiId);
    rel.score = Math.min(100, rel.score + 15);
    if (rel.score > 60) rel.state = RELATION_STATES.TRADE;
    this.pendingOffers = this.pendingOffers.filter(o => o !== offer);
    eventBus.emit('diplomacy:accepted', { aiId: offer.aiId });
    return offer.offer;
  }

  /** Refuser une offre */
  rejectOffer(offerId) {
    const offer = this.pendingOffers.find(o => o.aiId === offerId);
    if (!offer) return;
    const rel = this.getRelation(offer.aiId);
    rel.score = Math.max(0, rel.score - 10);
    this.pendingOffers = this.pendingOffers.filter(o => o !== offer);
    eventBus.emit('diplomacy:rejected', { aiId: offer.aiId });
  }

  /** Proposer la paix */
  proposePeace(aiId) {
    const rel = this.getRelation(aiId);
    rel.state = RELATION_STATES.PEACE;
    rel.score = Math.min(100, rel.score + 20);
    rel.peaceTurns = 10; // 10 tours de paix forcée
    eventBus.emit('notification', { message: `🕊️ Paix signée avec l\'IA ${aiId}.`, type: 'success' });
  }

  /** Menacer */
  threaten(aiId, playerArmy, aiArmy) {
    const rel = this.getRelation(aiId);
    
    // Succès si l'armée du joueur est plus grande ou via un petit facteur chance (bluff)
    const success = (playerArmy > aiArmy) || (Math.random() < 0.25);

    if (success) {
      rel.state = RELATION_STATES.PEACE;
      rel.score = Math.max(0, rel.score - 40);
      rel.peaceTurns = 6;
      eventBus.emit('notification', { message: `👺 Succès de l'intimidation ! L'IA ${aiId} accepte une trêve de 6 tours par peur.`, type: 'warning' });
    } else {
      rel.state = RELATION_STATES.WAR;
      rel.score = Math.max(0, rel.score - 50);
      eventBus.emit('notification', { message: `💢 Échec de la menace ! L'IA ${aiId} ne vous craint pas et entre en guerre.`, type: 'danger' });
      eventBus.emit('diplomacy:war', { aiId });
    }
    eventBus.emit('diplomacy:accepted', { aiId }); // Force redraw
  }

  /** Envoyer un tribut */
  sendTribute(aiId, resources) {
    const rel = this.getRelation(aiId);
    let boost = 0;
    if (resources.gold) boost += Math.floor(resources.gold / 5);
    if (resources.iron) boost += Math.floor(resources.iron / 3);
    if (resources.food) boost += Math.floor(resources.food / 10);
    
    rel.score = Math.min(100, rel.score + boost);
    if (rel.score > 70 && rel.state === RELATION_STATES.NEUTRAL) rel.state = RELATION_STATES.TRADE;
    
    eventBus.emit('notification', { message: `🎁 Tribut envoyé ! Relation avec l\'IA ${aiId} améliorée.`, type: 'success' });
  }

  /** Former une alliance */
  formAlliance(aiId) {
    const rel = this.getRelation(aiId);
    if (rel.score < 90) return false;
    rel.state = RELATION_STATES.ALLIANCE;
    rel.allianceTurns = 20;
    eventBus.emit('notification', { message: `💠 ALLIANCE FORMÉE ! Solidarité totale avec l\'IA ${aiId}.`, type: 'gold' });
    return true;
  }

  nextTurn() {
    for (const rel of this.relations.values()) {
      if (rel.peaceTurns > 0) rel.peaceTurns--;
      if (rel.allianceTurns > 0) rel.allianceTurns--;
      
      // Decay naturel vers le neutre si pas d'alliance
      if (rel.state !== RELATION_STATES.ALLIANCE) {
        if (rel.score > 55) rel.score -= 0.5;
        else if (rel.score < 45) rel.score += 0.5;
      }
    }
  }

  isAtWar(aiId) {
    return this.getRelation(aiId).state === RELATION_STATES.WAR;
  }

  serialize() {
    return {
      relations: Array.from(this.relations.entries()),
      pendingOffers: this.pendingOffers,
    };
  }

  restore(data) {
    if (data.relations) {
      this.relations = new Map(data.relations);
    }
    this.pendingOffers = data.pendingOffers || [];
  }
}
