/**
 * BuildMenu — Panneau de construction avec onglets
 */
import { BUILDINGS, BUILDING_LIST } from '../data/buildings.js';
import { eventBus } from '../engine/EventBus.js';

export class BuildMenu {
  constructor(resourceSystem, researchSystem) {
    this.resources = resourceSystem;
    this.research = researchSystem;
    this.panel = document.getElementById('build-menu');
    this.listEl = document.getElementById('build-list');
    this.activeCategory = 'production';

    document.getElementById('btn-build').addEventListener('click', () => this.toggle());
    document.querySelector('.close-btn[data-panel="build-menu"]')?.addEventListener('click', () => this.close());

    // Onglets
    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        this.activeCategory = tab.dataset.cat;
        this.render();
      });
    });

    eventBus.on('resources:updated', () => {
      if (!this.panel.classList.contains('hidden')) this.render();
    });
  }

  toggle() {
    if (this.panel.classList.contains('hidden')) this.open();
    else this.close();
  }

  open() {
    this.panel.classList.remove('hidden');
    this.render();
    eventBus.emit('panel:opened', { id: 'build-menu' });
  }

  close() {
    this.panel.classList.add('hidden');
  }

  render(currentAge = 'stone') {
    this._currentAge = currentAge || this._currentAge || 'stone';
    const ageOrder = ['stone', 'bronze', 'iron', 'medieval', 'industrial'];
    const playerAgeIdx = ageOrder.indexOf(this._currentAge);

    const buildings = BUILDING_LIST.filter(b => b.category === this.activeCategory);
    this.listEl.innerHTML = '';

    for (const b of buildings) {
      const bAgeIdx = ageOrder.indexOf(b.era);
      const ageUnlocked = bAgeIdx <= playerAgeIdx;
      const techUnlocked = this.research.isBuildingUnlocked(b.id);
      const canAfford = this.resources.canAfford(b.cost);
      const isLocked = !ageUnlocked || !techUnlocked;

      const card = document.createElement('div');
      card.className = `build-card${isLocked ? ' locked' : ''}`;

      const costStr = Object.entries(b.cost)
        .map(([k, v]) => `${v} ${k}`)
        .join(', ');
      const prodStr = Object.entries(b.production)
        .filter(([, v]) => typeof v === 'number')
        .map(([k, v]) => `+${v} ${k}/tour`)
        .join(', ');

      let lockReason = '';
      if (!ageUnlocked) lockReason = `🔒 Ère ${b.era} requise`;
      else if (!techUnlocked) lockReason = `🔬 Technologie requise : ${b.requires?.join(', ')}`;

      card.innerHTML = `
        <div class="build-card-name">${b.name} <span style="font-size:10px;color:var(--text-muted)">${b.size[0]}×${b.size[1]}</span></div>
        <div class="build-card-cost" style="color:${canAfford && !isLocked ? 'var(--text-muted)' : 'var(--danger)'}">💰 ${costStr}</div>
        ${prodStr ? `<div class="build-card-prod">⚡ ${prodStr}</div>` : ''}
        ${b.unlockUnits ? `<div class="build-card-prod" style="color:var(--info)">🗡️ Débloque: ${b.unlockUnits.join(', ')}</div>` : ''}
        ${lockReason ? `<div style="color:var(--text-muted);font-size:11px;margin-top:3px">${lockReason}</div>` : ''}
      `;

      if (!isLocked) {
        card.addEventListener('click', () => {
          if (!this.resources.canAfford(b.cost)) {
            eventBus.emit('notification', { message: `❌ Ressources insuffisantes pour ${b.name}.`, type: 'danger' });
            return;
          }
          eventBus.emit('build:selected', { buildingDef: b });
          this.close();
        });
      }

      this.listEl.appendChild(card);
    }

    if (buildings.length === 0) {
      this.listEl.innerHTML = `<p style="color:var(--text-muted);padding:16px;text-align:center">Aucun bâtiment dans cette catégorie.</p>`;
    }
  }

  setAge(age) {
    this._currentAge = age;
    if (!this.panel.classList.contains('hidden')) this.render(age);
  }
}
