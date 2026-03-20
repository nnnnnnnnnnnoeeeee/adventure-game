/**
 * ArmyPanel — Gestion de l'armée du joueur
 *
 * Permet de :
 *   - Voir les unités recrutées (HP, niveau, PA/PM)
 *   - Recruter de nouvelles unités (coût en ressources)
 *   - Congédier une unité
 *   - Lancer un combat contre une IA voisine
 */
import { eventBus } from '../engine/EventBus.js';
import { UNIT_LIST } from '../data/units.js';
import { ELEMENT_COLORS, ELEMENT_LABELS } from '../systems/SpellSystem.js';

const AI_NAMES = ['Empire de Khal', "Royaume d'Oris", 'Clan des Aurores'];

export class ArmyPanel {
  constructor(resources) {
    this.resources = resources;
    this.el         = document.getElementById('army-panel');
    this.listEl     = document.getElementById('army-list');
    this.recruitEl  = document.getElementById('army-recruit');

    this._army          = [];
    this._unlockedUnits = new Set(['warrior']);
    this._currentAge    = 'stone';

    // Fermer le panneau
    document.querySelector('#army-panel .close-btn')
      ?.addEventListener('click', () => this.close());

    // Boutons attaquer IA
    document.querySelectorAll('.btn-attack-ai').forEach(btn => {
      btn.addEventListener('click', () => {
        const aiId = parseInt(btn.dataset.aiId);
        if (this._army.length === 0) {
          eventBus.emit('notification', { message: '❌ Recrutez des unités avant d\'attaquer !', type: 'danger' });
          return;
        }
        eventBus.emit('army:attack', { aiId });
        this.close();
      });
    });

    this._unsubs     = [];

    this._unsubs     = [];
  }

  open(army, unlockedUnits, currentAge) {
    this._army          = army;
    this._unlockedUnits = unlockedUnits;
    this._currentAge    = currentAge;
    this.el?.classList.remove('hidden');

    eventBus.removeGroup(this._unsubs);
    this._unsubs.push(eventBus.on('resources:updated', () => {
      if (!this.el?.classList.contains('hidden')) this._renderRecruit();
    }));

    eventBus.emit('panel:opened', { id: 'army-panel' });
    this.render();
  }

  close() {
    this.el?.classList.add('hidden');
    eventBus.removeGroup(this._unsubs);
  }

  /** Mise à jour externe de l'armée (après recrutement / congédiement) */
  updateArmy(army) {
    this._army = army;
    this._renderArmy();
  }

  render() {
    this._renderArmy();
    this._renderRecruit();
    this._renderAttackButtons();
  }

  // ── Troupes ────────────────────────────────────────────────
  _renderArmy() {
    if (!this.listEl) return;
    if (this._army.length === 0) {
      this.listEl.innerHTML = '<p class="army-empty">Aucune unité — recrutez des troupes ci-dessous !</p>';
      return;
    }

    this.listEl.innerHTML = this._army.map(u => {
      const elemColor = ELEMENT_COLORS[u.element] ?? '#888';
      const hpPct     = Math.round((u.hp / u.maxHp) * 100);
      const hpColor   = hpPct > 50 ? 'var(--success)' : hpPct > 25 ? '#E8B84B' : 'var(--danger)';
      const xpPct     = u.xpToNext ? Math.round((u.xp / u.xpToNext) * 100) : 0;
      const lvlBadge  = (u.level ?? 1) > 1
        ? `<span class="unit-level-badge">Nv.${u.level}</span>`
        : '';
      const statusIcons = u.statusEffects.map(e =>
        e.type === 'poison' ? '☠️' : e.type === 'def_down' ? '🛡️↓' : ''
      ).join(' ');

      return `
        <div class="unit-card">
          <div class="unit-card-main">
            <span class="unit-card-emoji">${u.emoji}</span>
            <div class="unit-card-info">
              <div class="unit-card-name-row">
                <span class="unit-card-name">${u.name}</span>
                ${lvlBadge}
                <span class="unit-elem-badge" style="background:${elemColor}33;color:${elemColor}">${ELEMENT_LABELS[u.element] ?? u.element}</span>
                ${statusIcons ? `<span class="unit-status-icons">${statusIcons}</span>` : ''}
              </div>
              <div class="unit-stat-row">
                <div class="unit-hp-track"><div class="unit-hp-fill" style="width:${hpPct}%;background:${hpColor}"></div></div>
                <span class="unit-hp-text">${u.hp}/${u.maxHp} PV</span>
              </div>
              <div class="unit-xp-row" title="Expérience">
                <div class="unit-xp-track"><div class="unit-xp-fill" style="width:${xpPct}%"></div></div>
                <span class="unit-xp-text">XP ${u.xp}/${u.xpToNext}</span>
              </div>
              <div class="unit-stats-text">PA:${u.maxAp} PM:${u.maxMp} Init:${u.initiative}</div>
            </div>
            <button class="btn-dismiss" data-id="${u.id}" title="Congédier">✕</button>
          </div>
        </div>`;
    }).join('');

    this.listEl.querySelectorAll('.btn-dismiss').forEach(btn => {
      btn.addEventListener('click', () => {
        eventBus.emit('army:dismiss', { unitId: parseInt(btn.dataset.id) });
      });
    });
  }

  // ── Recrutement ────────────────────────────────────────────
  _renderRecruit() {
    if (!this.recruitEl) return;
    const snap       = this.resources.getSnapshot();
    const available  = UNIT_LIST.filter(u => this._unlockedUnits.has(u.id));

    if (available.length === 0) {
      this.recruitEl.innerHTML = '<p class="army-empty">Construisez des casernes ou quartiers généraux pour débloquer des unités.</p>';
      return;
    }

    this.recruitEl.innerHTML = available.map(u => {
      const costParts  = Object.entries(u.cost);
      const canAfford  = costParts.every(([k, v]) => (snap?.[k]?.amount ?? 0) >= v);
      const ICONS      = { food: '🌾', wood: '🪵', stone: '⛏️', iron: '⚙️', gold: '💰' };
      const costHtml   = costParts.map(([k, v]) => {
        const ok = (snap?.[k]?.amount ?? 0) >= v;
        return `<span class="recruit-cost-item" style="color:${ok ? 'var(--success)' : 'var(--danger)'}">${ICONS[k] ?? k} ${v}</span>`;
      }).join('');
      const elemColor  = ELEMENT_COLORS[u.element] ?? '#888';

      return `
        <div class="recruit-card">
          <span class="recruit-emoji">${u.emoji}</span>
          <div class="recruit-info">
            <div class="recruit-name">${u.name}</div>
            <div class="recruit-desc">${u.description}</div>
            <div class="recruit-cost">${costHtml}</div>
          </div>
          <button class="btn-recruit hud-btn"
                  data-unit-id="${u.id}"
                  ${canAfford ? '' : 'disabled'}
                  style="border-color:${elemColor};color:${elemColor};font-size:10px;padding:4px 8px">
            Recruter
          </button>
        </div>`;
    }).join('');

    this.recruitEl.querySelectorAll('.btn-recruit:not([disabled])').forEach(btn => {
      btn.addEventListener('click', () => {
        eventBus.emit('army:recruit', { unitTypeId: btn.dataset.unitId });
      });
    });
  }

  // ── Boutons attaque ─────────────────────────────────────────
  _renderAttackButtons() {
    const container = document.getElementById('army-attack-section');
    if (!container) return;
    const count = this._army.length;
    container.innerHTML = AI_NAMES.map((name, i) => `
      <button class="btn-attack-ai hud-btn${count === 0 ? ' disabled' : ''}"
              data-ai-id="${i}"
              ${count === 0 ? 'disabled' : ''}
              style="width:100%;text-align:left">
        ⚔️ Attaquer ${name}
        ${count > 0 ? `<span style="float:right;color:var(--text-muted);font-size:10px">${count} unité${count > 1 ? 's' : ''}</span>` : ''}
      </button>`).join('');

    container.querySelectorAll('.btn-attack-ai:not([disabled])').forEach(btn => {
      btn.addEventListener('click', () => {
        const aiId = parseInt(btn.dataset.aiId);
        eventBus.emit('army:attack', { aiId });
        this.close();
      });
    });
  }
}
