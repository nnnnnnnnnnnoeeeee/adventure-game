/**
 * TechTree — Interface SVG interactive de l'arbre de recherche
 */
import { TECHNOLOGIES, TECH_LIST } from '../data/technologies.js';
import { eventBus } from '../engine/EventBus.js';

const NODE_W = 110;
const NODE_H = 50;

export class TechTree {
  constructor(researchSystem) {
    this.research = researchSystem;
    this.panel = document.getElementById('tech-panel');
    this.svg = document.getElementById('tech-svg');
    this.pointsEl = document.getElementById('tech-points');
    this.activeEl = document.getElementById('tech-active');

    this._unsubs = [];
    document.getElementById('btn-tech').addEventListener('click', () => this.toggle());
    document.querySelector('.close-btn[data-panel="tech-panel"]')?.addEventListener('click', () => this.close());
  }

  toggle() {
    if (this.panel.classList.contains('hidden')) this.open();
    else this.close();
  }

  open() {
    this.panel.classList.remove('hidden');
    eventBus.removeGroup(this._unsubs);
    this._unsubs.push(eventBus.on('research:completed', () => this.render()));
    this._unsubs.push(eventBus.on('research:started',   () => this.render()));
    this.render();
    eventBus.emit('panel:opened', { id: 'tech-panel' });
  }

  close() {
    this.panel.classList.add('hidden');
    eventBus.removeGroup(this._unsubs);
  }

  render() {
    const res = this.research;
    if (this.pointsEl) this.pointsEl.textContent = Math.floor(res.points);

    if (this.activeEl) {
      if (res.currentResearch) {
        const tech = TECHNOLOGIES[res.currentResearch];
        this.activeEl.textContent = `${tech.name} (${res.getProgressPercent()}%)`;
      } else {
        this.activeEl.textContent = 'Aucune';
      }
    }

    if (!this.svg) return;

    // Calcul des dimensions
    const maxX = Math.max(...TECH_LIST.map(t => t.svgPos.x)) + NODE_W + 40;
    const maxY = Math.max(...TECH_LIST.map(t => t.svgPos.y)) + NODE_H + 40;
    this.svg.setAttribute('viewBox', `0 0 ${maxX} ${maxY}`);
    this.svg.setAttribute('width', maxX);
    this.svg.setAttribute('height', maxY);
    this.svg.innerHTML = '';

    // Dessiner les lignes de dépendance
    for (const tech of TECH_LIST) {
      for (const reqId of tech.requires) {
        const req = TECHNOLOGIES[reqId];
        if (!req) continue;
        const x1 = req.svgPos.x + NODE_W / 2;
        const y1 = req.svgPos.y + NODE_H / 2;
        const x2 = tech.svgPos.x + NODE_W / 2;
        const y2 = tech.svgPos.y + NODE_H / 2;

        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', x1); line.setAttribute('y1', y1);
        line.setAttribute('x2', x2); line.setAttribute('y2', y2);
        line.setAttribute('stroke', res.isTechDone(reqId) ? '#E8B84B' : '#30363D');
        line.setAttribute('stroke-width', '1.5');
        line.setAttribute('stroke-dasharray', res.isTechDone(reqId) ? 'none' : '4,3');
        this.svg.appendChild(line);
      }
    }

    // Dessiner les noeuds
    for (const tech of TECH_LIST) {
      const isDone       = res.isTechDone(tech.id);
      const isActive     = res.currentResearch === tech.id;
      const isAvailable  = res.isAvailable(tech.id);
      const progressPct  = isActive ? res.getProgressPercent() : 0;

      let statusClass = 'locked';
      if (isDone)      statusClass = 'done';
      else if (isActive) statusClass = 'researching';
      else if (isAvailable) statusClass = 'available';

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', `tech-node ${statusClass}`);
      g.setAttribute('transform', `translate(${tech.svgPos.x},${tech.svgPos.y})`);

      // Rectangle fond
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('width', NODE_W);
      rect.setAttribute('height', NODE_H);
      rect.setAttribute('rx', '6');
      g.appendChild(rect);

      // Barre de progression
      if (isActive && progressPct > 0) {
        const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        bar.setAttribute('x', '2');
        bar.setAttribute('y', NODE_H - 6);
        bar.setAttribute('width', Math.floor((NODE_W - 4) * progressPct / 100));
        bar.setAttribute('height', '4');
        bar.setAttribute('rx', '2');
        bar.setAttribute('fill', '#388BFD');
        g.appendChild(bar);
      }

      // Texte nom
      const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      text.setAttribute('x', NODE_W / 2);
      text.setAttribute('y', 20);
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('fill', isDone ? '#E8B84B' : isAvailable ? '#E6EDF3' : '#8B949E');
      text.setAttribute('font-family', 'Cinzel, serif');
      text.setAttribute('font-size', '10');
      text.setAttribute('font-weight', isDone ? '600' : '400');
      text.textContent = tech.name;
      g.appendChild(text);

      // Coût
      const costText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      costText.setAttribute('x', NODE_W / 2);
      costText.setAttribute('y', 34);
      costText.setAttribute('text-anchor', 'middle');
      costText.setAttribute('fill', '#8B949E');
      costText.setAttribute('font-family', 'JetBrains Mono, monospace');
      costText.setAttribute('font-size', '9');
      costText.textContent = isDone ? '✓ Acquis' : `${tech.cost} pts`;
      g.appendChild(costText);

      // Icône statut
      if (isDone) {
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        icon.setAttribute('x', NODE_W - 8);
        icon.setAttribute('y', 14);
        icon.setAttribute('text-anchor', 'middle');
        icon.setAttribute('fill', '#E8B84B');
        icon.setAttribute('font-size', '10');
        icon.textContent = '★';
        g.appendChild(icon);
      }

      // Interactivité
      if (isAvailable && !isDone && !isActive) {
        g.style.cursor = 'pointer';
        g.addEventListener('click', () => {
          this.research.startResearch(tech.id);
          this.render();
        });

        // Tooltip
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = `${tech.name}: ${tech.description} (${tech.cost} pts)`;
        g.appendChild(title);
      } else if (isActive) {
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        title.textContent = `En cours... ${progressPct}%`;
        g.appendChild(title);
      } else if (!isDone) {
        g.style.cursor = 'not-allowed';
        const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        const missing = tech.requires.filter(r => !res.isTechDone(r)).join(', ');
        title.textContent = `Requis : ${missing || 'Ère supérieure'}`;
        g.appendChild(title);
      }

      this.svg.appendChild(g);
    }
  }
}
