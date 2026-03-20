/**
 * DiplomacyPanel — Interface de diplomatie
 */
import { eventBus } from '../engine/EventBus.js';

const STATE_COLORS = {
  neutral: '#8B949E',
  peace:   '#3FB950',
  war:     '#F85149',
  trade:   '#E8B84B',
  alliance: '#D4C0FF'
};
const STATE_LABELS = {
  neutral: '⬜ Neutre',
  peace:   '🕊️ Paix',
  war:     '⚔️ Guerre',
  trade:   '💱 Commerce',
  alliance: '💠 Alliance'
};

export class DiplomacyPanel {
  constructor(diplomacy, resources, mapUnits) {
    this.diplomacy = diplomacy;
    this.resources = resources;
    this.mapUnits = mapUnits;
    this.el = document.getElementById('diplomacy-panel');

    document.querySelector('#diplomacy-panel .close-btn')
      ?.addEventListener('click', () => this.close());

    this._unsubs = [];
  }

  open(aiPlayers) {
    this._aiPlayers = aiPlayers;
    this.el?.classList.remove('hidden');
    
    // Cleanup old and start new listeners
    eventBus.removeGroup(this._unsubs);
    this._unsubs.push(eventBus.on('diplomacy:war',      () => this.render()));
    this._unsubs.push(eventBus.on('diplomacy:accepted', () => this.render()));
    this._unsubs.push(eventBus.on('diplomacy:rejected', () => this.render()));
    this._unsubs.push(eventBus.on('diplomacy:alliance', () => this.render()));

    eventBus.emit('panel:opened', { id: 'diplomacy-panel' });
    this.render();
  }

  close() { 
    this.el?.classList.add('hidden'); 
    eventBus.removeGroup(this._unsubs);
  }

  render() {
    const container = document.getElementById('diplomacy-content');
    if (!container || !this._aiPlayers) return;

    container.innerHTML = this._aiPlayers.map(ai => {
      const rel = this.diplomacy.getRelation(ai.id);
      const stateColor = STATE_COLORS[rel.state] ?? '#888';
      const stateLabel = STATE_LABELS[rel.state] ?? rel.state;
      const score = Math.floor(rel.score ?? 50);
      const barColor = score >= 80 ? '#D4C0FF' : score >= 60 ? '#3FB950' : score >= 30 ? '#E8B84B' : '#F85149';
      const isAtWar = rel.state === 'war';
      const canAlly = score >= 90 && rel.state !== 'alliance';

      return `
        <div class="diplo-card">
          <div class="diplo-header">
            <span class="diplo-name">${ai.name} ${ai.civ ? `(${ai.civ.emoji})` : ''}</span>
            <span class="diplo-state" style="color:${stateColor}">${stateLabel}</span>
          </div>
          <div class="diplo-score-row">
            <span class="diplo-score-label">Relation</span>
            <div class="diplo-score-track">
              <div class="diplo-score-fill" style="width:${score}%;background:${barColor}"></div>
            </div>
            <span class="diplo-score-val">${score}/100</span>
          </div>
          <div class="diplo-actions">
            ${isAtWar
              ? `<button class="hud-btn btn-diplo-peace" data-ai="${ai.id}">🕊️ Paix</button>`
              : `
                <button class="hud-btn btn-diplo-gift" data-ai="${ai.id}" data-type="gold">💰 Or</button>
                <button class="hud-btn btn-diplo-gift" data-ai="${ai.id}" data-type="iron">⚙️ Fer</button>
                ${canAlly ? `<button class="hud-btn btn-diplo-alliance" data-ai="${ai.id}" style="border-color:var(--accent)">💠 ALLIANCE</button>` : ''}
              `
            }
            ${rel.state !== 'alliance' ? `<button class="hud-btn btn-diplo-threaten" data-ai="${ai.id}" style="color:var(--danger)">👺 Menacer</button>` : ''}
          </div>
          ${rel.peaceTurns > 0 ? `<p class="diplo-hint">⏳ Trêve forcée : ${rel.peaceTurns} tours</p>` : ''}
        </div>`;
    }).join('');

    container.querySelectorAll('.btn-diplo-peace').forEach(btn => {
      btn.addEventListener('click', () => {
        const aiId = parseInt(btn.dataset.ai);
        this.diplomacy.proposePeace(aiId);
        this.render();
      });
    });

    container.querySelectorAll('.btn-diplo-threaten').forEach(btn => {
      btn.addEventListener('click', () => {
        const aiId = parseInt(btn.dataset.ai);
        const playerArmy = this.mapUnits.units.filter(u => u.owner === 'player').length;
        const aiArmy = this.mapUnits.units.filter(u => u.owner === `ai_${aiId}`).length;
        this.diplomacy.threaten(aiId, playerArmy, aiArmy);
        this.render();
      });
    });

    container.querySelectorAll('.btn-diplo-alliance').forEach(btn => {
        btn.addEventListener('click', () => {
          const aiId = parseInt(btn.dataset.ai);
          this.diplomacy.formAlliance(aiId);
          this.render();
        });
      });

    container.querySelectorAll('.btn-diplo-gift').forEach(btn => {
      btn.addEventListener('click', () => {
        const aiId = parseInt(btn.dataset.ai);
        const type = btn.dataset.type;
        const snap = this.resources.getSnapshot();
        const amount = type === 'gold' ? 50 : 30;
        
        if ((snap?.[type]?.amount ?? 0) < amount) {
          eventBus.emit('notification', { message: `❌ Pas assez de ${type} !`, type: 'danger' });
          return;
        }
        
        this.resources.spend({ [type]: amount });
        this.diplomacy.sendTribute(aiId, { [type]: amount });
        this.render();
      });
    });
  }
}
