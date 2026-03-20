/**
 * InfoPanel — Affiche les infos du bâtiment ou unité sélectionné
 */
import { BUILDINGS } from '../data/buildings.js';
import { eventBus } from '../engine/EventBus.js';

export class InfoPanel {
  constructor(resourceSystem) {
    this.resources = resourceSystem;
    this.panel = document.getElementById('info-panel');
    this.nameEl = document.getElementById('info-name');
    this.contentEl = document.getElementById('info-content');
    this.actionsEl = document.getElementById('info-actions');
    this._selectedBuilding = null;

    document.querySelector('.close-btn[data-panel="info-panel"]')?.addEventListener('click', () => this.close());
  }

  showBuilding(building) {
    this._selectedBuilding = building;
    const def = BUILDINGS[building.typeId];
    if (!def) return;

    this.panel.classList.remove('hidden');
    if (this.nameEl) this.nameEl.textContent = `${def.name}`;

    const lvlMult = 1 + (building.level - 1) * 0.5;
    const prodLines = Object.entries(def.production)
      .filter(([, v]) => typeof v === 'number' && v > 0)
      .map(([k, v]) => `
        <div class="info-row">
          <span class="label">${k}</span>
          <span class="value" style="color:var(--success)">+${Math.floor(v * lvlMult)}/tour</span>
        </div>
      `).join('');

    const costLines = Object.entries(def.cost)
      .map(([k, v]) => `
        <div class="info-row">
          <span class="label">Coût ${k}</span>
          <span class="value">${v}</span>
        </div>
      `).join('');

    // Coût upgrade
    const upgradeCost = {};
    for (const [k, v] of Object.entries(def.cost)) {
      upgradeCost[k] = Math.floor(v * 0.6);
    }
    const canUpgrade = building.canUpgrade() && this.resources.canAfford(upgradeCost);

    if (this.contentEl) {
      this.contentEl.innerHTML = `
        <h3 class="section-title">Informations</h3>
        <div class="info-row"><span class="label">Type</span><span class="value">${def.category}</span></div>
        <div class="info-row"><span class="label">Taille</span><span class="value">${def.size[0]}×${def.size[1]}</span></div>
        <div class="info-row"><span class="label">Niveau</span><span class="value">${building.level} / 3</span></div>
        <div class="info-row"><span class="label">Position</span><span class="value">${building.col},${building.row}</span></div>
        ${prodLines ? `<h3 class="section-title" style="margin-top:12px">Production (×${lvlMult})</h3>${prodLines}` : ''}
        ${def.unlockUnits?.length ? `
          <h3 class="section-title">Unités débloquées</h3>
          <div class="info-row"><span class="value" style="color:var(--info)">${def.unlockUnits.join(', ')}</span></div>
        ` : ''}
        <h3 class="section-title" style="margin-top:12px">Description</h3>
        <p style="color:var(--text-muted);font-size:13px;line-height:1.5">${def.description}</p>
        ${building.canUpgrade() ? `
          <h3 class="section-title" style="margin-top:12px">Amélioration (Niv.${building.level + 1})</h3>
          ${Object.entries(upgradeCost).map(([k, v]) => `
            <div class="info-row">
              <span class="label">Coût ${k}</span>
              <span class="value" style="color:${this.resources.resources[k]?.amount >= v ? 'var(--success)' : 'var(--danger)'}">${v}</span>
            </div>
          `).join('')}
        ` : '<p style="color:var(--text-muted);font-size:12px;margin-top:8px">Niveau maximum atteint.</p>'}
      `;
    }

    if (this.actionsEl) {
      this.actionsEl.innerHTML = '';

      if (building.canUpgrade()) {
        const upgradeBtn = document.createElement('button');
        upgradeBtn.className = `action-btn upgrade${canUpgrade ? '' : ' locked'}`;
        upgradeBtn.textContent = canUpgrade ? `⬆️ Améliorer (Niv.${building.level + 1})` : '⬆️ Ressources manquantes';
        if (canUpgrade) {
          upgradeBtn.addEventListener('click', () => {
            if (this.resources.spend(upgradeCost)) {
              building.upgrade();
              eventBus.emit('building:upgraded', { building });
              eventBus.emit('notification', { message: `⬆️ ${def.name} amélioré au niveau ${building.level} !`, type: 'success' });
              this.showBuilding(building); // Refresh
            }
          });
        }
        this.actionsEl.appendChild(upgradeBtn);
      }

      const demolishBtn = document.createElement('button');
      demolishBtn.className = 'action-btn demolish';
      demolishBtn.textContent = '🗑️ Démolir';
      demolishBtn.addEventListener('click', () => {
        eventBus.emit('building:demolish', { buildingId: building.id });
        this.close();
      });
      this.actionsEl.appendChild(demolishBtn);

      // Rally point hint for military buildings
      if (def?.category === 'military') {
        const hint = document.createElement('p');
        hint.style.cssText = 'font-size:11px;color:var(--muted);margin-top:8px;';
        hint.textContent = '🚩 Clic droit sur la carte = point de ralliement';
        this.actionsEl.appendChild(hint);
      }
    }

    eventBus.emit('panel:opened', { id: 'info-panel' });
  }

  close() {
    this.panel.classList.add('hidden');
    this._selectedBuilding = null;
    eventBus.emit('selection:cleared');
  }
}
