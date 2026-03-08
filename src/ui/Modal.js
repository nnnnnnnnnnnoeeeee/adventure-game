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
        { label: 'Nouvelle partie', class: 'secondary', action: onNew },
        { label: 'Reprendre', class: 'primary', action: onLoad },
      ],
    });
  }
}
