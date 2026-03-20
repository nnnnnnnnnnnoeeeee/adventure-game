/**
 * main.js — Point d'entrée, assemblage et game loop
 */

// ── Engine ──────────────────────────────────────────────────────────
import { GameLoop } from './engine/GameLoop.js';
import { Renderer } from './engine/Renderer.js';
import { Camera } from './engine/Camera.js';
import { InputManager } from './engine/InputManager.js';
import { eventBus } from './engine/EventBus.js';
import { Pathfinding } from './engine/Pathfinding.js';
import { ParticleSystem } from './engine/ParticleSystem.js';

// ── World ────────────────────────────────────────────────────────────
import { World } from './world/World.js';
import { IsometricGrid, TILE_W, TILE_H, GRID_COLS, GRID_ROWS, setGridSize } from './world/IsometricGrid.js';

// ── Entities ─────────────────────────────────────────────────────────
import { Building } from './entities/Building.js';
import { Unit } from './entities/Unit.js';

// ── Data ─────────────────────────────────────────────────────────────
import { BUILDINGS } from './data/buildings.js';
import { UNIT_TYPES } from './data/units.js';
import { TECHNOLOGIES } from './data/technologies.js';
import { CIVILIZATIONS } from './data/civilizations.js';

// ── Systems ──────────────────────────────────────────────────────────
import { MapUnitSystem } from './systems/MapUnitSystem.js';
import { ResourceSystem } from './systems/ResourceSystem.js';
import { PopulationSystem } from './systems/PopulationSystem.js';
import { ResearchSystem } from './systems/ResearchSystem.js';
import { CombatSystem } from './systems/CombatSystem.js';
import { DiplomacySystem } from './systems/DiplomacySystem.js';
import { EventSystem } from './systems/EventSystem.js';
import { QuestSystem } from './systems/QuestSystem.js';
import { SaveSystem } from './systems/SaveSystem.js';
import { VillagerSystem } from './systems/VillagerSystem.js';
import { FogSystem } from './systems/FogSystem.js';

// ── AI ───────────────────────────────────────────────────────────────
import { AIPlayer } from './ai/AIPlayer.js';

// ── UI ───────────────────────────────────────────────────────────────
import { HUD, AGE_NAMES } from './ui/HUD.js';
import { BuildMenu } from './ui/BuildMenu.js';
import { TechTree } from './ui/TechTree.js';
import { InfoPanel } from './ui/InfoPanel.js';
import { CombatUI } from './ui/CombatUI.js';
import { ArmyPanel } from './ui/ArmyPanel.js';
import { DiplomacyPanel } from './ui/DiplomacyPanel.js';
import { QuestsPanel } from './ui/QuestsPanel.js';
import { NotificationSystem } from './ui/NotificationSystem.js';
import { Modal } from './ui/Modal.js';

// ────────────────────────────────────────────────────────────────────
// DÉFINITION DES ÈRES
// ────────────────────────────────────────────────────────────────────
const AGES = [
  { id: 'stone', name: 'Âge de Pierre', requirement: { population: 0, tech: 0 } },
  { id: 'bronze', name: 'Âge du Bronze', requirement: { population: 50, tech: 5 } },
  { id: 'iron', name: 'Âge du Fer', requirement: { population: 150, tech: 15 } },
  { id: 'medieval', name: 'Âge Médiéval', requirement: { population: 400, tech: 30 } },
  { id: 'industrial', name: 'Âge Industriel', requirement: { population: 800, tech: 50 } },
];

// ────────────────────────────────────────────────────────────────────
// GAME CLASS
// ────────────────────────────────────────────────────────────────────
class Game {
  constructor() {
    // Engine
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new Renderer(this.canvas);
    this.camera = new Camera(this.renderer.width, this.renderer.height);
    this.input = new InputManager(this.canvas, this.camera);
    this.particles = new ParticleSystem();
    this.loop = new GameLoop(this);

    // World
    this.world = new World();

    // Systems
    this.resources = new ResourceSystem();
    this.population = new PopulationSystem();
    this.research = new ResearchSystem();
    this.combat = new CombatSystem(this);
    this.diplomacy = new DiplomacySystem();
    this.events = new EventSystem(this);

    // Army
    this.army = [];
    this.unlockedUnits = new Set(['warrior']); // unités débloquées

    // État général
    this.currentAge = 'stone';
    this.placementMode = null; // building def en cours de placement
    this.selectedBuilding = null;
    this.playerCiv = null; // civilisation choisie
    this.playerMods = {};   // modificateurs actifs du joueur

    // AI — configurés dans _newGame()
    this.aiPlayers = [];

    // Effets particules
    this._particles = [];
    this.mapUnits = new MapUnitSystem(this.world);
    this._selectedMapUnit = null; // shortcut ref
    this.villagers = new VillagerSystem();
    this.fog = new FogSystem();

    // UI
    this.notifications = new NotificationSystem();
    this.modal = new Modal();
    this.hud = new HUD();
    this.buildMenu = new BuildMenu(this.resources, this.research);
    this.techTree = new TechTree(this.research);
    this.infoPanel = new InfoPanel(this.resources);
    this.combatUI = new CombatUI(this.combat);
    this.armyPanel = new ArmyPanel(this.resources);
    this.questsPanel = null; // init après quest system

    // Quest system (dépend des autres systèmes)
    this.quests = new QuestSystem(this.resources, this.population, this.research, this.combat);
    this.questsPanel = new QuestsPanel(this.quests);

    // Save
    this.diplomacyPanel = new DiplomacyPanel(this.diplomacy, this.resources, this.mapUnits);
    this._builtWonders = new Set(); // IDs des merveilles construites

    this.save = new SaveSystem(this);

    this._bindEvents();
  }

  // ── INITIALISATION ─────────────────────────────────────────────────
  async init() {
    // Vérifier sauvegarde
    const saveInfo = this.save.getSaveInfo();
    if (saveInfo && this.save.hasSave()) {
      await new Promise(resolve => {
        this.modal.showLoadGame(
          saveInfo,
          () => { this._loadGame(); resolve(); },
          () => {
            this.modal.showNewGameSetup((config) => {
              this._newGame(config);
              resolve();
            });
          }
        );
      });
    } else {
      await new Promise(resolve => {
        this.modal.showNewGameSetup((config) => {
          this._newGame(config);
          resolve();
        });
      });
    }

    this.loop.start(
      (dt) => this._update(dt),
      (dt) => this._render(dt)
    );
  }

  _newGame(config = {}) {
    const { mapSize = 'medium', opponents = 2, difficulty = 'normal' } = config;

    // Civilisation du joueur
    const civId = config.civ || 'conqueror';
    this.playerCiv = CIVILIZATIONS[civId];
    this.playerMods = this.playerCiv?.effects || {};
    this.resources.setCivEffects(this.playerMods);
    this.research.setCivResearchMult(this.playerMods.researchMult || 1);

    // Taille de la carte
    const MAP_SIZES = { small: 50, medium: 70, large: 100 };
    const gridSize = MAP_SIZES[mapSize] || 70;
    setGridSize(gridSize, gridSize);

    // Configurer les IA selon le nombre d'adversaires et la difficulté
    const allBehaviors = ['builder', 'military', 'commercial'];
    const civIds = Object.keys(CIVILIZATIONS);
    this.aiPlayers = [];
    for (let i = 0; i < opponents; i++) {
      const ai = new AIPlayer(i, allBehaviors[i % 3], difficulty);
      // Assigner une civilisation (différente si possible)
      const aiCivId = civIds.find(id => id !== civId && !this.aiPlayers.some(p => p.civ?.id === id)) || civIds[i % civIds.length];
      ai.civ = CIVILIZATIONS[aiCivId];
      this.aiPlayers.push(ai);
      this.diplomacy.addRelation(i);
    }

    this.world.generate();
    this.camera.updateBounds(gridSize, gridSize);
    this.fog.init(gridSize, gridSize);
    // Révéler la zone de départ (centre de la carte)
    const startCol = Math.floor(gridSize / 2);
    const startRow = Math.floor(gridSize / 2);
    this.fog.revealArea(startCol, startRow, 14);
    const center = this.world.grid.getCenter();
    this.camera.centerOn(center.x, center.y);
    // Zoom initial : voir environ 20 tiles en largeur
    this.camera.zoom = Math.min(0.5, this.camera.canvasWidth / (gridSize * 64 * 0.6));
    this._recalculate();

    // Bonus de départ selon civilisation
    if (this.playerMods.startGoldBonus) this.resources.add({ gold: this.playerMods.startGoldBonus });
    if (this.playerMods.startFreeTechs) {
      const techs = Object.keys(TECHNOLOGIES).filter(id => TECHNOLOGIES[id].era === 'stone');
      for (let i = 0; i < this.playerMods.startFreeTechs; i++) {
        if (techs.length > 0) {
          const idx = Math.floor(Math.random() * techs.length);
          const techId = techs.splice(idx, 1)[0];
          this.research.acquired.add(techId);
          const tech = TECHNOLOGIES[techId];
          if (tech.effect) this.resources.applyTechEffect(tech.effect);
        }
      }
    }
    if (this.playerMods.diplomacyBonus) {
      for (const ai of this.aiPlayers) {
        const rel = this.diplomacy.getRelation(ai.id);
        rel.score = Math.min(100, rel.score + this.playerMods.diplomacyBonus);
      }
    }
    if (this.playerMods.startWarriors) {
      for (let i = 0; i < this.playerMods.startWarriors; i++) {
        this.army.push(new Unit('warrior', 'player'));
        // Spawn on map around center
        this.mapUnits.spawnUnit('warrior', startCol + (i % 2), startRow + Math.floor(i / 2), 'player');
      }
    }
    if (this.playerMods.startBuilding) {
      const bDef = BUILDINGS[this.playerMods.startBuilding];
      if (bDef) {
        this.world.placeBuilding(startCol - 3, startRow - 3, bDef, Building);
      }
    }

    // Territoires IA calculés selon la taille de la carte
    const margin = 2;
    const tSize = Math.min(14, Math.floor(gridSize / 6));
    const far = gridSize - tSize - margin;
    const allTerritories = [
      { col: margin, row: margin, size: tSize },
      { col: far, row: margin, size: tSize },
      { col: far, row: far, size: tSize },
    ];
    for (let i = 0; i < this.aiPlayers.length; i++) {
      const ai = this.aiPlayers[i];
      ai.territory = allTerritories[i];
      const t = ai.territory;
      const aiOwner = `ai_${ai.id}`;
      this.world.placeBuilding(t.col + 2, t.row + 2, BUILDINGS['capital'], Building, aiOwner);
      if (BUILDINGS['farm_basic']) this.world.placeBuilding(t.col + 4, t.row + 3, BUILDINGS['farm_basic'], Building, aiOwner);
      if (BUILDINGS['hut']) this.world.placeBuilding(t.col + 3, t.row + 5, BUILDINGS['hut'], Building, aiOwner);
      if (ai.behavior === 'military' && BUILDINGS['barracks_1']) {
        this.world.placeBuilding(t.col + 5, t.row + 4, BUILDINGS['barracks_1'], Building, aiOwner);
      }
      // Unités de départ selon difficulté
      for (let u = 0; u < ai._startUnits; u++) {
        ai.army.push(new Unit('warrior', `ai_${ai.id}`));
        this.mapUnits.spawnUnit('warrior', t.col + 3 + (u % 2), t.row + 3 + Math.floor(u / 2), `ai_${ai.id}`);
      }
    }

    // Minimap init
    this._minimapCanvas = document.getElementById('minimap');
    this._minimapCtx = this._minimapCanvas?.getContext('2d') || null;
    this._bindMinimapClick();

    this._showTutorial();
  }

  _loadGame() {
    const data = this.save.load();
    if (!data) { this._newGame(); return; }

    // Init fog for loaded world
    const savedGridSize = data.world?.gridSize || 70;
    setGridSize(savedGridSize, savedGridSize);
    this.fog.init(savedGridSize, savedGridSize);
    // Révéler les zones autour des bâtiments sauvegardés
    if (data.world?.buildings) {
      for (const b of data.world.buildings) {
        this.fog.revealArea(b.col, b.row, 6);
      }
    }
    // Fallback : révéler le centre si aucun bâtiment
    if (!data.world?.buildings?.length) {
      this.fog.revealArea(Math.floor(savedGridSize / 2), Math.floor(savedGridSize / 2), 14);
    }

    this.world.restore(data.world, Building);
    this.resources.restore(data.resources);
    this.population.restore(data.population);
    this.research.restore(data.research);
    this.combat.restore(data.combat);
    this.diplomacy.restore(data.diplomacy);
    this.events.restore(data.events); // Restore events
    this.quests.restore(data.quests);
    this.currentAge = data.currentAge || 'stone';
    this.loop.turn = data.turn || 0;
    if (data.army) {
      this.army = data.army.map(u => Unit.deserialize(u));
    }
    if (data.unlockedUnits) {
      this.unlockedUnits = new Set(data.unlockedUnits);
    }
    if (data.builtWonders) {
      this._builtWonders = new Set(data.builtWonders);
    }
    if (data.events) {
      this.events.restore(data.events);
    }
    this._recalculate();

    const center = this.world.grid.getCenter();
    this.camera.centerOn(center.x, center.y);
    this.camera.zoom = 0.8;

    // Minimap init
    this._minimapCanvas = document.getElementById('minimap');
    this._minimapCtx = this._minimapCanvas?.getContext('2d') || null;
    this._bindMinimapClick();

    eventBus.emit('notification', { message: '💾 Partie chargée.', type: 'success' });
  }

  // ── BIND EVENTS ────────────────────────────────────────────────────
  _bindEvents() {
    // Clic sur le canvas
    eventBus.on('click', (mouse) => this._handleCanvasClick(mouse));
    eventBus.on('escape', () => {
      this.placementMode = null;
      this.world.clearHighlights();
      this.canvas.style.cursor = 'grab';
      this.armyPanel?.close();
    });

    // Sélection bâtiment à placer
    eventBus.on('build:selected', ({ buildingDef }) => {
      // Empêcher la construction de deux merveilles identiques
      if (buildingDef.unique && this._builtWonders.has(buildingDef.id)) {
        eventBus.emit('notification', { message: `🚫 ${buildingDef.name} est déjà construite dans votre empire !`, type: 'danger' });
        return;
      }
      this.placementMode = buildingDef;
      this.selectedBuilding = null;
      this.infoPanel.close();
      this.canvas.style.cursor = 'crosshair';
      eventBus.emit('notification', { message: `📍 Cliquez pour placer : ${buildingDef.name} (Échap pour annuler)`, type: '' });
    });

    // Demolir bâtiment
    eventBus.on('building:demolish', ({ buildingId }) => {
      this.modal.confirm(
        'Démolir',
        'Êtes-vous sûr de vouloir démolir ce bâtiment ? Les ressources ne seront pas remboursées.',
        () => {
          this.world.removeBuilding(buildingId);
          this._recalculate();
          eventBus.emit('notification', { message: '🗑️ Bâtiment démoli.', type: '' });
        }
      );
    });

    // Upgrade bâtiment
    eventBus.on('building:upgraded', () => this._recalculate());

    // Fermeture panneau → réinitialiser sélection
    eventBus.on('panel:opened', ({ id }) => {
      // Fermer les autres panneaux
      const panels = ['build-menu', 'tech-panel', 'quests-panel', 'info-panel', 'army-panel', 'diplomacy-panel'];
      panels.filter(p => p !== id).forEach(p => {
        const el = document.getElementById(p);
        if (el && !el.classList.contains('hidden')) {
          el.classList.add('hidden');
        }
      });
    });
    eventBus.on('selection:cleared', () => { this.selectedBuilding = null; });

    // Tick de production
    eventBus.on('tick', ({ turn }) => this._onTick(turn));

    // Recherche complète : appliquer effets
    eventBus.on('research:completed', ({ techId, tech }) => {
      if (tech.effect) this.resources.applyTechEffect(tech.effect);
      if (tech.effect === 'popGrowth') this.population.setGrowthBonus(1.5);
      this._recalculate();
      this.buildMenu.setAge(this.currentAge);
      this.techTree.render();
    });

    // Boss de fin d'ère
    eventBus.on('age:advanced', ({ age }) => {
      const BOSS_SPECS = {
        bronze: { name: 'Gardien du Bronze', emoji: '🐉', hp: 200, ap: 8, mp: 3, initiative: 90, element: 'force', spells: ['coup_tranchant', 'cri_de_guerre', 'brise_bouclier'] },
        iron: { name: 'Titan de Fer', emoji: '⚙️', hp: 300, ap: 7, mp: 2, initiative: 75, element: 'intel', spells: ['rocher', 'bombe_de_feu', 'tir_de_siege'] },
        medieval: { name: 'Archidémon', emoji: '👹', hp: 400, ap: 8, mp: 4, initiative: 85, element: 'chance', spells: ['charge', 'croisade', 'jugement'] },
        industrial: { name: 'Colosse Industriel', emoji: '🤖', hp: 500, ap: 9, mp: 2, initiative: 70, element: 'force', spells: ['frappe_sacree', 'tir_de_siege', 'bombe_de_feu'] },
      };
      const spec = BOSS_SPECS[age];
      if (!spec) return;

      setTimeout(() => {
        this.modal.confirm(
          `⚠️ Défi de l'ère — ${spec.name} !`,
          `Votre passage à la nouvelle ère réveille ${spec.name} ${spec.emoji} ! Affronte-le pour obtenir de grandes récompenses.`,
          () => {
            // Créer le boss
            const boss = new Unit('warrior', 'ai_boss');
            boss.hp = spec.hp; boss.maxHp = spec.hp;
            boss.maxAp = spec.ap; boss.apLeft = spec.ap;
            boss.maxMp = spec.mp; boss.mpLeft = spec.mp;
            boss.initiative = spec.initiative;
            boss.element = spec.element;
            boss.spells = spec.spells;
            // Override emoji/name via custom type
            Object.defineProperty(boss, 'name', { get: () => spec.name });
            Object.defineProperty(boss, 'emoji', { get: () => spec.emoji });

            // Armée de boss (3 unités normales + le boss)
            const bossArmy = this.aiPlayers[1].generateBattleArmy();
            bossArmy.unshift(boss);

            if (this.army.length === 0) {
              eventBus.emit('notification', { message: `👹 ${spec.name} rôde mais vous n'avez pas d'armée pour l'affronter !`, type: 'danger' });
              return;
            }
            this.combat.startBattle([...this.army], bossArmy);

            // Récompense en victoire
            eventBus.once?.('combat:victory', () => {
              this.resources.add({ gold: 300, iron: 150, stone: 100 });
              eventBus.emit('notification', { message: `🏆 ${spec.name} vaincu ! +300💰 +150⚙️ +100⛏️`, type: 'gold' });
            });
          }
        );
      }, 1500);
    });

    // Victoire
    eventBus.on('game:victory', () => {
      setTimeout(() => {
        this.modal.showVictory(this.loop.turn, this.population.population, AGE_NAMES[this.currentAge]);
      }, 1000);
    });

    // Bouton restart
    document.getElementById('btn-restart')?.addEventListener('click', () => {
      this.modal.confirm(
        '🔄 Recommencer la partie',
        'Êtes-vous sûr de vouloir recommencer ? Toute votre progression non sauvegardée sera perdue.',
        () => {
          window.location.reload();
        }
      );
    });

    // Bouton sauvegarde
    document.getElementById('btn-save')?.addEventListener('click', () => this.save.save());

    // Bouton aide — ré-affiche le tutoriel
    document.getElementById('btn-help')?.addEventListener('click', () => this._showTutorial());

    // Bouton pause
    document.getElementById('btn-pause')?.addEventListener('click', () => {
      const paused = this.loop.togglePause();
      document.getElementById('btn-pause').textContent = paused ? '▶️ Reprendre' : '⏸️ Pause';
    });

    // Bouton fin de tour
    document.getElementById('btn-end-turn')?.addEventListener('click', () => {
      this.loop.forceTick();
    });

    // Décisions IA via events de diplomatie
    eventBus.on('diplomacy:offer', ({ aiId, type, offer }) => {
      if (type === 'trade') {
        this.modal.open({
          title: `💱 Offre commerciale — ${this.aiPlayers[aiId]?.name}`,
          body: `<p>Proposition d'échange :<br/>
            Ils offrent : <strong>${JSON.stringify(offer)}</strong><br/>
          </p>`,
          buttons: [
            { label: 'Refuser', class: 'secondary', action: () => this.diplomacy.rejectOffer(aiId) },
            {
              label: 'Accepter', class: 'primary', action: () => {
                const rewards = this.diplomacy.acceptOffer(aiId);
                if (rewards) this.resources.add(rewards);
              }
            },
          ],
        });
      }
    });

    // Combat events
    eventBus.on('combat:started', () => this.combatUI.show());

    // Diplomatie : guerre déclarée → proposer combat si armée disponible
    eventBus.on('diplomacy:war', ({ aiId }) => {
      if (this.army.length > 0) {
        setTimeout(() => {
          this.modal.confirm(
            `⚔️ ${this.aiPlayers[aiId]?.name} déclare la guerre !`,
            `Ils s'approchent avec leurs troupes. Défendez-vous maintenant ?`,
            () => {
              const enemyArmy = this.aiPlayers[aiId].generateBattleArmy();
              this.combat.startBattle([...this.army], enemyArmy);
            }
          );
        }, 500);
      }
    });

    // Bouton Diplomatie
    document.getElementById('btn-diplomacy')?.addEventListener('click', () => {
      const el = document.getElementById('diplomacy-panel');
      if (el && !el.classList.contains('hidden')) {
        this.diplomacyPanel.close();
      } else {
        this.diplomacyPanel.open(this.aiPlayers);
      }
    });

    // Bouton Armée
    document.getElementById('btn-army')?.addEventListener('click', () => {
      const el = document.getElementById('army-panel');
      if (el && !el.classList.contains('hidden')) {
        this.armyPanel.close();
      } else {
        this.armyPanel.open(this.army, this.unlockedUnits, this.currentAge);
      }
    });

    // Recrutement d'une unité
    eventBus.on('army:recruit', ({ unitTypeId, sourceBuilding }) => {
      const def = UNIT_TYPES[unitTypeId];
      if (!def) return;
      const recruitCost = { ...def.cost };
      if (this.playerMods?.recruitFoodMult && recruitCost.food) {
        recruitCost.food = Math.ceil(recruitCost.food * this.playerMods.recruitFoodMult);
      }
      if (!this.resources.canAfford(recruitCost)) {
        eventBus.emit('notification', { message: '❌ Ressources insuffisantes.', type: 'danger' });
        return;
      }
      this.resources.spend(recruitCost);
      const unit = new Unit(unitTypeId, 'player');
      this.army.push(unit);
      this.armyPanel.updateArmy(this.army);

      // Spawn on world map near barracks (or at center if no barracks)
      let spawnCol = Math.floor(GRID_COLS / 2), spawnRow = Math.floor(GRID_ROWS / 2);
      if (sourceBuilding) {
        spawnCol = sourceBuilding.col + 1;
        spawnRow = sourceBuilding.row + 1;
      } else {
        // Find the first barracks building
        for (const b of this.world.buildings.values()) {
          const bDef = BUILDINGS[b.typeId];
          if (bDef?.category === 'military') {
            spawnCol = b.col + 1;
            spawnRow = b.row + 1;
            sourceBuilding = b;
            break;
          }
        }
      }
      const mapUnit = this.mapUnits.spawnUnit(unitTypeId, spawnCol, spawnRow, 'player');
      // Apply rally point if barracks has one
      if (sourceBuilding) this.mapUnits.applyRallyPoint(mapUnit, sourceBuilding.id, this.world);

      eventBus.emit('notification', { message: `✅ ${def.name} recruté(e) !`, type: 'success' });
      eventBus.emit('resources:updated', this.resources.getSnapshot());
    });

    // Congédier une unité
    eventBus.on('army:dismiss', ({ unitId }) => {
      this.army = this.army.filter(u => u.id !== unitId);
      this.armyPanel.updateArmy(this.army);
      // Remove the corresponding map unit (match by typeId order, simplistic)
      const mapUnit = this.mapUnits.units.find(mu => mu.owner === 'player');
      if (mapUnit) this.mapUnits.removeUnit(mapUnit.id);
      eventBus.emit('notification', { message: '👋 Unité congédiée.', type: '' });
    });

    // Lancer un combat contre une IA
    eventBus.on('army:attack', ({ aiId }) => {
      const ai = this.aiPlayers[aiId];
      if (!ai) return;
      const enemyArmy = ai.generateBattleArmy();
      eventBus.emit('notification', {
        message: `⚔️ Bataille contre ${ai.name} !`,
        type: 'danger',
      });
      this.combat.startBattle([...this.army], enemyArmy);
    });

    // Après une victoire en combat : mettre à jour l'armée (unités survivantes)
    eventBus.on('combat:victory', ({ playerUnits }) => {
      // Garder les survivants dans l'armée
      const survivorIds = new Set(playerUnits.map(u => u.id));
      this.army = this.army.filter(u => survivorIds.has(u.id));
      // Mettre à jour les HP / XP / level des survivants depuis les objets de combat
      for (const combatUnit of playerUnits) {
        const armyUnit = this.army.find(u => u.id === combatUnit.id);
        if (armyUnit) {
          armyUnit.hp = combatUnit.hp;
          armyUnit.xp = combatUnit.xp;
          armyUnit.level = combatUnit.level;
          armyUnit.xpToNext = combatUnit.xpToNext;
          armyUnit.maxHp = combatUnit.maxHp;
          armyUnit.maxAp = combatUnit.maxAp;
        }
      }
    });

    // Particules d'or
    eventBus.on('fx:goldParticles', ({ x, y, amount }) => {
      this._spawnGoldParticles(x, y, amount);
    });

    // Effets de combat sur la map
    eventBus.on('fx:damage', ({ col, row, amount, color }) => {
      const pos = this.world.grid.tileToScreen(col, row);
      const screenPos = this.camera.worldToScreen(pos.x, pos.y);
      this._spawnDamageText(screenPos.x, screenPos.y, amount, color);
    });

    eventBus.on('fx:death', ({ col, row }) => {
      const pos = this.world.grid.tileToScreen(col, row);
      const screenPos = this.camera.worldToScreen(pos.x, pos.y);
      this._spawnDeathParticles(screenPos.x, screenPos.y);
    });

    // Clic droit : point de ralliement ou déplacement unité
    eventBus.on('rightclick', (mouse) => {
      if (this.combat.active) return;
      const worldPos = this.camera.screenToWorld(mouse.x, mouse.y);
      const { col, row } = this.world.grid.screenToTile(worldPos.x, worldPos.y);
      if (!this.world.grid.isValid(col, row)) return;

      // Move selected unit on right-click
      const selected = this.mapUnits.selectedUnit;
      if (selected) {
        this.mapUnits.moveSelectedTo(col, row, this.world);
        return;
      }

      // Set rally point if a military building is selected
      if (this.selectedBuilding) {
        const def = BUILDINGS[this.selectedBuilding.typeId];
        if (def?.category === 'military') {
          this.mapUnits.setRallyPoint(this.selectedBuilding.id, col, row);
          return;
        }
      }
    });

    // WASD / flèches — mouvement caméra
    this._keys = new Set();
    window.addEventListener('keydown', e => {
      this._keys.add(e.key);
      if (e.key === 'Escape') {
        this.placementMode = null;
        this.world.clearHighlights();
        this.canvas.style.cursor = 'grab';
      }
    });
    window.addEventListener('keyup', e => this._keys.delete(e.key));
  }

  // ── TICK LOGIQUE ───────────────────────────────────────────────────
  _onTick(turn) {
    const buildings = Array.from(this.world.buildings.values());

    // Recalcul et production
    this.events.nextTurn();
    this.diplomacy.nextTurn();
    this.resources.setEventModifiers(this.events.getModifiers());
    this.resources.recalculate(buildings, this.population.population);
    this.resources.tick();
    // Sync villagers with current buildings
    this.villagers.syncWithWorld(buildings, this.world);
    this.population.recalculateMax(buildings);
    this.population.tick(this.resources.resources);
    this.research.recalculate(buildings);
    this.research.tick();
    this.mapUnits.defenseRating = this.resources.defenseRating;

    // Vérifier passage d'ère
    this._checkAgeAdvance();

    // Quêtes
    this.quests.updateBuildingInfo(buildings.map(b => b.serialize()));
    this.quests.updateArmySize(this.army.length);
    this.quests.checkAll(this.currentAge);

    // IA
    for (const ai of this.aiPlayers) {
      ai.tickProduction();
      ai.buildOnTurn(turn, this.world, Building, BUILDINGS);
      const actions = ai.makeDecision(
        this.resources.resources,
        this.population.population,
        this.diplomacy,
        turn
      );
      if (actions) {
        for (const action of actions) {
          if (!action) continue;
          if (action.type === 'attack') {
            this.diplomacy.receiveWarDeclaration(action.aiId);
          } else if (action.type === 'recruit') {
            // Spawn AI unit on map
            const ai = this.aiPlayers[action.aiId];
            if (ai && ai.territory) {
              const spawnCol = ai.territory.col + Math.floor(ai.territory.size / 2);
              const spawnRow = ai.territory.row + Math.floor(ai.territory.size / 2);
              const mu = this.mapUnits.spawnUnit(action.unitType, spawnCol, spawnRow, `ai_${ai.id}`);

              // Basic AI strategy: if at war, move towards player center
              const rel = this.diplomacy.getRelation(ai.id);
              if (rel.state === 'war') {
                mu.path = Pathfinding.findPath(mu.col, mu.row, Math.floor(GRID_COLS / 2), Math.floor(GRID_ROWS / 2), this.world, mu.owner);
                if (mu.path.length > 0) mu.state = 'moving';
              }
            }
          } else if (action.type === 'trade_offer') {
            this.diplomacy.receiveTradeOffer(action.aiId, { gold: 30 });
          }
        }
      }
    }

    // UI
    this.hud.updateTurn(turn);
    this._updateRivalsHUD();
    if (this.research.currentResearch) {
      const tech = TECHNOLOGIES[this.research.currentResearch];
      this.hud.updateResearchDisplay(tech.name, this.research.getProgressPercent());
    } else {
      this.hud.updateResearchDisplay(null, 0);
    }

    // Alertes ressources critiques
    this._checkResourceWarnings();

    // Vérifier défaite (Population)
    if (this.population.population === 0) {
      this.modal.showDefeat('Votre peuple a disparu. La famine a tout emporté.');
      return;
    }

    // Vérifier défaite (Capitale)
    const playerHasCapital = buildings.some(b => b.owner === 'player' && b.typeId === 'capital');
    if (!playerHasCapital && turn > 10) {
      this.modal.showDefeat('Votre Capitale a été détruite ! Votre empire s\'effondre.');
      return;
    }

    // Victoire Économique
    if (this.currentAge === 'industrial' && this.resources.resources.gold.amount >= 5000) {
      this.modal.showVictory(turn, this.population.population, 'Victoire Économique (Âge Industriel + 5000 Or)');
      return;
    }

    // Victoire Militaire
    if (this.aiPlayers.length > 0 && turn > 10) {
      let allAiCapitalsDestroyed = true;
      for (const ai of this.aiPlayers) {
        const hasCapital = buildings.some(b => b.owner === `ai_${ai.id}` && b.typeId === 'capital');
        if (hasCapital) {
          allAiCapitalsDestroyed = false;
          break;
        }
      }
      if (allAiCapitalsDestroyed) {
        this.modal.showVictory(turn, this.population.population, 'Victoire Militaire (Capitales ennemies détruites)');
        return;
      }
    }

    // Victoire par Merveille / Objectifs
    const wonderBuilt = buildings.find(b => b.owner === 'player' && BUILDINGS[b.typeId]?.unique);
    if (wonderBuilt) {
      if (!this._wonderStartTurn) this._wonderStartTurn = turn;
      const turnsSurvived = turn - this._wonderStartTurn;
      if (turnsSurvived >= 10) {
        this.modal.showVictory(turn, this.population.population, 'Victoire Merveilleuse (Survie de la Merveille)');
        return;
      } else {
        this.hud.updateObjective(`Défendez votre Merveille ! (${10 - turnsSurvived} tours restants)`);
      }
    } else {
      this._wonderStartTurn = null;
      if (this.currentAge !== 'industrial') {
        this.hud.updateObjective('Atteignez l\'Âge Industriel ou détruisez les Capitale IA');
      } else {
        this.hud.updateObjective('Amassez 5000 Or ou détruisez les Capitale IA');
      }
    }

    // Événements aléatoires
    this.events.tick(turn, this.modal);

    // Auto-save
    this.save.tick();

    // Update fog of war
    this.fog.update(
      Array.from(this.world.buildings.values()),
      this.mapUnits.units
    );

    // Rafraîchir tech tree si ouvert
    if (!document.getElementById('tech-panel').classList.contains('hidden')) {
      this.techTree.render();
    }
  }

  // ── RECALCUL TOTAL ─────────────────────────────────────────────────
  _recalculate() {
    const buildings = Array.from(this.world.buildings.values());
    this.resources.setEventModifiers(this.events.getModifiers());
    this.resources.recalculate(buildings, this.population.population);
    this.population.recalculateMax(buildings);
    this.research.recalculate(buildings);
    this._checkAgeAdvance();

    eventBus.emit('resources:updated', this.resources.getSnapshot());
    eventBus.emit('population:updated', {
      population: this.population.population,
      max: this.population.maxPopulation,
    });
  }

  // ── PASSAGE D'ÈRE ──────────────────────────────────────────────────
  _checkAgeAdvance() {
    const techCount = this.research.acquired.size;
    const pop = this.population.population;
    const ageOrder = AGES.map(a => a.id);
    const currentIdx = ageOrder.indexOf(this.currentAge);

    for (let i = currentIdx + 1; i < AGES.length; i++) {
      const age = AGES[i];
      if (pop >= age.requirement.population && techCount >= age.requirement.tech) {
        this.currentAge = age.id;
        this.hud.updateAge(age.id);
        this.buildMenu.setAge(age.id);
        eventBus.emit('notification', {
          message: `🌟 Nouvelle ère : ${age.name} !`,
          type: 'gold',
        });
        eventBus.emit('age:advanced', { age: age.id });
        // Mettre à jour l'ère des IA
        for (const ai of this.aiPlayers) ai.age = age.id;
      } else {
        break; // Les ères sont séquentielles
      }
    }

    this.hud.updateAge(this.currentAge);
  }

  // ── CLIC CANVAS ────────────────────────────────────────────────────
  _handleCanvasClick(mouse) {
    const worldPos = this.camera.screenToWorld(mouse.x, mouse.y);
    const { col, row } = this.world.grid.screenToTile(worldPos.x, worldPos.y);

    if (!this.world.grid.isValid(col, row)) return;

    // Handle map unit interaction
    if (!this.placementMode && !this.combat.active) {
      // If a unit is selected, move it or attack
      const selected = this.mapUnits.selectedUnit;
      if (selected) {
        // Check if clicking on AI territory
        let clickedAI = null;
        for (const ai of this.aiPlayers) {
          if (ai.territory && this._isInTerritory(col, row, ai.territory)) {
            clickedAI = ai;
            break;
          }
        }
        if (clickedAI && !this.diplomacy.isAtWar(clickedAI.id)) {
          this.diplomacy.receiveWarDeclaration(clickedAI.id);
          eventBus.emit('notification', { message: `⚔️ Vous envahissez le territoire de ${clickedAI.name} !`, type: 'danger' });
          this.mapUnits.deselect();
          return;
        }
        // Move unit
        this.mapUnits.moveSelectedTo(col, row, this.world);
        this.mapUnits.deselect();
        return;
      }

      // Try to select a unit at the clicked tile
      if (this.mapUnits.trySelect(col, row)) {
        this.selectedBuilding = null;
        this.infoPanel.close();
        eventBus.emit('notification', { message: `🎯 Unité sélectionnée — cliquez sur une case pour la déplacer`, type: '' });
        return;
      }
    }

    if (this.placementMode) {
      // Placement d'un bâtiment
      if (this.world.canPlaceBuilding(col, row, this.placementMode)) {
        const buildCost = {};
        for (const [k, v] of Object.entries(this.placementMode.cost)) {
          buildCost[k] = Math.ceil(v * (this.playerMods.buildCostMult || 1));
        }
        if (!this.resources.canAfford(buildCost)) {
          eventBus.emit('notification', { message: `❌ Ressources insuffisantes.`, type: 'danger' });
          return;
        }
        this.resources.spend(buildCost);
        const bId = this.world.placeBuilding(col, row, this.placementMode, Building);
        if (bId !== null) {
          const def = this.placementMode;
          // Débloquer unités du bâtiment
          if (def.unlockUnits) {
            for (const uid of def.unlockUnits) this.unlockedUnits.add(uid);
            // Débloquer l'unité unique de la civilisation (Ère Fer+)
            const civ = CIVILIZATIONS[this.playerCiv];
            if (civ && civ.uniqueUnit && !this.unlockedUnits.has(civ.uniqueUnit)) {
              if (['iron', 'medieval', 'industrial'].includes(this.currentEra)) {
                this.unlockedUnits.add(civ.uniqueUnit);
                eventBus.emit('notification', {
                  message: `🎖️ UNITÉ UNIQUE DÉBLOQUÉE : ${UNIT_TYPES[civ.uniqueUnit].name} !`,
                  type: 'gold'
                });
              }
            }
          }
          // Tracker les merveilles
          if (def.unique) {
            this._builtWonders.add(def.id);
            eventBus.emit('notification', {
              message: `✨ MERVEILLE CONSTRUITE : ${def.name} !`,
              type: 'gold',
            });
          }
          this._recalculate();
          eventBus.emit('notification', {
            message: `✅ ${this.placementMode.name} construit !`,
            type: 'success',
          });
          // Particules d'or
          const { x, y } = this.camera.worldToScreen(worldPos.x, worldPos.y);
          this._spawnGoldParticles(x, y, 8);
        }
        this.placementMode = null;
        this.canvas.style.cursor = 'grab';
        this.world.clearHighlights();
      } else {
        eventBus.emit('notification', { message: `❌ Emplacement invalide.`, type: 'danger' });
      }
      return;
    }

    // Sélection d'un bâtiment existant
    const building = this.world.getBuildingAt(col, row);
    if (building) {
      this.selectedBuilding = building;
      this.infoPanel.showBuilding(building);
    } else {
      if (this.selectedBuilding) {
        this.selectedBuilding = null;
        this.infoPanel.close();
      }
    }
  }

  // ── PARTICULES D'OR ────────────────────────────────────────────────
  _spawnGoldParticles(screenX, screenY, count) {
    for (let i = 0; i < count; i++) {
      this._particles.push({
        x: screenX + (Math.random() - 0.5) * 30,
        y: screenY,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -1.5 - Math.random() * 2,
        life: 1,
        size: 4 + Math.random() * 4,
        color: `hsl(${40 + Math.random() * 20},90%,60%)`,
      });
    }
  }

  _spawnDamageText(x, y, amount, color) {
    this._particles.push({
      x, y: y - 10,
      vx: (Math.random() - 0.5) * 0.5,
      vy: -1.2,
      life: 1.2,
      text: `-${amount}`,
      color: color || '#FF3333',
      fontSize: 16
    });
  }

  _spawnDeathParticles(x, y) {
    for (let i = 0; i < 12; i++) {
      this._particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 3,
        vy: (Math.random() - 0.5) * 3,
        life: 0.8,
        size: 2 + Math.random() * 3,
        color: '#666666'
      });
    }
  }

  // ── TUTORIAL ───────────────────────────────────────────────────────
  _showTutorial() {
    this.modal.open({
      title: '🏛️ Bienvenue dans ÆTHER EMPIRE',
      body: `
        <div style="line-height:1.7;font-size:14px;">
          <p style="color:var(--gold);font-family:'Cinzel',serif;margin-bottom:14px;font-size:15px;">
            Bâtissez une civilisation depuis l'Âge de Pierre jusqu'à l'Âge Industriel — et conquérez vos voisins en combat tactique !
          </p>

          <h3 class="section-title">🚀 Démarrage (faire en premier)</h3>
          <div class="info-row"><span class="label">1. Construire</span><span class="value">⚒️ Construire → <strong>Tente</strong> (population) + <strong>Champ</strong> (nourriture) sur cases vertes</span></div>
          <div class="info-row"><span class="label">2. Avancer</span><span class="value">⏩ Fin de Tour ou attendre 30s — les ressources se génèrent</span></div>
          <div class="info-row"><span class="label">3. Rechercher</span><span class="value">🔬 Recherche → cliquer une technologie verte pour l'activer</span></div>
          <div class="info-row"><span class="label">4. Grandir</span><span class="value">Plus de population + techs = nouvelle ère débloquée automatiquement</span></div>

          <h3 class="section-title">⚔️ Armée et Combat</h3>
          <div class="info-row"><span class="label">Recruter</span><span class="value">⚔️ Armée → onglet Recruter → payer les ressources pour une unité</span></div>
          <div class="info-row"><span class="label">Attaquer</span><span class="value">⚔️ Armée → "Attaquer [IA]" → combat tactique au tour par tour</span></div>
          <div class="info-row"><span class="label">En combat</span><span class="value">Sélectionne un sort (bas) → clique sur un ennemi (zone rouge) pour attaquer</span></div>
          <div class="info-row"><span class="label">Déplacer</span><span class="value">Sans sort sélectionné : clique une case bleue pour déplacer ton unité (PM)</span></div>
          <div class="info-row"><span class="label">AoE</span><span class="value">Survole le canvas avec un sort sélectionné pour prévisualiser la zone touchée</span></div>
          <div class="info-row"><span class="label">XP</span><span class="value">Chaque dégât rapporte de l'XP — level up = +HP +PA pour l'unité</span></div>

          <h3 class="section-title">🗺️ Navigation</h3>
          <div class="info-row"><span class="label">Carte</span><span class="value">Clic-glisser ou <kbd>WASD</kbd> / <kbd>↑↓←→</kbd> pour se déplacer</span></div>
          <div class="info-row"><span class="label">Zoom</span><span class="value">Molette de souris ou touches <kbd>+</kbd> / <kbd>-</kbd></span></div>
          <div class="info-row"><span class="label">Minimap</span><span class="value">Cliquer sur la carte (bas gauche) pour aller directement à cet endroit</span></div>
          <div class="info-row"><span class="label">Annuler</span><span class="value"><kbd>Échap</kbd> pour annuler un placement de bâtiment</span></div>

          <h3 class="section-title">🌍 Terrains</h3>
          <div class="info-row"><span class="label">🟩 Herbe / Fertile</span><span class="value">Constructible — idéal pour tous les bâtiments</span></div>
          <div class="info-row"><span class="label">🌲 Forêt</span><span class="value">Non constructible — Scierie à proximité booste la prod de bois</span></div>
          <div class="info-row"><span class="label">⛰️ Montagne</span><span class="value">Non constructible — Mine à proximité booste pierre et fer</span></div>

          <h3 class="section-title">💡 Affinités élémentaires</h3>
          <div class="info-row"><span class="label" style="color:#FF6432">Force</span><span class="value">Fort contre Agilité — Faible contre Intel</span></div>
          <div class="info-row"><span class="label" style="color:#32C864">Agilité</span><span class="value">Fort contre Chance — Faible contre Force</span></div>
          <div class="info-row"><span class="label" style="color:#FFD050">Chance</span><span class="value">Fort contre Intel — Faible contre Agilité</span></div>
          <div class="info-row"><span class="label" style="color:#6496FF">Intel</span><span class="value">Fort contre Force — Faible contre Chance</span></div>
        </div>
      `,
      buttons: [
        {
          label: '📜 Quêtes', class: 'secondary', action: () => {
            document.getElementById('btn-quests')?.click();
          }
        },
        {
          label: '⚒️ Commencer à construire !', class: 'primary', action: () => {
            document.getElementById('btn-build')?.click();
          }
        },
      ],
    });
    eventBus.emit('notification', { message: '🏛️ Bienvenue ! Lisez le tutoriel, puis construisez une Tente et un Champ.', type: 'gold' });
  }

  // ── ALERTES RESSOURCES ──────────────────────────────────────────────
  _checkResourceWarnings() {
    const snap = this.resources.getSnapshot();
    const pop = this.population.population;
    if (!snap || pop === 0) return;

    const food = snap.food?.amount ?? 0;
    const happiness = snap.happiness?.amount ?? 100;
    const foodNet = snap.food?.production - (snap.food?.consumption ?? 0);

    // Nourriture critique
    if (food < 30) {
      this.hud.setResourceState('food', 'danger');
      if (food < 10) eventBus.emit('notification', { message: '☠️ FAMINE IMMINENTE — construisez des Champs !', type: 'danger' });
    } else if (food < 100 || foodNet < 0) {
      this.hud.setResourceState('food', 'warning');
    } else {
      this.hud.setResourceState('food', 'normal');
    }

    // Bonheur bas
    if (happiness < 20) {
      this.hud.setResourceState('happiness', 'danger');
    } else if (happiness < 40) {
      this.hud.setResourceState('happiness', 'warning');
    } else {
      this.hud.setResourceState('happiness', 'normal');
    }
  }

  // ── UPDATE ─────────────────────────────────────────────────────────
  _update(dt) {
    // Mouvement caméra WASD / flèches (désactivé en combat)
    if (!this.combat.active && this._keys) {
      const speed = 6 / this.camera.zoom;
      if (this._keys.has('w') || this._keys.has('W') || this._keys.has('ArrowUp'))
        this.camera.y -= speed;
      if (this._keys.has('s') || this._keys.has('S') || this._keys.has('ArrowDown'))
        this.camera.y += speed;
      if (this._keys.has('a') || this._keys.has('A') || this._keys.has('ArrowLeft'))
        this.camera.x -= speed;
      if (this._keys.has('d') || this._keys.has('D') || this._keys.has('ArrowRight'))
        this.camera.x += speed;
      if (this._keys.has('+') || this._keys.has('='))
        this.camera.zoomAt(this.renderer.width / 2, this.renderer.height / 2, 1);
      if (this._keys.has('-'))
        this.camera.zoomAt(this.renderer.width / 2, this.renderer.height / 2, -1);
      this.camera.clamp();
    }

    // Map units movement
    if (!this.combat.active) {
      this.mapUnits.tick(dt);
      this.villagers.tick(dt, this.world);

      // Update fog of war in real-time
      this.fog.update(
        Array.from(this.world.buildings.values()),
        this.mapUnits.units
      );
    }

    // Mise à jour particules
    this._particles = this._particles.filter(p => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04; // gravité
      p.life -= 0.02;
      return p.life > 0;
    });

    // Mise à jour timer HUD
    const secsLeft = this.loop.timeToNextTick();
    this.hud.updateTimer(secsLeft, this.loop.tickInterval / 1000);

    // Rendu combat si actif
    if (this.combat.active) {
      this.combat.render();
    }
  }

  _isInTerritory(col, row, territory) {
    return col >= territory.col && col < territory.col + territory.size
      && row >= territory.row && row < territory.row + territory.size;
  }

  // ── RENDER ─────────────────────────────────────────────────────────
  _render(dt) {
    const ctx = this.renderer.ctx;
    this.renderer.clear();
    this.camera.apply(ctx);

    const time = performance.now();
    const mouseWorld = this.camera.screenToWorld(
      this.input.mouse.x,
      this.input.mouse.y
    );

    // Rendu monde
    this.world.render(
      ctx,
      this.camera,
      this.selectedBuilding,
      this.placementMode,
      this.placementMode ? mouseWorld : null,
      time,
      this.aiPlayers
    );

    // Overlay de sélection bâtiment
    if (this.selectedBuilding) {
      this._renderSelectionRing(ctx, this.selectedBuilding, time);
    }

    // Fog of war overlay (after buildings, before units and villagers)
    const gCols = this.world.tiles.length;
    const gRows = gCols > 0 ? this.world.tiles[0].length : 0;
    this.fog.renderOverlay(ctx, this.world.grid, gCols, gRows);

    // Villagers (visible above fog)
    this.villagers.render(ctx);

    // Render map units on world (over fog)
    this.mapUnits.render(ctx, this.world.grid, this.fog);

    this.camera.reset(ctx);

    // Particules (coordonnées écran)
    for (const p of this._particles) {
      ctx.globalAlpha = p.life;
      if (p.text) {
        ctx.font = `bold ${p.fontSize || 14}px 'JetBrains Mono'`;
        ctx.fillStyle = p.color;
        ctx.textAlign = 'center';
        ctx.fillText(p.text, p.x, p.y);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Minimap
    this._renderMinimap();
  }

  // ── MINIMAP ─────────────────────────────────────────────────────────
  _renderMinimap() {
    const mc = this._minimapCtx;
    if (!mc) return;

    const ts = 4; // pixels par tile
    const cols = this.world.tiles.length;
    const rows = cols > 0 ? this.world.tiles[0].length : 0;
    if (cols === 0) return;
    mc.clearRect(0, 0, cols * ts, rows * ts);

    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) {
        const fogState = this.fog.getState(col, row);
        if (fogState === 'hidden') {
          mc.fillStyle = '#080A12';
          mc.fillRect(col * ts, row * ts, ts, ts);
          continue;
        }

        const tile = this.world.getTile(col, row);
        if (!tile) continue;
        
        let color = tile.terrain.color;
        if (fogState === 'explored') {
          // Griser la zone explorée mais hors vue
          color = '#2A2D3A';
        }
        mc.fillStyle = color;
        mc.fillRect(col * ts, row * ts, ts, ts);

        if (tile.buildingId !== null && fogState === 'visible') {
          const b = this.world.buildings.get(tile.buildingId);
          if (b) {
            const bDef = BUILDINGS[b.typeId];
            if (bDef?.unique) {
              mc.fillStyle = '#FFD700'; // Or pour les merveilles
            } else if (b.owner === 'player') {
              mc.fillStyle = '#4A90E2'; // Bleu pour le joueur
            } else {
              mc.fillStyle = '#E84B4B'; // Rouge pour l'IA
            }
            mc.fillRect(col * ts + 1, row * ts + 1, ts - 2, ts - 2);
          }
        }
      }
    }

    // Viewport indicateur (position caméra sur la mini-map)
    const camX = this.camera.x;
    const camY = this.camera.y;
    const camZoom = this.camera.zoom;
    const grid = this.world.grid;
    const vW = this.renderer.width / camZoom;
    const vH = this.renderer.height / camZoom;

    // Convertir coin haut-gauche et bas-droit du viewport en tiles
    const topLeft  = grid.screenToTile(camX, camY);
    const botRight = grid.screenToTile(camX + vW, camY + vH);

    mc.strokeStyle = 'rgba(232, 184, 75, 1.0)';
    mc.lineWidth = 2;
    mc.strokeRect(
      topLeft.col * ts, topLeft.row * ts,
      (botRight.col - topLeft.col) * ts,
      (botRight.row - topLeft.row) * ts
    );
  }

  // ── MINIMAP CLICK ───────────────────────────────────────────────────
  _bindMinimapClick() {
    if (!this._minimapCanvas) return;
    this._minimapCanvas.style.cursor = 'pointer';
    this._minimapCanvas.addEventListener('click', (e) => {
      const rect = this._minimapCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const TILE_SIZE = 4; // pixels par tile sur la minimap
      const col = Math.floor(mx / TILE_SIZE);
      const row = Math.floor(my / TILE_SIZE);
      const { x, y } = this.world.grid.tileToScreen(col, row);
      this.camera.centerOn(x, y);
    });
  }

  _renderSelectionRing(ctx, building, time) {
    const def = BUILDINGS[building.typeId];
    if (!def) return;
    // Le bâtiment lui-même gère le halo de sélection dans Building.render()
    // On peut ajouter un indicateur global ici si besoin
  }

  /** Événement : Invasion de pillards */
  _spawnBarbarianRaiders() {
    const capital = this.world.buildings.find(b => b.def.id === 'capital');
    if (!capital) return;

    for (let i = 0; i < 3; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 6 + Math.random() * 4;
      const tc = Math.round(capital.col + Math.cos(angle) * dist);
      const tr = Math.round(capital.row + Math.sin(angle) * dist);
      
      if (this.world.isWalkable(tc, tr)) {
        this.mapUnits.spawnUnit('warrior', 'ai', tc, tr, this.world);
      }
    }
  }

  /** Événement : Impact de météorite */
  _handleMeteorImpact() {
    // Choisir un bâtiment au hasard (pas le capital si possible)
    const targets = this.world.buildings.filter(b => b.def.id !== 'capital');
    if (targets.length > 0) {
      const b = targets[Math.floor(Math.random() * targets.length)];
      // Détruire ou endommager (ici destruction simple pour l'effet "Wahou/Aïe")
      eventBus.emit('notification', { message: `☄️ Le bâtiment ${b.def.name} a été pulvérisé !`, type: 'danger' });
      this.world.removeBuilding(b.col, b.row);
      // VFX
      const { x, y } = this.camera.worldToScreen(b.worldX, b.worldY);
      if (this.particles) {
        for (let i = 0; i < 20; i++) this.particles.createSpark(x, y, '#FF4400');
        for (let i = 0; i < 10; i++) this.particles.createSmoke(x, y);
      }
    }
  }
}

// ────────────────────────────────────────────────────────────────────
// LANCEMENT
// ────────────────────────────────────────────────────────────────────
const game = new Game();
game.init();

// Exposer pour debug
window._game = game;
