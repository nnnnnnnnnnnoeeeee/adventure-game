/**
 * CombatUI — Interface du combat tactique RPG
 *
 * Structure visuelle :
 *   [Timeline des unités — 60px en haut]
 *   [Canvas de combat — flex 1]
 *   [Barre du bas — 140px]
 *     ├─ Panneau unité active (portrait + HP + PA + PM)
 *     ├─ Barre de sorts (3 sorts cliquables)
 *     └─ Contrôles (statut, fin de tour, retraite)
 */
import { eventBus } from '../engine/EventBus.js';
import { SPELLS, ELEMENT_COLORS, ELEMENT_LABELS } from '../systems/SpellSystem.js';

export class CombatUI {
  constructor(combatSystem) {
    this.combat = combatSystem;

    this.overlay      = document.getElementById('combat-ui');
    this.canvas       = document.getElementById('combat-canvas');
    this.statusEl     = document.getElementById('combat-status');
    this.timelineEl   = document.getElementById('combat-timeline');
    this.portraitEl   = document.getElementById('active-unit-portrait');
    this.hpBarEl      = document.getElementById('active-hp-bar');
    this.hpTextEl     = document.getElementById('active-hp-text');
    this.apBubblesEl  = document.getElementById('active-ap-bubbles');
    this.mpBubblesEl  = document.getElementById('active-mp-bubbles');
    this.spellsBarEl  = document.getElementById('combat-spells-bar');
    this.logEl        = document.getElementById('combat-log');

    document.getElementById('btn-start-combat')?.addEventListener('click', () => {
      if (this.combat.phase === 'placement') {
        // Auto-place remaining units
        while (this.combat._unplacedUnits.length > 0) {
          for (let c = 0; c < 3; c++) {
            for (let r = 0; r < 6; r++) {
              if (this.combat._unplacedUnits.length === 0) break;
              const occ = this.combat.playerUnits.find(u => u.combatCol === c && u.combatRow === r);
              if (!occ) { this.combat.placeUnit(c, r); break; }
            }
          }
        }
      }
    });
    document.getElementById('btn-end-turn-combat')?.addEventListener('click', () => {
      this.combat.endCurrentUnitTurn();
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
          this.combat.handleCombatClick(col, row);
        }
      });
      this.canvas.addEventListener('mousemove', (e) => {
        const rect = this.canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const { col, row } = this.combat.screenToCell(x, y, this.canvas.width, this.canvas.height);
        this.combat.handleCombatHover(col, row);
      });
      this.canvas.addEventListener('mouseleave', () => {
        this.combat.handleCombatHover(-1, -1);
      });
    }

    eventBus.on('combat:updated',      (data) => this._refresh(data));
    eventBus.on('combat:statusChange', ({ status }) => {
      if (this.statusEl) this.statusEl.textContent = status;
    });
    eventBus.on('combat:victory', () => setTimeout(() => this.hide(), 2500));
    eventBus.on('combat:defeat',  () => setTimeout(() => this.hide(), 2500));
    eventBus.on('combat:retreat', () => this.hide());
    eventBus.on('combat:placement', ({ unplaced }) => this._showPlacementUI(unplaced));
    eventBus.on('combat:placementDone', () => this._hidePlacementUI());
    eventBus.on('combat:log', ({ message, type }) => this._addLog(message, type));
  }

  show() {
    if (this.logEl) this.logEl.innerHTML = '';
    this.overlay.classList.remove('hidden');
    this._resizeCanvas();
    window.addEventListener('resize', this._onResize);
  }

  hide() {
    this.overlay.classList.add('hidden');
    window.removeEventListener('resize', this._onResize);
  }

  _onResize = () => this._resizeCanvas();

  _resizeCanvas() {
    if (!this.canvas) return;
    // 60px timeline + 140px bottom bar
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight - 200;
  }

  // ── Rafraîchissement global ───────────────────────────────
  _refresh({ timeline, currentIndex, activeUnit, selectedSpell }) {
    this._renderTimeline(timeline, currentIndex);
    this._renderActiveUnitPanel(activeUnit);
    this._renderSpellBar(activeUnit, selectedSpell);
  }

  // ── Timeline ──────────────────────────────────────────────
  _renderTimeline(timeline, currentIndex) {
    if (!this.timelineEl || !timeline) return;
    this.timelineEl.innerHTML = timeline.map((unit, i) => {
      const isActive   = i === currentIndex;
      const hpPct      = Math.floor(unit.hpPercent * 100);
      const hpColor    = hpPct > 50 ? '#3FB950' : hpPct > 25 ? '#E8B84B' : '#F85149';
      const ownerColor = unit.owner === 'player' ? '#3FB950' : '#F85149';
      const elemColor  = ELEMENT_COLORS[unit.element] ?? '#888';
      return `
        <div class="timeline-chip${isActive ? ' active' : ''}"
             style="border-color:${isActive ? '#E8B84B' : 'transparent'};outline:2px solid ${ownerColor};"
             title="${unit.name} — ${ELEMENT_LABELS[unit.element] ?? unit.element}">
          <span style="font-size:16px;line-height:1">${unit.emoji}</span>
          <div style="width:32px;height:3px;background:#1a2a1a;border-radius:2px;margin-top:2px">
            <div style="width:${hpPct}%;height:100%;background:${hpColor};border-radius:2px"></div>
          </div>
          <div style="width:6px;height:6px;border-radius:50%;background:${elemColor};margin-top:2px"></div>
        </div>`;
    }).join('');
  }

  // ── Panneau unité active ───────────────────────────────────
  _renderActiveUnitPanel(unit) {
    if (!unit) {
      if (this.portraitEl)  this.portraitEl.innerHTML  = '';
      if (this.spellsBarEl) this.spellsBarEl.innerHTML = '';
      return;
    }

    // Portrait
    if (this.portraitEl) {
      const ownerColor = unit.owner === 'player' ? '#3FB950' : '#F85149';
      const elemColor  = ELEMENT_COLORS[unit.element] ?? '#888';
      const elemLabel  = ELEMENT_LABELS[unit.element] ?? unit.element;
      this.portraitEl.innerHTML = `
        <div style="font-size:30px;text-align:center;line-height:1">${unit.emoji}</div>
        <div style="font-size:10px;text-align:center;color:${ownerColor};font-family:'Cinzel',serif;margin-top:2px">${unit.name}</div>
        <div style="font-size:9px;text-align:center;color:${elemColor};font-family:'JetBrains Mono',monospace">⬡ ${elemLabel}</div>
      `;
    }

    // Barre HP
    if (this.hpBarEl) {
      const pct = unit.hpPercent * 100;
      this.hpBarEl.style.width      = `${pct}%`;
      this.hpBarEl.style.background = pct > 50 ? '#3FB950' : pct > 25 ? '#E8B84B' : '#F85149';
    }
    if (this.hpTextEl) {
      this.hpTextEl.textContent = `${unit.hp}/${unit.maxHp}`;
    }

    // Bulles PA (bleu)
    if (this.apBubblesEl) {
      this.apBubblesEl.innerHTML = Array.from({ length: unit.maxAp }, (_, i) =>
        `<div class="ap-bubble${i < unit.apLeft ? ' filled' : ''}"></div>`
      ).join('');
    }

    // Bulles PM (vert)
    if (this.mpBubblesEl) {
      this.mpBubblesEl.innerHTML = Array.from({ length: unit.maxMp }, (_, i) =>
        `<div class="mp-bubble${i < unit.mpLeft ? ' filled' : ''}"></div>`
      ).join('');
    }
  }

  // ── Phase de placement ────────────────────────────────────────
  _showPlacementUI(unplaced) {
    if (!this.statusEl) return;
    if (unplaced.length === 0) {
      this.statusEl.textContent = '✅ Toutes les unités placées — cliquez "Commencer" !';
      // Show start button
      const startBtn = document.getElementById('btn-start-combat');
      if (startBtn) startBtn.style.display = 'inline-block';
      return;
    }
    const next = unplaced[0];
    this.statusEl.innerHTML = `
      <span style="color:var(--gold)">📍 Phase de placement</span>
      — Placez <strong>${next.emoji} ${next.name}</strong> dans la zone verte (colonnes 0-2).
      Encore <strong>${unplaced.length}</strong> unité${unplaced.length > 1 ? 's' : ''} à placer.
    `;
    const startBtn = document.getElementById('btn-start-combat');
    if (startBtn) startBtn.style.display = 'none';
    // Render the placement list in spell bar
    if (this.spellsBarEl) {
      this.spellsBarEl.innerHTML = unplaced.map(u => `
        <div class="spell-btn" style="opacity:${u === unplaced[0] ? '1' : '0.5'}">
          <span class="spell-icon">${u.emoji}</span>
          <span class="spell-name">${u.name}</span>
          <span class="spell-cost" style="color:#888">${u === unplaced[0] ? '← Prochain' : ''}</span>
        </div>`).join('');
    }
  }

  _hidePlacementUI() {
    const startBtn = document.getElementById('btn-start-combat');
    if (startBtn) startBtn.style.display = 'none';
  }

  // ── Barre de sorts ────────────────────────────────────────
  _renderSpellBar(unit, selectedSpell) {
    if (!this.spellsBarEl) return;
    if (!unit || unit.owner !== 'player') {
      this.spellsBarEl.innerHTML = '<span style="color:var(--text-muted);font-size:12px;align-self:center">— Tour ennemi —</span>';
      return;
    }

    this.spellsBarEl.innerHTML = unit.spells.map(spellId => {
      const spell    = SPELLS[spellId];
      if (!spell) return '';
      const canCast   = unit.apLeft >= spell.apCost;
      const isSelected = selectedSpell?.id === spellId;
      const elemColor = ELEMENT_COLORS[spell.element] ?? '#888';
      const dmgStr  = spell.baseDamage ? `Dégâts: ${spell.baseDamage}` : '';
      const healStr = spell.healAmount ? `Soin: +${spell.healAmount} PV` : '';
      const elemStr = ELEMENT_LABELS[spell.element] ?? spell.element;
      const statusStr = spell.statusEffect ? `Effet: ${spell.statusEffect} (${spell.statusDuration ?? 1} tours)` : '';
      const targetStr = spell.targetType === 'ally' ? 'Cible: Allié' : 'Cible: Ennemi';
      const tooltipLines = [
        spell.name,
        spell.description,
        `${rangeStr} • AoE: ${spell.aoe}`,
        `Élément: ${elemStr}`,
        targetStr,
        dmgStr,
        healStr,
        statusStr
      ].filter(Boolean);

      return `
        <button class="spell-btn${isSelected ? ' selected' : ''}"
                data-spell="${spellId}"
                style="border-color:${isSelected ? '#E8B84B' : elemColor};opacity:${canCast ? 1 : 0.4}"
                ${canCast ? '' : 'disabled'}
                title="${tooltipLines.join('\n')}">
          <span class="spell-icon">${spell.icon}</span>
          <span class="spell-name">${spell.name}</span>
          <span class="spell-cost" style="color:${elemColor}">${spell.apCost} PA</span>
        </button>`;
    }).join('');

    // Événements clic sur les sorts
    this.spellsBarEl.querySelectorAll('.spell-btn:not([disabled])').forEach(btn => {
      btn.addEventListener('click', () => {
        const spell = SPELLS[btn.dataset.spell];
        if (spell) this.combat.selectSpell(spell);
      });
    });
  }

  // ── Journal de combat ─────────────────────────────────────
  _addLog(message, type = '') {
    if (!this.logEl) return;
    const div = document.createElement('div');
    div.className = `log-entry ${type}`;
    div.textContent = message;
    this.logEl.appendChild(div);
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }
}
