/**
 * Building — Classe de base pour tous les bâtiments
 */
import { BUILDINGS } from '../data/buildings.js';
import { TILE_W, TILE_H } from '../world/IsometricGrid.js';
import { Renderer } from '../engine/Renderer.js';

export class Building {
  constructor(id, typeId, col, row) {
    this.id = id;
    this.typeId = typeId;
    this.col = col;
    this.row = row;
    this.level = 1;
    this.selected = false;
    this._pulsePhase = Math.random() * Math.PI * 2;
    this._smokeParticles = [];
  }

  get def() {
    return BUILDINGS[this.typeId];
  }

  /** Multiplicateur de production selon niveau */
  get productionMultiplier() {
    return 1 + (this.level - 1) * 0.5;
  }

  getProduction(key) {
    const base = this.def.production[key] || 0;
    return Math.floor(base * this.productionMultiplier);
  }

  canUpgrade() {
    return this.level < 3;
  }

  upgrade() {
    if (this.canUpgrade()) { this.level++; return true; }
    return false;
  }

  /** Rendu isométrique du bâtiment */
  render(ctx, grid, isSelected, time) {
    const def = this.def;
    const [sw, sh] = def.size;
    const { x, y } = grid.tileToScreen(this.col, this.row);

    const hw = TILE_W / 2;
    const hh = TILE_H / 2;

    // Base du bâtiment (empreinte isométrique)
    const bw = sw * TILE_W;
    const bh = sh * TILE_H;

    // Point haut-gauche de la zone occupée
    const baseX = x;
    const baseY = y;

    // Hauteur du bâtiment selon sa taille
    const buildingH = Math.max(20, (sw + sh) * 10 + 10);

    this._drawBuilding(ctx, def, baseX, baseY, sw, sh, hw, hh, buildingH, isSelected, time);

    // Particules fumée pour bâtiments de production
    if (def.category === 'production') {
      this._updateSmoke(time);
      this._drawSmoke(ctx, baseX + (sw - sh) * hw / 2, baseY - buildingH + 10);
    }
  }

  _drawBuilding(ctx, def, x, y, sw, sh, hw, hh, buildH, isSelected, time) {
    const color = def.color;
    const colorDark = Renderer.darken(color, 0.35);
    const colorMid  = Renderer.darken(color, 0.18);

    // Empreinte sol (footprint)
    ctx.beginPath();
    ctx.moveTo(x,              y);
    ctx.lineTo(x + sw * hw,    y + sw * hh);
    ctx.lineTo(x + (sw - sh) * hw, y + (sw + sh) * hh);
    ctx.lineTo(x - sh * hw,    y + sh * hh);
    ctx.closePath();
    ctx.fillStyle = Renderer.darken(color, 0.5);
    ctx.fill();

    // Corps principal (face avant gauche)
    ctx.beginPath();
    ctx.moveTo(x - sh * hw,           y + sh * hh);
    ctx.lineTo(x + (sw - sh) * hw,    y + (sw + sh) * hh);
    ctx.lineTo(x + (sw - sh) * hw,    y + (sw + sh) * hh - buildH);
    ctx.lineTo(x - sh * hw,           y + sh * hh - buildH);
    ctx.closePath();
    ctx.fillStyle = colorDark;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Corps principal (face avant droite)
    ctx.beginPath();
    ctx.moveTo(x + (sw - sh) * hw,    y + (sw + sh) * hh);
    ctx.lineTo(x + sw * hw,           y + sw * hh);
    ctx.lineTo(x + sw * hw,           y + sw * hh - buildH);
    ctx.lineTo(x + (sw - sh) * hw,    y + (sw + sh) * hh - buildH);
    ctx.closePath();
    ctx.fillStyle = colorMid;
    ctx.fill();
    ctx.stroke();

    // Toit (top face)
    ctx.beginPath();
    ctx.moveTo(x,              y - buildH);
    ctx.lineTo(x + sw * hw,    y + sw * hh - buildH);
    ctx.lineTo(x + (sw - sh) * hw, y + (sw + sh) * hh - buildH);
    ctx.lineTo(x - sh * hw,    y + sh * hh - buildH);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();

    // Détails spécifiques par catégorie
    this._drawDetails(ctx, def, x, y, sw, sh, hw, hh, buildH, color);

    // Halo de sélection
    if (isSelected) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.004 + this._pulsePhase);
      ctx.beginPath();
      ctx.moveTo(x,              y - buildH - 6);
      ctx.lineTo(x + sw * hw,    y + sw * hh - buildH - 6);
      ctx.lineTo(x + (sw-sh)*hw, y + (sw+sh)*hh - buildH - 6);
      ctx.lineTo(x - sh * hw,    y + sh * hh - buildH - 6);
      ctx.closePath();
      ctx.strokeStyle = `rgba(232,184,75,${0.4 + pulse * 0.6})`;
      ctx.lineWidth = 2 + pulse * 2;
      ctx.stroke();
    }

    // Badge niveau
    if (this.level > 1) {
      const lx = x + (sw - sh) * hw / 2;
      const ly = y + (sw + sh) * hh / 2 - buildH - 8;
      ctx.fillStyle = '#E8B84B';
      ctx.font = 'bold 11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Niv.${this.level}`, lx, ly);
    }
  }

  _drawDetails(ctx, def, x, y, sw, sh, hw, hh, buildH, color) {
    const cx = x + (sw - sh) * hw / 2;
    const cy = y + (sw + sh) * hh / 2 - buildH;
    const sc = (sw + sh) * 0.5; // échelle selon taille du bâtiment

    switch (def.category) {
      case 'residential': {
        // Grand toit triangulaire isométrique
        const roofH = buildH * 0.75;
        ctx.beginPath();
        ctx.moveTo(x - sh * hw, y + sh * hh - buildH);
        ctx.lineTo(cx, cy - roofH);
        ctx.lineTo(x + (sw - sh) * hw, y + (sw + sh) * hh - buildH);
        ctx.closePath();
        ctx.fillStyle = Renderer.darken(color, 0.18);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Cheminée
        const chW = 5 * sc, chH = buildH * 0.55;
        ctx.fillStyle = '#4A2A18';
        ctx.fillRect(cx + sw * hw * 0.25, cy - roofH * 0.45, chW, chH);
        ctx.fillStyle = '#2A1008';
        ctx.fillRect(cx + sw * hw * 0.25 - 2, cy - roofH * 0.45 - 4, chW + 4, 4);

        // Fenêtres illuminées
        const wW = Math.max(5, 6 * sc), wH = Math.max(6, 8 * sc);
        ctx.fillStyle = 'rgba(255,235,140,0.92)';
        ctx.fillRect(cx - wW * 1.6, cy + buildH * 0.12, wW, wH);
        if (sw > 1 || sh > 1) {
          ctx.fillRect(cx + wW * 0.6, cy + buildH * 0.12, wW, wH);
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.lineWidth = 0.8;
        ctx.strokeRect(cx - wW * 1.6, cy + buildH * 0.12, wW, wH);
        // Croix de fenêtre
        ctx.beginPath();
        ctx.moveTo(cx - wW * 1.6 + wW / 2, cy + buildH * 0.12);
        ctx.lineTo(cx - wW * 1.6 + wW / 2, cy + buildH * 0.12 + wH);
        ctx.moveTo(cx - wW * 1.6, cy + buildH * 0.12 + wH / 2);
        ctx.lineTo(cx - wW * 1.6 + wW, cy + buildH * 0.12 + wH / 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.stroke();
        break;
      }

      case 'production': {
        // Cheminée haute et large
        const chiW = Math.max(8, 9 * sc);
        const chiH = buildH * 0.85;
        const chiX = cx + sw * hw * 0.18;
        ctx.fillStyle = '#3A3A3A';
        ctx.fillRect(chiX, cy - chiH * 0.55, chiW, chiH * 0.6);
        // Chapeau de cheminée
        ctx.fillStyle = '#222';
        ctx.fillRect(chiX - 3, cy - chiH * 0.55 - 5, chiW + 6, 6);

        // Fenêtre de production (hublot)
        ctx.beginPath();
        ctx.arc(cx - sw * hw * 0.25, cy + buildH * 0.28, 5 * sc, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,160,50,0.85)';
        ctx.fill();
        ctx.strokeStyle = '#555';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Détails du bâtiment spécifique (ferme vs scierie vs carrière)
        if (def.id === 'farm_basic' || def.id === 'farm_advanced' || def.id === 'granary') {
          // Rangées de culture sur le toit
          ctx.strokeStyle = 'rgba(100,160,40,0.65)';
          ctx.lineWidth = 2;
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.moveTo(cx + i * 10 - 5, cy + 4);
            ctx.lineTo(cx + i * 10 + 5, cy + 4);
            ctx.stroke();
          }
        }
        break;
      }

      case 'military': {
        // Créneaux proportionnels et visibles
        const merlonW = Math.max(6, 7 * sc);
        const merlonH = buildH * 0.48;
        const merlonGap = Math.max(4, 5 * sc);
        const totalW = sw * hw * 1.55;
        let mx = cx - totalW / 2;
        while (mx < cx + totalW / 2 - merlonW * 0.5) {
          ctx.fillStyle = Renderer.darken(color, 0.28);
          ctx.fillRect(mx, cy - merlonH, merlonW, merlonH);
          ctx.strokeStyle = 'rgba(0,0,0,0.4)';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(mx, cy - merlonH, merlonW, merlonH);
          mx += merlonW + merlonGap;
        }

        // Mât + drapeau
        const flagX = cx - sw * hw * 0.1;
        ctx.fillStyle = '#888';
        ctx.fillRect(flagX - 1, cy - buildH * 1.15, 2, buildH * 0.8);
        ctx.beginPath();
        ctx.moveTo(flagX + 1, cy - buildH * 1.15);
        ctx.lineTo(flagX + 1 + 16 * sc, cy - buildH * 0.95);
        ctx.lineTo(flagX + 1, cy - buildH * 0.75);
        ctx.closePath();
        ctx.fillStyle = '#D03030';
        ctx.fill();
        // Croix sur le drapeau
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(flagX + 1 + 4 * sc, cy - buildH * 1.15);
        ctx.lineTo(flagX + 1 + 4 * sc, cy - buildH * 0.75);
        ctx.stroke();
        break;
      }

      case 'special': {
        // Colonne(s) + dôme imposant
        const drumW = sw * hw * 0.65;
        const drumH = buildH * 0.45;

        // Colonnes
        const numCols = sw > 1 ? 4 : 2;
        for (let i = 0; i < numCols; i++) {
          const colX = cx - drumW * 0.5 + (drumW / (numCols - 1)) * i;
          ctx.fillStyle = Renderer.lighten(color, 0.15);
          ctx.fillRect(colX - 3, cy - drumH, 6, drumH);
          // Chapiteau
          ctx.fillStyle = Renderer.lighten(color, 0.25);
          ctx.fillRect(colX - 5, cy - drumH - 3, 10, 3);
        }

        // Dôme
        ctx.beginPath();
        ctx.arc(cx, cy - drumH, drumW * 0.52, Math.PI, 0);
        ctx.fillStyle = Renderer.lighten(color, 0.38);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Reflet sur le dôme
        ctx.beginPath();
        ctx.arc(cx - drumW * 0.18, cy - drumH - drumW * 0.22, drumW * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fill();

        // Flèche/croix au sommet
        const spireY = cy - drumH - drumW * 0.52;
        ctx.fillStyle = '#E8B84B';
        ctx.fillRect(cx - 1.5, spireY - 14, 3, 14);
        ctx.fillRect(cx - 7, spireY - 10, 14, 3);

        // Feu de camp (pour campfire)
        if (def.id === 'campfire') {
          const fireTime = performance.now() * 0.003;
          ctx.beginPath();
          ctx.arc(cx, cy + buildH * 0.3, 5 + Math.sin(fireTime) * 2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255,${120 + Math.floor(Math.sin(fireTime * 1.5) * 30)},20,0.85)`;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(cx, cy + buildH * 0.2, 3 + Math.sin(fireTime * 1.2) * 1, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,220,60,0.9)';
          ctx.fill();
        }
        break;
      }
    }
  }

  _updateSmoke(time) {
    // Ajouter particules
    if (Math.random() < 0.08) {
      this._smokeParticles.push({
        x: (Math.random() - 0.5) * 4,
        y: 0,
        vx: (Math.random() - 0.5) * 0.3,
        vy: -0.6 - Math.random() * 0.4,
        life: 1,
        size: 3 + Math.random() * 4,
      });
    }
    // Mettre à jour
    this._smokeParticles = this._smokeParticles.filter(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.015;
      p.size += 0.1;
      return p.life > 0;
    });
  }

  _drawSmoke(ctx, cx, cy) {
    for (const p of this._smokeParticles) {
      ctx.beginPath();
      ctx.arc(cx + p.x, cy + p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(180,180,180,${p.life * 0.4})`;
      ctx.fill();
    }
  }

  serialize() {
    return {
      id: this.id,
      typeId: this.typeId,
      col: this.col,
      row: this.row,
      level: this.level,
    };
  }

  static deserialize(data) {
    const b = new Building(data.id, data.typeId, data.col, data.row);
    b.level = data.level || 1;
    return b;
  }
}
