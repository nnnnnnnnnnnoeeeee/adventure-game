/**
 * ResearchSystem — Arbre technologique, points de recherche
 */
import { TECHNOLOGIES } from '../data/technologies.js';
import { BUILDINGS } from '../data/buildings.js';
import { eventBus } from '../engine/EventBus.js';

export class ResearchSystem {
  constructor() {
    this.points = 0;
    this.pointsPerTick = 1; // base
    this.acquired = new Set();      // IDs techs acquises
    this.currentResearch = null;    // ID techn en cours
    this.progress = 0;              // points investis dans la recherche actuelle
  }

  /** Recalcule la prod de recherche (académies) */
  recalculate(buildings) {
    let prod = 1;
    let researchBonus = false;
    let researchDouble = false;

    for (const building of buildings) {
      if (building.owner !== 'player') continue;
      const def = BUILDINGS[building.typeId];
      if (!def) continue;
      if (def.production.research) {
        prod += def.production.research * (1 + (building.level - 1) * 0.5);
      }
    }

    if (this.acquired.has('writing')) researchBonus = true;
    if (this.acquired.has('printing')) researchDouble = true;

    if (researchBonus) prod = Math.floor(prod * 1.5);
    if (researchDouble) prod = Math.floor(prod * 2.0);

    this.pointsPerTick = Math.max(1, Math.floor(prod));
  }

  /** Démarre la recherche d'une technologie */
  startResearch(techId) {
    if (this.acquired.has(techId)) return false;
    const tech = TECHNOLOGIES[techId];
    if (!tech) return false;
    if (!this.canResearch(techId)) return false;

    this.currentResearch = techId;
    this.progress = 0;
    eventBus.emit('notification', { message: `🔬 Recherche démarrée : ${tech.name}`, type: 'info' });
    eventBus.emit('research:started', { techId });
    return true;
  }

  setCivResearchMult(mult) {
    this._researchMult = mult || 1;
  }

  /** Tick : avance la recherche active */
  tick() {
    this.points += this.pointsPerTick;

    if (this.currentResearch) {
      const tech = TECHNOLOGIES[this.currentResearch];
      this.progress += this.pointsPerTick * (this._researchMult || 1);

      if (this.progress >= tech.cost) {
        this._complete(this.currentResearch);
      }
    }
  }

  _complete(techId) {
    const tech = TECHNOLOGIES[techId];
    this.acquired.add(techId);
    this.currentResearch = null;
    this.progress = 0;
    eventBus.emit('notification', { message: `✨ Technologie acquise : ${tech.name} !`, type: 'gold' });
    eventBus.emit('research:completed', { techId, tech });
  }

  canResearch(techId) {
    if (this.acquired.has(techId)) return false;
    if (this.currentResearch && this.currentResearch !== techId) return false;
    const tech = TECHNOLOGIES[techId];
    if (!tech) return false;
    return tech.requires.every(req => this.acquired.has(req));
  }

  isAvailable(techId) {
    if (this.acquired.has(techId)) return false;
    const tech = TECHNOLOGIES[techId];
    if (!tech) return false;
    return tech.requires.every(req => this.acquired.has(req));
  }

  getProgressPercent() {
    if (!this.currentResearch) return 0;
    const tech = TECHNOLOGIES[this.currentResearch];
    return Math.floor((this.progress / tech.cost) * 100);
  }

  getAcquired() {
    return Array.from(this.acquired);
  }

  isTechDone(techId) { return this.acquired.has(techId); }

  /** Vérifie si un bâtiment est débloqué (via techno ou directement) */
  isBuildingUnlocked(buildingId) {
    const def = BUILDINGS[buildingId];
    if (!def) return false;
    if (!def.requires || def.requires.length === 0) return true;
    return def.requires.every(req => this.acquired.has(req));
  }

  serialize() {
    return {
      points: this.points,
      acquired: Array.from(this.acquired),
      currentResearch: this.currentResearch,
      progress: this.progress,
    };
  }

  restore(data) {
    this.points = data.points || 0;
    this.acquired = new Set(data.acquired || []);
    this.currentResearch = data.currentResearch || null;
    this.progress = data.progress || 0;
  }
}
