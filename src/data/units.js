/**
 * Catalogue complet des unités par ère
 */
export const UNIT_TYPES = {
  warrior: {
    id: 'warrior', name: 'Guerrier', era: 'stone',
    hp: 40, maxHp: 40, atk: 8, def: 3, range: 1, move: 2,
    cost: { food: 20, wood: 10 },
    emoji: '⚔️',
    color: '#C04020',
    description: 'Soldat de mêlée basique, polyvalent.',
  },
  spearman: {
    id: 'spearman', name: 'Lancier', era: 'stone',
    hp: 35, maxHp: 35, atk: 6, def: 5, range: 1, move: 2,
    cost: { food: 15, wood: 15 },
    emoji: '🗡️',
    color: '#806020',
    description: 'Défenseur solide, résistant aux cavaliers.',
  },
  archer: {
    id: 'archer', name: 'Archer', era: 'bronze',
    hp: 30, maxHp: 30, atk: 12, def: 2, range: 3, move: 2,
    cost: { food: 20, wood: 10, iron: 5 },
    emoji: '🏹',
    color: '#408040',
    description: 'Unité à distance, fragile mais puissante.',
  },
  cavalry: {
    id: 'cavalry', name: 'Cavalier', era: 'iron',
    hp: 60, maxHp: 60, atk: 15, def: 5, range: 1, move: 4,
    cost: { food: 40, iron: 20 },
    emoji: '🐎',
    color: '#804080',
    description: 'Unité rapide, excellente en attaque.',
  },
  knight: {
    id: 'knight', name: 'Chevalier', era: 'medieval',
    hp: 80, maxHp: 80, atk: 20, def: 12, range: 1, move: 3,
    cost: { food: 60, iron: 40 },
    emoji: '🛡️',
    color: '#4040A0',
    description: 'Élite de l\'armée, puissant et résistant.',
  },
  catapult: {
    id: 'catapult', name: 'Catapulte', era: 'medieval',
    hp: 25, maxHp: 25, atk: 30, def: 1, range: 5, move: 1,
    cost: { wood: 50, iron: 30 },
    emoji: '🪨',
    color: '#808020',
    description: 'Artillerie de siège, portée maximale.',
  },
};

export const UNIT_LIST = Object.values(UNIT_TYPES);
