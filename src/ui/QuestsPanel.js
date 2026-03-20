/**
 * QuestsPanel — Affichage des quêtes et objectifs
 */
import { eventBus } from '../engine/EventBus.js';

export class QuestsPanel {
  constructor(questSystem) {
    this.quests = questSystem;
    this.panel = document.getElementById('quests-panel');
    this.listEl = document.getElementById('quests-list');

    this._unsubs = [];
    document.getElementById('btn-quests').addEventListener('click', () => this.toggle());
    document.querySelector('.close-btn[data-panel="quests-panel"]')?.addEventListener('click', () => this.close());
  }

  toggle() {
    if (this.panel.classList.contains('hidden')) this.open();
    else this.close();
  }

  open() {
    this.panel.classList.remove('hidden');
    eventBus.removeGroup(this._unsubs);
    this._unsubs.push(eventBus.on('quest:completed', () => this.render()));
    this._unsubs.push(eventBus.on('quest:updated',   () => this.render()));
    this.render();
    eventBus.emit('panel:opened', { id: 'quests-panel' });
  }

  close() {
    this.panel.classList.add('hidden');
    eventBus.removeGroup(this._unsubs);
  }

  render() {
    if (!this.listEl) return;
    const questList = this.quests.getQuestList();
    this.listEl.innerHTML = '';

    const active    = questList.filter(q => !q.completed);
    const completed = questList.filter(q => q.completed);

    if (active.length > 0) {
      const header = document.createElement('p');
      header.className = 'section-title';
      header.style.padding = '4px 0';
      header.textContent = 'Quêtes actives';
      this.listEl.appendChild(header);
      for (const q of active) this.listEl.appendChild(this._questCard(q));
    }

    if (completed.length > 0) {
      const header = document.createElement('p');
      header.className = 'section-title';
      header.style.padding = '8px 0 4px';
      header.textContent = `Complétées (${completed.length})`;
      this.listEl.appendChild(header);
      for (const q of completed) this.listEl.appendChild(this._questCard(q));
    }
  }

  _questCard(q) {
    const card = document.createElement('div');
    card.className = `quest-card${q.completed ? ' completed' : ''}`;

    const prog = q.progress || { current: 0, max: 1 };
    const pct = Math.min(100, Math.floor((prog.current / prog.max) * 100));

    const rewardStr = Object.entries(q.reward)
      .map(([k, v]) => `+${v} ${k}`)
      .join(', ');

    card.innerHTML = `
      <div class="quest-title">${q.completed ? '✅' : '📜'} ${q.title}</div>
      <div class="quest-obj">${q.objective}</div>
      ${!q.completed ? `
        <div class="quest-progress">
          <div class="quest-progress-bar" style="width:${pct}%"></div>
        </div>
        <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${prog.current} / ${prog.max}</div>
      ` : ''}
      <div class="quest-reward">🎁 Récompense : ${rewardStr}</div>
    `;

    return card;
  }
}
