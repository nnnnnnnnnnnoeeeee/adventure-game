/**
 * SpellSystem — Résolution des sorts en combat tactique
 *
 * Responsabilités :
 *   - Calculer les cases touchées selon le type d'AoE
 *   - Appliquer les dégâts et effets de statut
 *   - Émettre les notifications
 */
import { SPELLS } from '../data/spells.js';
import { eventBus } from '../engine/EventBus.js';

export { SPELLS };

/** Couleur hex par élément (pour les highlights canvas et les badges UI) */
export const ELEMENT_COLORS = {
  force:   '#FF6432',
  agilite: '#32C864',
  chance:  '#FFD050',
  intel:   '#6496FF',
};

export const ELEMENT_LABELS = {
  force:   'Force',
  agilite: 'Agilité',
  chance:  'Chance',
  intel:   'Intel',
};

export class SpellSystem {

  /**
   * Retourne la liste des cases {col, row} touchées par le sort.
   * Pour 'line', targetCol/targetRow doit être en ligne droite avec le lanceur.
   */
  getAoeCells(spell, casterCol, casterRow, targetCol, targetRow) {
    const cells = [];
    switch (spell.aoe) {

      case 'single':
        cells.push({ col: targetCol, row: targetRow });
        break;

      case 'cross': {
        const r = spell.aoeRadius ?? 1;
        cells.push({ col: targetCol, row: targetRow });
        for (let i = 1; i <= r; i++) {
          cells.push({ col: targetCol + i, row: targetRow });
          cells.push({ col: targetCol - i, row: targetRow });
          cells.push({ col: targetCol,     row: targetRow + i });
          cells.push({ col: targetCol,     row: targetRow - i });
        }
        break;
      }

      case 'zone': {
        const r = spell.aoeRadius ?? 1;
        for (let dc = -r; dc <= r; dc++) {
          for (let dr = -r; dr <= r; dr++) {
            cells.push({ col: targetCol + dc, row: targetRow + dr });
          }
        }
        break;
      }

      case 'line': {
        // Uniquement axe horizontal ou vertical
        const dc = Math.sign(targetCol - casterCol);
        const dr = Math.sign(targetRow - casterRow);
        if (dc !== 0 && dr !== 0) break; // diagonale non supportée
        let c = casterCol + dc;
        let r = casterRow + dr;
        // Toutes les cases entre le lanceur et la cible (incluse)
        while (c !== targetCol + dc || r !== targetRow + dr) {
          cells.push({ col: c, row: r });
          c += dc;
          r += dr;
        }
        break;
      }

      default:
        cells.push({ col: targetCol, row: targetRow });
    }
    return cells;
  }

  /**
   * Applique le sort du lanceur sur la liste de cibles.
   * Modifie directement les hp / statusEffects des cibles.
   */
  applySpell(spell, caster, targets) {
    if (targets.length === 0) return;

    for (const target of targets) {
      if (!target.isAlive) continue;

      if (spell.baseDamage > 0) {
        const elemMult = this._elementMultiplier(spell.element, target.element);
        const variance = 0.85 + Math.random() * 0.30;
        const defReduction = target.hasStatus?.('def_down') ? target.def * 0.20 : target.def * 0.30;
        const dmg = Math.max(1, Math.floor(
          spell.baseDamage * elemMult * variance - defReduction
        ));
        target.hp = Math.max(0, target.hp - dmg);
        if (dmg >= 20) eventBus.emit('combat:shake', { intensity: dmg > 35 ? 6 : 3 });

        const elemLabel = elemMult > 1 ? ' ⚡ FORT!' : elemMult < 1 ? ' 🛡 Résisté' : '';
        eventBus.emit('notification', {
          message: `✨ ${caster.name} → ${spell.name} : ${dmg} dégâts sur ${target.name}!${elemLabel}`,
          type: '',
        });

        if (!target.isAlive) {
          eventBus.emit('notification', {
            message: `💀 ${target.name} est éliminé !`,
            type: 'danger',
          });
          // XP pour l'élimination
          const leveled = caster.gainXp?.(60);
          eventBus.emit('combat:log', {
            message: `💥 ${caster.name} (Lvl.${caster.level}) inflige ${dmg} dégâts à ${target.name} avec ${spell.name}!`,
            type: 'danger'
          });
          if (leveled) {
            eventBus.emit('notification', {
              message: `⬆️ ${caster.name} passe au niveau ${caster.level} !`,
              type: 'gold',
            });
          }
        } else {
          // XP proportionnel aux dégâts
          caster.gainXp?.(Math.floor(dmg * 0.5));
        }
      }

      // Soins (sort allié)
      if (spell.healAmount && spell.healAmount > 0) {
        const healed = Math.min(spell.healAmount, target.maxHp - target.hp);
        target.hp = Math.min(target.maxHp, target.hp + spell.healAmount);
        eventBus.emit('notification', {
          message: `💚 ${caster.name} → ${spell.name} : +${healed} PV sur ${target.name}!`,
          type: 'success',
        });
        eventBus.emit('combat:log', {
          message: `💚 ${caster.name} soigne ${target.name} de ${healed} PV avec ${spell.name}!`,
          type: 'success'
        });
        caster.gainXp?.(Math.floor(healed * 0.3));
      }

      // Appliquer effet de statut
      if (spell.statusEffect && target.isAlive) {
        target.addStatusEffect(spell.statusEffect, spell.statusDuration ?? 1);
        const labels = {
          def_down: '🛡️ -Défense',
          poison:   '☠️ Poison',
          stun:     '💫 Étourdi',
          freeze:   '❄️ Gelé',
          burn:     '🔥 Brûlure',
        };
        eventBus.emit('notification', {
          message: `${labels[spell.statusEffect] ?? spell.statusEffect} infligé à ${target.name}!`,
          type: '',
        });
        eventBus.emit('combat:log', {
          message: `✨ ${target.name} est sous l'effet : ${labels[spell.statusEffect] ?? spell.statusEffect}!`,
          type: 'warning'
        });
      }
    }
  }

  /**
   * Multiplicateur élémentaire selon les affinités.
   * Cycle : force → agilite → chance → intel → force
   * Fort contre : ×1.25 | Faible contre : ×0.80 | Neutre : ×1.0
   */
  _elementMultiplier(spellElement, targetElement) {
    const STRENGTHS = {
      force:   'agilite',
      agilite: 'chance',
      chance:  'intel',
      intel:   'force',
    };
    if (STRENGTHS[spellElement] === targetElement) return 1.25;
    if (STRENGTHS[targetElement] === spellElement) return 0.80;
    return 1.0;
  }
}

export const spellSystem = new SpellSystem();
