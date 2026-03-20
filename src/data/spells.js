/**
 * Catalogue des sorts — 3 par classe d'unité
 *
 * element : 'force' | 'agilite' | 'chance' | 'intel'
 * aoe     : 'single' | 'cross' | 'line' | 'zone'
 * rangeMin / rangeMax : en cases Manhattan
 * aoeRadius : rayon pour cross / zone (1 = cases directement adjacentes)
 */
export const SPELLS = {

  // ── GUERRIER — Force ───────────────────────────────────────
  coup_tranchant: {
    id: 'coup_tranchant', name: 'Coup Tranchant',
    element: 'force', icon: '⚔️',
    apCost: 3, rangeMin: 1, rangeMax: 1,
    aoe: 'single', aoeRadius: 0,
    requiresLos: true, baseDamage: 18,
    description: 'Frappe de mêlée directe infligeant de lourds dégâts Force.',
  },
  brise_bouclier: {
    id: 'brise_bouclier', name: 'Brise-Bouclier',
    element: 'force', icon: '🛡️',
    apCost: 2, rangeMin: 1, rangeMax: 1,
    aoe: 'single', aoeRadius: 0,
    requiresLos: true, baseDamage: 10,
    statusEffect: 'def_down', statusDuration: 2,
    description: 'Frappe qui réduit la défense de la cible pendant 2 tours.',
  },
  cri_de_guerre: {
    id: 'cri_de_guerre', name: 'Cri de Guerre',
    element: 'force', icon: '📣',
    apCost: 4, rangeMin: 0, rangeMax: 1,
    aoe: 'cross', aoeRadius: 1,
    requiresLos: false, baseDamage: 8,
    description: 'Frappe en croix autour du guerrier, ébranlant tous les ennemis proches.',
  },

  // ── LANCIER — Force défensive ──────────────────────────────
  percee_de_lance: {
    id: 'percee_de_lance', name: 'Percée de Lance',
    element: 'force', icon: '🗡️',
    apCost: 2, rangeMin: 1, rangeMax: 2,
    aoe: 'line', aoeRadius: 0,
    requiresLos: true, baseDamage: 14,
    description: 'Frappe en ligne droite, touche toutes les cases entre le lancier et la cible.',
  },
  mur_de_lances: {
    id: 'mur_de_lances', name: 'Mur de Lances',
    element: 'force', icon: '🪖',
    apCost: 3, rangeMin: 1, rangeMax: 1,
    aoe: 'cross', aoeRadius: 1,
    requiresLos: false, baseDamage: 10,
    description: 'Frappe défensive en croix autour du lancier.',
  },
  frappe_terrestre: {
    id: 'frappe_terrestre', name: 'Frappe Terrestre',
    element: 'force', icon: '💥',
    apCost: 4, rangeMin: 0, rangeMax: 1,
    aoe: 'zone', aoeRadius: 1,
    requiresLos: false, baseDamage: 8,
    description: 'Frappe le sol, infligeant des dégâts dans une zone 3×3.',
  },

  // ── ARCHER — Agilité ───────────────────────────────────────
  fleche_precise: {
    id: 'fleche_precise', name: 'Flèche Précise',
    element: 'agilite', icon: '🏹',
    apCost: 2, rangeMin: 2, rangeMax: 5,
    aoe: 'single', aoeRadius: 0,
    requiresLos: true, baseDamage: 20,
    description: 'Flèche ciblée à longue portée, dégâts Agilité élevés.',
  },
  pluie_de_fleches: {
    id: 'pluie_de_fleches', name: 'Pluie de Flèches',
    element: 'agilite', icon: '🌧️',
    apCost: 5, rangeMin: 3, rangeMax: 6,
    aoe: 'cross', aoeRadius: 2,
    requiresLos: false, baseDamage: 12,
    description: 'Déluge de flèches sur une large croix à distance.',
  },
  fleche_empoisonnee: {
    id: 'fleche_empoisonnee', name: 'Flèche Empoisonnée',
    element: 'agilite', icon: '☠️',
    apCost: 3, rangeMin: 2, rangeMax: 4,
    aoe: 'single', aoeRadius: 0,
    requiresLos: true, baseDamage: 10,
    statusEffect: 'poison', statusDuration: 2,
    description: 'Empoisonne la cible pour 2 tours en plus des dégâts directs.',
  },

  // ── CAVALIER — Chance ──────────────────────────────────────
  charge: {
    id: 'charge', name: 'Charge',
    element: 'chance', icon: '🐎',
    apCost: 3, rangeMin: 1, rangeMax: 3,
    aoe: 'single', aoeRadius: 0,
    requiresLos: true, baseDamage: 22,
    description: 'Charge percutante dont les dégâts augmentent avec la distance.',
  },
  pietinement: {
    id: 'pietinement', name: 'Piétinement',
    element: 'chance', icon: '🦶',
    apCost: 4, rangeMin: 1, rangeMax: 1,
    aoe: 'cross', aoeRadius: 1,
    requiresLos: false, baseDamage: 14,
    description: 'Le cavalier piétine les ennemis adjacents avec sa monture.',
  },
  frappe_rapide: {
    id: 'frappe_rapide', name: 'Frappe Rapide',
    element: 'chance', icon: '⚡',
    apCost: 2, rangeMin: 1, rangeMax: 1,
    aoe: 'single', aoeRadius: 0,
    requiresLos: true, baseDamage: 15,
    description: 'Attaque éclair, peu coûteuse en PA.',
  },

  // ── CHEVALIER — Force ──────────────────────────────────────
  frappe_sacree: {
    id: 'frappe_sacree', name: 'Frappe Sacrée',
    element: 'force', icon: '✨',
    apCost: 4, rangeMin: 1, rangeMax: 1,
    aoe: 'single', aoeRadius: 0,
    requiresLos: true, baseDamage: 28,
    description: 'Frappe bénie infligeant de massifs dégâts Force.',
  },
  croisade: {
    id: 'croisade', name: 'Croisade',
    element: 'force', icon: '⛪',
    apCost: 5, rangeMin: 1, rangeMax: 1,
    aoe: 'cross', aoeRadius: 1,
    requiresLos: false, baseDamage: 20,
    description: 'Frappe sacrée en croix avec la puissance de la foi.',
  },
  jugement: {
    id: 'jugement', name: 'Jugement',
    element: 'force', icon: '⚖️',
    apCost: 3, rangeMin: 1, rangeMax: 2,
    aoe: 'single', aoeRadius: 0,
    requiresLos: true, baseDamage: 22,
    description: 'Frappe de jugement à portée étendue.',
  },

  // ── CATAPULTE — Intelligence ───────────────────────────────
  rocher: {
    id: 'rocher', name: 'Rocher',
    element: 'intel', icon: '🪨',
    apCost: 4, rangeMin: 3, rangeMax: 7,
    aoe: 'single', aoeRadius: 0,
    requiresLos: false, baseDamage: 35,
    description: 'Lance un rocher massif sur une cible éloignée.',
  },
  bombe_de_feu: {
    id: 'bombe_de_feu', name: 'Bombe de Feu',
    element: 'intel', icon: '🔥',
    apCost: 5, rangeMin: 3, rangeMax: 6,
    aoe: 'cross', aoeRadius: 2,
    requiresLos: false, baseDamage: 22,
    description: 'Bombe incendiaire explosant en croix sur impact.',
  },
  tir_de_siege: {
    id: 'tir_de_siege', name: 'Tir de Siège',
    element: 'intel', icon: '💣',
    apCost: 3, rangeMin: 4, rangeMax: 8,
    aoe: 'single', aoeRadius: 0,
    requiresLos: false, baseDamage: 28,
    description: 'Tir de précision à très longue portée.',
  },

  // ── PRÊTRE — Soins & Soutien ───────────────────────────────
  soin_divin: {
    id: 'soin_divin', name: 'Soin Divin',
    element: 'intel', icon: '💚',
    apCost: 3, rangeMin: 0, rangeMax: 2,
    aoe: 'single', aoeRadius: 0,
    requiresLos: false, baseDamage: 0,
    targetType: 'ally', healAmount: 30,
    description: 'Restaure 30 PV à un allié.',
  },
  soin_de_masse: {
    id: 'soin_de_masse', name: 'Soin de Masse',
    element: 'intel', icon: '💖',
    apCost: 5, rangeMin: 0, rangeMax: 0,
    aoe: 'zone', aoeRadius: 2,
    requiresLos: false, baseDamage: 0,
    targetType: 'ally', healAmount: 15,
    description: 'Restaure 15 PV à tous les alliés proches.',
  },
  foudre_divine: {
    id: 'foudre_divine', name: 'Foudre Divine',
    element: 'intel', icon: '⚡',
    apCost: 4, rangeMin: 1, rangeMax: 4,
    aoe: 'single', aoeRadius: 0,
    requiresLos: true, baseDamage: 20,
    statusEffect: 'stun', statusDuration: 1,
    description: 'Foudroie la cible et l\'étourdit 1 tour.',
  },

  // ── MAGE — Contrôle & Dégâts ────────────────────────────────
  boule_de_feu: {
    id: 'boule_de_feu', name: 'Boule de Feu',
    element: 'intel', icon: '🔥',
    apCost: 4, rangeMin: 2, rangeMax: 5,
    aoe: 'cross', aoeRadius: 1,
    requiresLos: false, baseDamage: 22,
    statusEffect: 'burn', statusDuration: 2,
    description: 'Boule de feu explosive en croix, brûle les cibles.',
  },
  vague_arctique: {
    id: 'vague_arctique', name: 'Vague Arctique',
    element: 'intel', icon: '❄️',
    apCost: 4, rangeMin: 1, rangeMax: 3,
    aoe: 'line', aoeRadius: 0,
    requiresLos: true, baseDamage: 16,
    statusEffect: 'freeze', statusDuration: 1,
    description: 'Vague de glace en ligne, gèle les ennemis (PM=0).',
  },
  eclair_en_chaine: {
    id: 'eclair_en_chaine', name: 'Éclair en Chaîne',
    element: 'intel', icon: '⚡',
    apCost: 3, rangeMin: 1, rangeMax: 4,
    aoe: 'single', aoeRadius: 0,
    requiresLos: false, baseDamage: 18,
    description: 'Éclair rapide qui frappe une cible à distance.',
  },
};
