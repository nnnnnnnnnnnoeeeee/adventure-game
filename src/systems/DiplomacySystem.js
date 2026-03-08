/**
 * DiplomacySystem — Relations avec les IA voisins
 */
import { eventBus } from '../engine/EventBus.js';

export const RELATION_STATES = {
  PEACE:   'peace',
  WAR:     'war',
  TRADE:   'trade',
  NEUTRAL: 'neutral',
};

export class DiplomacySystem {
  constructor() {
    this.relations = new Map(); // aiId → { state, score }
    this.pendingOffers = [];
  }

  addRelation(aiId) {
    this.relations.set(aiId, { state: RELATION_STATES.NEUTRAL, score: 50 });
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
    eventBus.emit('notification', { message: `🕊️ Paix signée avec l\'IA ${aiId}.`, type: 'success' });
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
