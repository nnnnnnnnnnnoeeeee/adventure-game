/**
 * Modal — Fenêtres modales génériques
 */
export class Modal {
  constructor() {
    this.overlay  = document.getElementById('modal-overlay');
    this.titleEl  = document.getElementById('modal-title');
    this.bodyEl   = document.getElementById('modal-body');
    this.footerEl = document.getElementById('modal-footer');
    this.closeBtn = document.getElementById('modal-close');
    this._onClose = null;

    this.closeBtn.addEventListener('click', () => this.close());
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
  }

  open({ title, body, buttons = [], onClose }) {
    this.titleEl.textContent = title || '';
    this.bodyEl.innerHTML = typeof body === 'string' ? body : '';
    if (body instanceof HTMLElement) {
      this.bodyEl.innerHTML = '';
      this.bodyEl.appendChild(body);
    }

    this.footerEl.innerHTML = '';
    for (const btn of buttons) {
      const el = document.createElement('button');
      el.className = `modal-btn ${btn.class || 'secondary'}`;
      el.textContent = btn.label;
      el.addEventListener('click', () => {
        if (btn.action) btn.action();
        if (btn.close !== false) this.close();
      });
      this.footerEl.appendChild(el);
    }

    this._onClose = onClose || null;
    this.overlay.classList.remove('hidden');
  }

  close() {
    this.overlay.classList.add('hidden');
    if (this._onClose) this._onClose();
  }

  /** Dialogue de confirmation simple */
  confirm(title, message, onConfirm, onCancel) {
    this.open({
      title,
      body: `<p>${message}</p>`,
      buttons: [
        { label: 'Annuler', class: 'secondary', action: onCancel },
        { label: 'Confirmer', class: 'primary', action: onConfirm },
      ],
    });
  }

  /** Modale de victoire */
  showVictory(turn, population, age) {
    this.open({
      title: '🏆 VICTOIRE — ÆTHER EMPIRE',
      body: `
        <div style="text-align:center;">
          <p style="font-size:18px; color:#E8B84B; margin-bottom:16px;">
            Vous avez bâti une civilisation légendaire !
          </p>
          <div class="info-row"><span class="label">Ère atteinte</span><span class="value">${age}</span></div>
          <div class="info-row"><span class="label">Population</span><span class="value">${population}</span></div>
          <div class="info-row"><span class="label">Tours joués</span><span class="value">${turn}</span></div>
        </div>
      `,
      buttons: [
        { label: 'Continuer à jouer', class: 'secondary', close: true },
        { label: 'Nouvelle partie', class: 'primary', action: () => location.reload() },
      ],
    });
  }

  /** Modale de défaite */
  showDefeat(reason) {
    this.open({
      title: '💔 DÉFAITE',
      body: `<p style="text-align:center; color:#F85149;">${reason}</p>`,
      buttons: [
        { label: 'Nouvelle partie', class: 'primary', action: () => location.reload() },
      ],
    });
  }

  /** Modale de configuration de nouvelle partie */
  showNewGameSetup(onStart) {
    const body = document.createElement('div');
    body.innerHTML = `
      <div class="setup-grid">
        <div class="setup-section">
          <h3 class="setup-title">🌍 Taille de la carte</h3>
          <div class="setup-cards" id="setup-mapsize">
            <div class="setup-card" data-value="small"><span class="card-icon">🗺️</span><span class="card-name">Petite</span><span class="card-desc">50 × 50</span></div>
            <div class="setup-card active" data-value="medium"><span class="card-icon">🌏</span><span class="card-name">Moyenne</span><span class="card-desc">70 × 70</span></div>
            <div class="setup-card" data-value="large"><span class="card-icon">🌐</span><span class="card-name">Grande</span><span class="card-desc">100 × 100</span></div>
          </div>
        </div>
        <div class="setup-section">
          <h3 class="setup-title">👥 Adversaires</h3>
          <div class="setup-cards" id="setup-opponents">
            <div class="setup-card" data-value="1"><span class="card-icon">🤺</span><span class="card-name">1</span><span class="card-desc">Solo</span></div>
            <div class="setup-card active" data-value="2"><span class="card-icon">⚔️</span><span class="card-name">2</span><span class="card-desc">Duel</span></div>
            <div class="setup-card" data-value="3"><span class="card-icon">🌋</span><span class="card-name">3</span><span class="card-desc">Mêlée</span></div>
          </div>
        </div>
        <div class="setup-section setup-section-wide">
          <h3 class="setup-title">⚙️ Difficulté</h3>
          <div class="setup-cards" id="setup-difficulty">
            <div class="setup-card" data-value="easy"><span class="card-icon">😊</span><span class="card-name">Facile</span><span class="card-desc">IA passive, peu agressive</span></div>
            <div class="setup-card active" data-value="normal"><span class="card-icon">⚔️</span><span class="card-name">Normal</span><span class="card-desc">IA équilibrée</span></div>
            <div class="setup-card" data-value="hard"><span class="card-icon">💀</span><span class="card-name">Difficile</span><span class="card-desc">IA agressive, bonus de combat</span></div>
            <div class="setup-card" data-value="very_hard"><span class="card-icon">☠️</span><span class="card-name">Très Difficile</span><span class="card-desc">IA implacable, démarre avancée</span></div>
          </div>
        </div>
        <div class="setup-section setup-section-wide">
          <h3 class="setup-title">🏛️ Civilisation</h3>
          <div class="setup-cards" id="setup-civ">
            <div class="setup-card" data-value="builder"><span class="card-icon">🏗️</span><span class="card-name">Bâtisseurs</span><span class="card-desc">Construction −15%, bois/pierre +25%</span></div>
            <div class="setup-card active" data-value="conqueror"><span class="card-icon">⚔️</span><span class="card-name">Conquérants</span><span class="card-desc">Dégâts +25%, démarre avec guerriers</span></div>
            <div class="setup-card" data-value="merchant"><span class="card-icon">💰</span><span class="card-name">Marchands</span><span class="card-desc">Or ×2, +500 or de départ</span></div>
            <div class="setup-card" data-value="scholar"><span class="card-icon">🔬</span><span class="card-name">Érudits</span><span class="card-desc">Recherche ×1.75, 2 techs gratuites</span></div>
          </div>
        </div>
      </div>
    `;

    // Card selection logic
    body.querySelectorAll('.setup-cards').forEach(group => {
      group.querySelectorAll('.setup-card').forEach(card => {
        card.addEventListener('click', () => {
          group.querySelectorAll('.setup-card').forEach(c => c.classList.remove('active'));
          card.classList.add('active');
        });
      });
    });

    this.open({
      title: '🏛️ ÆTHER EMPIRE — Nouvelle Partie',
      body,
      buttons: [
        {
          label: '▶ Commencer !',
          class: 'primary',
          close: true,
          action: () => {
            const mapSize = body.querySelector('#setup-mapsize .active')?.dataset.value || 'medium';
            const opponents = parseInt(body.querySelector('#setup-opponents .active')?.dataset.value || '2');
            const difficulty = body.querySelector('#setup-difficulty .active')?.dataset.value || 'normal';
            const civ = body.querySelector('#setup-civ .active')?.dataset.value || 'conqueror';
            onStart({ mapSize, opponents, difficulty, civ });
          },
        },
      ],
      onClose: null,
    });

    // Prevent close button from canceling setup
    this.closeBtn.style.display = 'none';
    const origClose = this._onClose;
    this._onClose = null;
    // Re-enable close btn once opened
    setTimeout(() => { this.closeBtn.style.display = ''; }, 0);
  }

  /** Modale de chargement sauvegarde */
  showLoadGame(saveInfo, onLoad, onNew) {
    this.open({
      title: '🏛️ ÆTHER EMPIRE',
      body: `
        <p>Une sauvegarde a été trouvée :</p>
        <div class="info-row"><span class="label">Date</span><span class="value">${saveInfo.date}</span></div>
        <div class="info-row"><span class="label">Tour</span><span class="value">${saveInfo.turn}</span></div>
        <div class="info-row"><span class="label">Ère</span><span class="value">${saveInfo.age}</span></div>
        <p style="margin-top:12px;">Voulez-vous reprendre cette partie ?</p>
      `,
      buttons: [
        { label: 'Nouvelle partie', class: 'secondary', action: onNew, close: false },
        { label: 'Reprendre', class: 'primary', action: onLoad },
      ],
    });
  }
}
