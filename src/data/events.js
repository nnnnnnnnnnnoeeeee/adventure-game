/**
 * Catalogue des événements aléatoires
 */
export const RANDOM_EVENTS = [
  {
    id: 'merchant', title: '🧙 Marchand Itinérant',
    description: 'Un marchand mystérieux propose ses marchandises.',
    type: 'choice', minTurn: 5, weight: 30,
    choices: [
      { label: 'Acheter des épices (50💰 → +80🌾)', cost: { gold: 50 }, reward: { food: 80 } },
      { label: 'Acheter des outils (80💰 → +60⚙️)', cost: { gold: 80 }, reward: { iron: 60 } },
      { label: 'Refuser', cost: {}, reward: {} },
    ],
  },
  {
    id: 'drought', title: '☀️ Sécheresse',
    description: 'Une vague de chaleur frappe vos terres. La nourriture se fait rare.',
    type: 'passive', minTurn: 3, weight: 20,
    effect: { food: -80 }, notification: 'danger',
  },
  {
    id: 'plague', title: '🦠 Épidémie',
    description: 'Une maladie se répand dans vos cités. 15% de votre population disparaît.',
    type: 'passive', minTurn: 8, weight: 15,
    popLoss: 0.15, notification: 'danger',
  },
  {
    id: 'discovery', title: '🏺 Découverte Archéologique',
    description: 'Vos ouvriers découvrent un trésor ancien lors d\'excavations !',
    type: 'passive', minTurn: 5, weight: 25,
    effect: { gold: 120, stone: 60 }, notification: 'gold',
  },
  {
    id: 'festival', title: '🎉 Festival Populaire',
    description: 'Le peuple organise un grand festival. Le moral est au beau fixe !',
    type: 'passive', minTurn: 4, weight: 30,
    effect: { happiness: 25 }, notification: 'success',
  },
  {
    id: 'refugees', title: '👥 Afflux de Réfugiés',
    description: 'Des réfugiés fuient un conflit voisin et cherchent asile.',
    type: 'choice', minTurn: 6, weight: 20,
    choices: [
      { label: 'Accueillir (+30 pop, -40🌾)', popGain: 30, cost: { food: 40 }, reward: {} },
      { label: 'Refuser (aucun impact)', cost: {}, reward: {} },
    ],
  },
  {
    id: 'gold_mine', title: '⛏️ Filon d\'Or Découvert',
    description: 'Vos mineurs tombent sur un filon d\'or exceptionnel !',
    type: 'passive', minTurn: 5, weight: 15,
    effect: { gold: 200 }, notification: 'gold',
  },
  {
    id: 'bandit', title: '🗡️ Attaque de Bandits',
    description: 'Des bandits pillent un de vos entrepôts !',
    type: 'choice', minTurn: 3, weight: 25,
    choices: [
      { label: 'Payer la rançon (-60💰)', cost: { gold: 60 }, reward: {} },
      { label: 'Chasser (-40🪵 -30⛏️, +30💰 butin)', cost: { wood: 40, stone: 30 }, reward: { gold: 30 } },
    ],
  },
  {
    id: 'comet', title: '☄️ Comète Céleste',
    description: 'Une comète traverse le ciel. Vos savants tirent de précieuses connaissances.',
    type: 'passive', minTurn: 10, weight: 10,
    researchBonus: 80, notification: 'gold',
  },
  {
    id: 'bumper_harvest', title: '🌾 Récolte Exceptionnelle',
    description: 'Les conditions météo ont été idéales. Vos greniers débordent !',
    type: 'passive', minTurn: 2, weight: 35,
    effect: { food: 150 }, notification: 'success',
  },
  {
    id: 'rebellion', title: '⚡ Troubles Civils',
    description: 'Des agitateurs fomentent une rébellion. Le bonheur chute brutalement.',
    type: 'choice', minTurn: 8, weight: 15,
    choices: [
      { label: 'Réprimer (-80💰, bonheur -10)', cost: { gold: 80 }, happinessPenalty: 10, reward: {} },
      { label: 'Réformes (+pop -20%, bonheur +20)', cost: {}, popLoss: 0.20, happinessGain: 20, reward: {} },
    ],
  },
  {
    id: 'miracle', title: '✨ Miracle',
    description: 'Un événement mystérieux galvanise votre peuple. Toutes les ressources augmentent !',
    type: 'passive', minTurn: 15, weight: 8,
    effect: { food: 80, wood: 60, stone: 50, iron: 40, gold: 100 }, notification: 'gold',
  },
];
