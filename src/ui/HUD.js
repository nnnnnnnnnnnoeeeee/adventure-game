/**
 * HUD — Affichage ressources, population, ère, recherche
 */
import { eventBus } from '../engine/EventBus.js';

export const AGE_NAMES = {
  stone: 'Âge de Pierre',
  bronze: 'Âge du Bronze',
  iron: 'Âge du Fer',
  medieval: 'Âge Médiéval',
  industrial: 'Âge Industriel',
};

export class HUD {
  constructor() {
    this._resEls = {
      food: document.querySelector('#res-food .val'),
      foodMax: document.querySelector('#res-food .max'),
      wood: document.querySelector('#res-wood .val'),
      stone: document.querySelector('#res-stone .val'),
      iron: document.querySelector('#res-iron .val'),
      gold: document.querySelector('#res-gold .val'),
      happiness: document.querySelector('#res-happiness .val'),
    };
    this._prodEls = {
      food: document.getElementById('res-food-prod'),
      wood: document.getElementById('res-wood-prod'),
      stone: document.getElementById('res-stone-prod'),
      iron: document.getElementById('res-iron-prod'),
      gold: document.getElementById('res-gold-prod'),
    };
    this._popEl = document.querySelector('#hud-pop .val');
    this._popMaxEl = document.querySelector('#hud-pop .max');
    this._ageEl = document.getElementById('hud-age');
    this._researchNameEl = document.getElementById('hud-research-name');
    this._researchBarEl = document.getElementById('hud-research-bar');
    this._turnEl = document.querySelector('#hud-turn .val');
    this._objectiveEl = document.querySelector('#hud-objective .val');

    eventBus.on('resources:updated', (snap) => this._updateResources(snap));
    eventBus.on('population:updated', ({ population, max }) => this._updatePop(population, max));
  }

  updateObjective(text) {
    if (this._objectiveEl) this._objectiveEl.textContent = text;
  }

  _updateResources(snap) {
    if (!snap) return;
    const fmt = (n) => Math.floor(n).toLocaleString('fr-FR');

    if (this._resEls.food) this._resEls.food.textContent = fmt(snap.food?.amount || 0);
    if (this._resEls.foodMax) this._resEls.foodMax.textContent = fmt(snap.food?.max || 500);
    if (this._resEls.wood) this._resEls.wood.textContent = fmt(snap.wood?.amount || 0);
    if (this._resEls.stone) this._resEls.stone.textContent = fmt(snap.stone?.amount || 0);
    if (this._resEls.iron) this._resEls.iron.textContent = fmt(snap.iron?.amount || 0);
    if (this._resEls.gold) this._resEls.gold.textContent = fmt(snap.gold?.amount || 0);
    if (this._resEls.happiness) this._resEls.happiness.textContent = Math.floor(snap.happiness?.amount || 0);

    // Production rates
    const setProd = (el, res) => {
      if (!el || !res) return;
      const net = (res.production || 0) - (res.consumption || 0);
      el.textContent = (net >= 0 ? '+' : '') + net + '/tour';
      el.className = 'res-prod' + (net > 0 ? '' : net < 0 ? ' neg' : ' zero');
    };
    setProd(this._prodEls.food, snap.food);
    setProd(this._prodEls.wood, snap.wood);
    setProd(this._prodEls.stone, snap.stone);
    setProd(this._prodEls.iron, snap.iron);
    setProd(this._prodEls.gold, snap.gold);
  }

  _updatePop(pop, max) {
    if (this._popEl) this._popEl.textContent = Math.floor(pop);
    if (this._popMaxEl) this._popMaxEl.textContent = Math.floor(max);
  }

  updateAge(ageId) {
    if (this._ageEl) this._ageEl.textContent = `🏛️ ${AGE_NAMES[ageId] || ageId}`;
  }

  updateResearch(research) {
    // Méthode legacy — utiliser updateResearchDisplay à la place
    this.updateResearchDisplay(research.currentResearchName || null, research.progress || 0);
  }

  updateResearchDisplay(name, progressPct) {
    if (this._researchNameEl) {
      this._researchNameEl.textContent = name || 'Aucune';
    }
    if (this._researchBarEl) {
      this._researchBarEl.style.width = name ? `${progressPct}%` : '0%';
    }
  }

  updateTurn(turn) {
    if (this._turnEl) this._turnEl.textContent = turn;
  }

  updateTimer(secondsLeft, totalSeconds) {
    const valEl = document.getElementById('hud-timer-val');
    const barEl = document.getElementById('hud-timer-bar');
    if (valEl) valEl.textContent = `${Math.ceil(secondsLeft)}s`;
    if (barEl) {
      const pct = Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100));
      barEl.style.width = `${pct}%`;
    }
  }

  setResourceState(resourceId, state) {
    // state: 'normal' | 'warning' | 'danger'
    const el = document.getElementById(`res-${resourceId}`);
    if (!el) return;
    el.classList.remove('res-warning', 'res-danger');
    if (state === 'warning') el.classList.add('res-warning');
    if (state === 'danger') el.classList.add('res-danger');
  }

  flashDanger(resourceId) {
    const el = document.getElementById(`res-${resourceId}`);
    if (!el) return;
    el.style.borderColor = '#F85149';
    setTimeout(() => { el.style.borderColor = ''; }, 1500);
  }
}
