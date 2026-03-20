/**
 * Renderer — Canvas 2D, gestion des couches de rendu
 */
export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.time = 0;
    this._resize();
    window.addEventListener('resize', this._resize.bind(this));
  }

  _resize() {
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight - 80; // HUD height
    this.width  = this.canvas.width;
    this.height = this.canvas.height;
  }

  clear() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.fillStyle = '#0D1117';
    this.ctx.fillRect(0, 0, this.width, this.height);
  }

  /** Dessine un losange isométrique (face top) */
  drawIsoTile(ctx, sx, sy, w, h, fillColor, strokeColor) {
    ctx.beginPath();
    ctx.moveTo(sx,         sy);
    ctx.lineTo(sx + w / 2, sy + h / 2);
    ctx.lineTo(sx,         sy + h);
    ctx.lineTo(sx - w / 2, sy + h / 2);
    ctx.closePath();
    if (fillColor) {
      ctx.fillStyle = fillColor;
      ctx.fill();
    }
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }
  }

  /** Losange avec côtés gauche/droite pour effet 3D */
  drawIso3DTile(ctx, sx, sy, w, h, depth, topColor, leftColor, rightColor) {
    // Face top
    ctx.beginPath();
    ctx.moveTo(sx,         sy);
    ctx.lineTo(sx + w / 2, sy + h / 2);
    ctx.lineTo(sx,         sy + h);
    ctx.lineTo(sx - w / 2, sy + h / 2);
    ctx.closePath();
    ctx.fillStyle = topColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 0.5;
    ctx.stroke();

    if (depth > 0) {
      // Face gauche
      ctx.beginPath();
      ctx.moveTo(sx - w / 2, sy + h / 2);
      ctx.lineTo(sx,         sy + h);
      ctx.lineTo(sx,         sy + h + depth);
      ctx.lineTo(sx - w / 2, sy + h / 2 + depth);
      ctx.closePath();
      ctx.fillStyle = leftColor;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.stroke();

      // Face droite
      ctx.beginPath();
      ctx.moveTo(sx,         sy + h);
      ctx.lineTo(sx + w / 2, sy + h / 2);
      ctx.lineTo(sx + w / 2, sy + h / 2 + depth);
      ctx.lineTo(sx,         sy + h + depth);
      ctx.closePath();
      ctx.fillStyle = rightColor;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)';
      ctx.stroke();
    }
  }

  /** Utilitaire : assombrir une couleur hex */
  static darken(hexColor, factor) {
    const r = parseInt(hexColor.slice(1, 3), 16);
    const g = parseInt(hexColor.slice(3, 5), 16);
    const b = parseInt(hexColor.slice(5, 7), 16);
    const d = 1 - factor;
    return `rgb(${Math.floor(r * d)},${Math.floor(g * d)},${Math.floor(b * d)})`;
  }

  /** Utilitaire : éclaircir une couleur */
  static lighten(hexColor, factor) {
    const r = parseInt(hexColor.slice(1, 3), 16);
    const g = parseInt(hexColor.slice(3, 5), 16);
    const b = parseInt(hexColor.slice(5, 7), 16);
    return `rgb(${Math.min(255, Math.floor(r + (255 - r) * factor))},${Math.min(255, Math.floor(g + (255 - g) * factor))},${Math.min(255, Math.floor(b + (255 - b) * factor))})`;
  }

  /** Dessine un rectangle isométrique (bâtiment base) */
  drawIsoRect(ctx, sx, sy, w, h, tileW, tileH, color) {
    // Forme isométrique pour un bâtiment w×h tiles
    const hw = (tileW / 2);
    const hh = (tileH / 2);
    ctx.beginPath();
    ctx.moveTo(sx,                   sy);
    ctx.lineTo(sx + w * hw,          sy + w * hh);
    ctx.lineTo(sx + (w - h) * hw,    sy + (w + h) * hh);
    ctx.lineTo(sx - h * hw,          sy + h * hh);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
}
