/**
 * CombatUI — Interface du combat (overlay)
 */
import { eventBus } from '../engine/EventBus.js';

export class CombatUI {
  constructor(combatSystem) {
    this.combat = combatSystem;
    this.overlay  = document.getElementById('combat-ui');
    this.canvas   = document.getElementById('combat-canvas');
    this.statusEl = document.getElementById('combat-status');
    this.playerListEl = document.getElementById('player-units-list');
    this.enemyListEl  = document.getElementById('enemy-units-list');

    document.getElementById('btn-end-turn-combat')?.addEventListener('click', () => {
      this.combat.endPlayerTurn();
    });
    document.getElementById('btn-retreat')?.addEventListener('click', () => {
      this.combat.retreat();
      this.hide();
    });

    if (this.canvas) {
      this.combat.initCanvas(this.canvas);
      this.canvas.addEventListener('click', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const { col, row } = this.combat.screenToCell(x, y, this.canvas.width, this.canvas.height);
        if (col >= 0 && col < 8 && row >= 0 && row < 6) {
          // D'abord essayer de sélectionner une unité joueur
          const unit = this.combat.playerUnits.find(u => u.combatCol === col && u.combatRow === row && u.isAlive);
          if (unit) {
            this.combat.selectUnit(unit);
          } else {
            this.combat.handleCombatClick(col, row);
          }
        }
      });
    }

    eventBus.on('combat:updated', (data) => this._updateUnitLists(data));
    eventBus.on('combat:statusChange', ({ status }) => {
      if (this.statusEl) this.statusEl.textContent = status;
    });
    eventBus.on('combat:victory', () => setTimeout(() => this.hide(), 2000));
    eventBus.on('combat:defeat',  () => setTimeout(() => this.hide(), 2000));
    eventBus.on('combat:retreat', () => this.hide());
  }

  show() {
    this.overlay.classList.remove('hidden');
    this._resizeCanvas();
    window.addEventListener('resize', this._resizeCanvas.bind(this));
  }

  hide() {
    this.overlay.classList.add('hidden');
    window.removeEventListener('resize', this._resizeCanvas.bind(this));
  }

  _resizeCanvas() {
    if (!this.canvas) return;
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight - 160;
  }

  _updateUnitLists({ playerUnits, enemyUnits, selectedUnit }) {
    if (this.playerListEl) {
      this.playerListEl.innerHTML = playerUnits
        .filter(u => u.isAlive)
        .map(u => this._unitChip(u, selectedUnit?.id === u.id))
        .join('');
    }
    if (this.enemyListEl) {
      this.enemyListEl.innerHTML = enemyUnits
        .filter(u => u.isAlive)
        .map(u => this._unitChip(u, false))
        .join('');
    }

    // Clic sur chip pour sélectionner
    this.playerListEl?.querySelectorAll('.unit-chip[data-id]').forEach(chip => {
      chip.addEventListener('click', () => {
        const id = parseInt(chip.dataset.id);
        const unit = this.combat.playerUnits.find(u => u.id === id);
        if (unit) this.combat.selectUnit(unit);
      });
    });
  }

  _unitChip(unit, selected) {
    const hpPct = Math.floor(unit.hpPercent * 100);
    const border = selected ? 'border-color:var(--gold)' : '';
    return `
      <div class="unit-chip" data-id="${unit.id}" style="${border};cursor:pointer;">
        <span>${unit.emoji}</span>
        <span style="font-size:11px">${unit.name}</span>
        <span style="font-size:10px;color:var(--text-muted)">${unit.hp}/${unit.maxHp}</span>
        <div class="hp-bar"><div class="hp-fill" style="width:${hpPct}%"></div></div>
      </div>
    `;
  }
}
