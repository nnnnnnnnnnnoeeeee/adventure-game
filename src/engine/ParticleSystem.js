/**
 * ParticleSystem — Effets visuels légers (fumée, étincelles, poussière)
 */
export class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  /** Ajoute une particule */
  emit({ x, y, vx, vy, life, color, size, fade = true, shrink = true }) {
    this.particles.push({
      x, y,
      vx, vy,
      life,
      maxLife: life,
      color,
      size,
      fade,
      shrink
    });
  }

  /** Mise à jour */
  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;

      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  /** Rendu */
  render(ctx) {
    for (const p of this.particles) {
      const alpha = p.fade ? (p.life / p.maxLife) : 1;
      const size = p.shrink ? (p.size * (p.life / p.maxLife)) : p.size;

      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  }

  /** Preset : Fumée (montante, grise, s'estompe) */
  createSmoke(x, y) {
    this.emit({
      x: x + (Math.random() - 0.5) * 4,
      y: y,
      vx: (Math.random() - 0.5) * 10,
      vy: -20 - Math.random() * 30,
      life: 1.5 + Math.random() * 1,
      color: 'rgba(150, 150, 150, 0.4)',
      size: 4 + Math.random() * 6,
      fade: true,
      shrink: false
    });
  }

  /** Preset : Étincelle/Impact (rapide, coloré) */
  createSpark(x, y, color = '#FFD700') {
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 80;
      this.emit({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.3 + Math.random() * 0.4,
        color,
        size: 2,
        fade: true,
        shrink: true
      });
    }
  }
}
