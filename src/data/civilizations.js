/**
 * Civilisations jouables — bonus et modificateurs
 */
export const CIVILIZATIONS = {
  builder: {
    id: 'builder', name: 'Bâtisseurs', emoji: '🏗️',
    description: 'Maîtres de la construction. Vos bâtiments coûtent moins cher et la nature vous nourrit.',
    bonuses: ['Coût des bâtiments −15%', 'Production bois & pierre +25%', 'Commence avec une Scierie gratuite'],
    uniqueUnit: 'sentinel',
    effects: { buildCostMult: 0.85, woodProdMult: 1.25, stoneProdMult: 1.25, startBuilding: 'sawmill' },
  },
  conqueror: {
    id: 'conqueror', name: 'Conquérants', emoji: '⚔️',
    description: 'Guerriers nés. Vos soldats frappent plus fort et se recrutent à moindre coût.',
    bonuses: ['Dégâts en combat +25%', 'Recrutement −20% nourriture', 'Commence avec 2 Guerriers'],
    uniqueUnit: 'berserker',
    effects: { combatDmgMult: 1.25, recruitFoodMult: 0.8, startWarriors: 2 },
  },
  merchant: {
    id: 'merchant', name: 'Marchands', emoji: '💰',
    description: 'Commerce et diplomatie. Votre or coule à flots, vos alliés vous respectent.',
    bonuses: ['Production or ×2', 'Commence avec +500 or', 'Relations diplomatiques +15'],
    uniqueUnit: 'mercenary',
    effects: { goldProdMult: 2.0, startGoldBonus: 500, diplomacyBonus: 15 },
  },
  scholar: {
    id: 'scholar', name: 'Érudits', emoji: '🔬',
    description: 'Savoir et progrès. Vos recherches avancent deux fois plus vite.',
    bonuses: ['Vitesse de recherche ×1.75', '2 technologies de départ gratuites', 'Points de recherche +50%'],
    uniqueUnit: 'sage',
    effects: { researchMult: 1.75, startFreeTechs: 2 },
  },
};
