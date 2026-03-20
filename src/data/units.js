/**
 * Catalogue complet des unités par ère
 *
 * ap         : Points d'Action de base (dépensés pour les sorts)
 * mp         : Points de Mouvement de base (dépensés pour se déplacer)
 * initiative : Détermine l'ordre de passage dans la Timeline (plus haut = premier)
 * element    : 'force' | 'agilite' | 'chance' | 'intel'
 * spells     : IDs des sorts équipés (voir src/data/spells.js)
 */
export const UNIT_TYPES = {
  warrior: {
    id: 'warrior', name: 'Guerrier', era: 'stone',
    hp: 100, maxHp: 100, atk: 8, def: 3,
    ap: 6, mp: 3, initiative: 60,
    element: 'force',
    spells: ['coup_tranchant', 'brise_bouclier', 'cri_de_guerre'],
    cost: { food: 20, wood: 10 },
    emoji: '⚔️', color: '#C04020',
    description: 'Soldat de mêlée basique, polyvalent.',
  },
  spearman: {
    id: 'spearman', name: 'Lancier', era: 'stone',
    hp: 90, maxHp: 90, atk: 6, def: 5,
    ap: 5, mp: 2, initiative: 50,
    element: 'force',
    spells: ['percee_de_lance', 'mur_de_lances', 'frappe_terrestre'],
    cost: { food: 15, wood: 15 },
    emoji: '🗡️', color: '#806020',
    description: 'Défenseur solide, résistant aux cavaliers.',
  },
  archer: {
    id: 'archer', name: 'Archer', era: 'bronze',
    hp: 70, maxHp: 70, atk: 12, def: 2,
    ap: 6, mp: 3, initiative: 70,
    element: 'agilite',
    spells: ['fleche_precise', 'pluie_de_fleches', 'fleche_empoisonnee'],
    cost: { food: 20, wood: 10, iron: 5 },
    emoji: '🏹', color: '#408040',
    description: 'Unité à distance, fragile mais puissante.',
  },
  cavalry: {
    id: 'cavalry', name: 'Cavalier', era: 'iron',
    hp: 120, maxHp: 120, atk: 15, def: 5,
    ap: 7, mp: 5, initiative: 80,
    element: 'chance',
    spells: ['charge', 'pietinement', 'frappe_rapide'],
    cost: { food: 40, iron: 20 },
    emoji: '🐎', color: '#804080',
    description: 'Unité rapide, excellente en attaque.',
  },
  knight: {
    id: 'knight', name: 'Chevalier', era: 'medieval',
    hp: 150, maxHp: 150, atk: 20, def: 12,
    ap: 6, mp: 3, initiative: 55,
    element: 'force',
    spells: ['frappe_sacree', 'croisade', 'jugement'],
    cost: { food: 60, iron: 40 },
    emoji: '🛡️', color: '#4040A0',
    description: "Élite de l'armée, puissant et résistant.",
  },
  catapult: {
    id: 'catapult', name: 'Catapulte', era: 'medieval',
    hp: 60, maxHp: 60, atk: 30, def: 1,
    ap: 5, mp: 1, initiative: 30,
    element: 'intel',
    spells: ['rocher', 'bombe_de_feu', 'tir_de_siege'],
    cost: { wood: 50, iron: 30 },
    emoji: '🪨', color: '#808020',
    description: 'Artillerie de siège, portée maximale.',
  },
  priest: {
    id: 'priest', name: 'Prêtre', era: 'medieval',
    hp: 65, maxHp: 65, atk: 5, def: 2,
    ap: 6, mp: 2, initiative: 45,
    element: 'intel',
    spells: ['soin_divin', 'soin_de_masse', 'foudre_divine'],
    cost: { food: 30, gold: 50 },
    emoji: '🧙', color: '#8050C0',
    description: 'Soigneur de combat, maintient vos troupes en vie.',
  },
  mage: {
    id: 'mage', name: 'Mage', era: 'medieval',
    hp: 70, maxHp: 70, atk: 8, def: 1,
    ap: 7, mp: 2, initiative: 65,
    element: 'intel',
    spells: ['boule_de_feu', 'vague_arctique', 'eclair_en_chaine'],
    cost: { food: 25, gold: 80 },
    emoji: '🔮', color: '#6040D8',
    description: 'Lanceur de sorts puissant, contrôle et dégâts massifs.',
  },

  // ── UNITÉS UNIQUES (CIVILISATIONS) ─────────────────────────
  sentinel: {
    id: 'sentinel', name: 'Sentinelle', era: 'iron',
    hp: 180, maxHp: 180, atk: 12, def: 14,
    ap: 5, mp: 2, initiative: 40,
    element: 'force',
    spells: ['brise_bouclier', 'mur_de_lances', 'jugement'],
    cost: { food: 50, iron: 45 },
    emoji: '🛡️', color: '#5D8A3C',
    description: 'Unité ultra-défensive, pilier de la ligne de front (Bâtisseurs).',
  },
  berserker: {
    id: 'berserker', name: 'Berserker', era: 'iron',
    hp: 110, maxHp: 110, atk: 26, def: 2,
    ap: 8, mp: 4, initiative: 90,
    element: 'force',
    spells: ['coup_tranchant', 'charge', 'cri_de_guerre'],
    cost: { food: 60, wood: 20 },
    emoji: '🪓', color: '#C04020',
    description: 'Guerrier redoutable, frappe fort et vite (Conquérants).',
  },
  mercenary: {
    id: 'mercenary', name: 'Mercenaire', era: 'iron',
    hp: 130, maxHp: 130, atk: 18, def: 8,
    ap: 6, mp: 3, initiative: 75,
    element: 'chance',
    spells: ['frappe_rapide', 'charge', 'percee_de_lance'],
    cost: { gold: 120 },
    emoji: '💸', color: '#C4A35A',
    description: 'Soldat polyvalent recruté à prix d’or (Marchands).',
  },
  sage: {
    id: 'sage', name: 'Sage', era: 'iron',
    hp: 95, maxHp: 95, atk: 15, def: 5,
    ap: 7, mp: 3, initiative: 85,
    element: 'intel',
    spells: ['boule_de_feu', 'soin_divin', 'vague_arctique'],
    cost: { food: 40, gold: 60 },
    emoji: '🧙‍♂️', color: '#8050C0',
    description: 'Maître des éléments et du soin (Érudits).',
  },
};

export const UNIT_LIST = Object.values(UNIT_TYPES);
