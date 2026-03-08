/**
 * main.js — Point d'entrée, assemblage et game loop
 */

// ── Engine ──────────────────────────────────────────────────────────
import { GameLoop }      from './engine/GameLoop.js';
import { Renderer }      from './engine/Renderer.js';
import { Camera }        from './engine/Camera.js';
import { InputManager }  from './engine/InputManager.js';
import { eventBus }      from './engine/EventBus.js';

// ── World ────────────────────────────────────────────────────────────
import { World }         from './world/World.js';
import { IsometricGrid, TILE_W, TILE_H, GRID_COLS, GRID_ROWS } from './world/IsometricGrid.js';

// ── Entities ─────────────────────────────────────────────────────────
import { Building }      from './entities/Building.js';
import { Unit }          from './entities/Unit.js';

// ── Data ─────────────────────────────────────────────────────────────
import { BUILDINGS }     from './data/buildings.js';
import { UNIT_TYPES }    from './data/units.js';
import { TECHNOLOGIES }  from './data/technologies.js';

// ── Systems ──────────────────────────────────────────────────────────
import { ResourceSystem }    from './systems/ResourceSystem.js';
import { PopulationSystem }  from './systems/PopulationSystem.js';
import { ResearchSystem }    from './systems/ResearchSystem.js';
import { CombatSystem }      from './systems/CombatSystem.js';
import { DiplomacySystem }   from './systems/DiplomacySystem.js';
import { QuestSystem }       from './systems/QuestSystem.js';
import { SaveSystem }        from './systems/SaveSystem.js';

// ── AI ───────────────────────────────────────────────────────────────
import { AIPlayer }      from './ai/AIPlayer.js';

// ── UI ───────────────────────────────────────────────────────────────
import { HUD, AGE_NAMES }         from './ui/HUD.js';
import { BuildMenu }      from './ui/BuildMenu.js';
import { TechTree }       from './ui/TechTree.js';
import { InfoPanel }      from './ui/InfoPanel.js';
import { CombatUI }       from './ui/CombatUI.js';
import { QuestsPanel }    from './ui/QuestsPanel.js';
import { NotificationSystem } from './ui/NotificationSystem.js';
import { Modal }          from './ui/Modal.js';

// ────────────────────────────────────────────────────────────────────
// DÉFINITION DES ÈRES
// ────────────────────────────────────────────────────────────────────
const AGES = [
  { id: 'stone',      name: 'Âge de Pierre',   requirement: { population: 0,   tech: 0  } },
  { id: 'bronze',     name: 'Âge du Bronze',   requirement: { population: 50,  tech: 5  } },
  { id: 'iron',       name: 'Âge du Fer',      requirement: { population: 150, tech: 15 } },
  { id: 'medieval',   name: 'Âge Médiéval',    requirement: { population: 400, tech: 30 } },
  { id: 'industrial', name: 'Âge Industriel',  requirement: { population: 800, tech: 50 } },
];

// ────────────────────────────────────────────────────────────────────
// GAME CLASS
// ────────────────────────────────────────────────────────────────────
class Game {
  constructor() {
    // Engine
    this.canvas   = document.getElementById('game-canvas');
    this.renderer = new Renderer(this.canvas);
    this.camera   = new Camera(this.renderer.width, this.renderer.height);
    this.input    = new InputManager(this.canvas, this.camera);
    this.loop     = new GameLoop();

    // World
    this.world = new World();

    // Systems
    this.resources  = new ResourceSystem();
    this.population = new PopulationSystem();
    this.research   = new ResearchSystem();
    this.combat     = new CombatSystem();
    this.diplomacy  = new DiplomacySystem();

    // Army
    this.army = [];
    this.unlockedUnits = new Set(['warrior']); // unités débloquées

    // État général
    this.currentAge  = 'stone';
    this.placementMode = null; // building def en cours de placement
    this.selectedBuilding = null;

    // AI (3 voisins)
    this.aiPlayers = [
      new AIPlayer(0, 'builder',    'normal'),
      new AIPlayer(1, 'military',   'normal'),
      new AIPlayer(2, 'commercial', 'easy'),
    ];
    for (const ai of this.aiPlayers) this.diplomacy.addRelation(ai.id);

    // Effets particules
    this._particles = [];

    // UI
    this.notifications = new NotificationSystem();
    this.modal      = new Modal();
    this.hud        = new HUD();
    this.buildMenu  = new BuildMenu(this.resources, this.research);
    this.techTree   = new TechTree(this.research);
    this.infoPanel  = new InfoPanel(this.resources);
    this.combatUI   = new CombatUI(this.combat);
    this.questsPanel = null; // init après quest system

    // Quest system (dépend des autres systèmes)
    this.quests = new QuestSystem(this.resources, this.population, this.research, this.combat);
    this.questsPanel = new QuestsPanel(this.quests);

    // Save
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
          () => { this._newGame(); resolve(); }
        );
      });
    } else {
      this._newGame();
    }

    this.loop.start(
      (dt) => this._update(dt),
      (dt) => this._render(dt)
    );
  }

  _newGame() {
    this.world.generate();
    const center = this.world.grid.getCenter();
    this.camera.centerOn(center.x, center.y);
    this.camera.zoom = 0.8;
    this._recalculate();

    // Minimap init
    this._minimapCanvas = document.getElementById('minimap');
    this._minimapCtx = this._minimapCanvas?.getContext('2d') || null;

    this._showTutorial();
  }

  _loadGame() {
    const data = this.save.load();
    if (!data) { this._newGame(); return; }

    this.world.restore(data.world, Building);
    this.resources.restore(data.resources);
    this.population.restore(data.population);
    this.research.restore(data.research);
    this.combat.restore(data.combat);
    this.diplomacy.restore(data.diplomacy);
    this.quests.restore(data.quests);
    this.currentAge = data.currentAge || 'stone';
    this.loop.turn  = data.turn || 0;
    if (data.army) {
      this.army = data.army.map(u => Unit.deserialize(u));
    }
    this._recalculate();

    const center = this.world.grid.getCenter();
    this.camera.centerOn(center.x, center.y);
    this.camera.zoom = 0.8;

    // Minimap init
    this._minimapCanvas = document.getElementById('minimap');
    this._minimapCtx = this._minimapCanvas?.getContext('2d') || null;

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
    });

    // Sélection bâtiment à placer
    eventBus.on('build:selected', ({ buildingDef }) => {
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
      const panels = ['build-menu', 'tech-panel', 'quests-panel', 'info-panel'];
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

    // Victoire
    eventBus.on('game:victory', () => {
      setTimeout(() => {
        this.modal.showVictory(this.loop.turn, this.population.population, AGE_NAMES[this.currentAge]);
      }, 1000);
    });

    // Bouton sauvegarde
    document.getElementById('btn-save')?.addEventListener('click', () => this.save.save());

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
            { label: 'Accepter', class: 'primary', action: () => {
              const rewards = this.diplomacy.acceptOffer(aiId);
              if (rewards) this.resources.add(rewards);
            }},
          ],
        });
      }
    });

    // Combat events
    eventBus.on('combat:started', () => this.combatUI.show());

    // Particules d'or
    eventBus.on('fx:goldParticles', ({ x, y, amount }) => {
      this._spawnGoldParticles(x, y, amount);
    });
  }

  // ── TICK LOGIQUE ───────────────────────────────────────────────────
  _onTick(turn) {
    const buildings = Array.from(this.world.buildings.values());

    // Recalcul et production
    this.resources.recalculate(buildings, this.population.population);
    this.resources.tick();
    this.population.recalculateMax(buildings);
    this.population.tick(this.resources.resources);
    this.research.recalculate(buildings);
    this.research.tick();

    // Vérifier passage d'ère
    this._checkAgeAdvance();

    // Quêtes
    this.quests.updateBuildingInfo(buildings.map(b => b.serialize()));
    this.quests.updateArmySize(this.army.length);
    this.quests.checkAll(this.currentAge);

    // IA
    for (const ai of this.aiPlayers) {
      ai.tickProduction();
      const actions = ai.makeDecision(
        this.resources.resources,
        this.population.population,
        this.diplomacy
      );
      if (actions) {
        for (const action of actions) {
          if (!action) continue;
          if (action.type === 'attack') {
            this.diplomacy.receiveWarDeclaration(action.aiId);
          } else if (action.type === 'trade_offer') {
            this.diplomacy.receiveTradeOffer(action.aiId, { gold: 30 });
          }
        }
      }
    }

    // UI
    this.hud.updateTurn(turn);
    if (this.research.currentResearch) {
      const tech = TECHNOLOGIES[this.research.currentResearch];
      this.hud.updateResearchDisplay(tech.name, this.research.getProgressPercent());
    } else {
      this.hud.updateResearchDisplay(null, 0);
    }

    // Alertes ressources critiques
    this._checkResourceWarnings();

    // Vérifier défaite
    if (this.population.population === 0) {
      this.modal.showDefeat('Votre peuple a disparu. La famine a tout emporté.');
    }

    // Auto-save
    this.save.tick();

    // Rafraîchir tech tree si ouvert
    if (!document.getElementById('tech-panel').classList.contains('hidden')) {
      this.techTree.render();
    }
  }

  // ── RECALCUL TOTAL ─────────────────────────────────────────────────
  _recalculate() {
    const buildings = Array.from(this.world.buildings.values());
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

    if (this.placementMode) {
      // Placement d'un bâtiment
      if (this.world.canPlaceBuilding(col, row, this.placementMode)) {
        if (!this.resources.canAfford(this.placementMode.cost)) {
          eventBus.emit('notification', { message: `❌ Ressources insuffisantes.`, type: 'danger' });
          return;
        }
        this.resources.spend(this.placementMode.cost);
        const bId = this.world.placeBuilding(col, row, this.placementMode, Building);
        if (bId !== null) {
          // Débloquer unités du bâtiment
          const def = this.placementMode;
          if (def.unlockUnits) {
            for (const uid of def.unlockUnits) this.unlockedUnits.add(uid);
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

  // ── TUTORIAL ───────────────────────────────────────────────────────
  _showTutorial() {
    this.modal.open({
      title: '🏛️ Bienvenue dans ÆTHER EMPIRE',
      body: `
        <div style="line-height:1.8;">
          <p style="color:var(--gold);font-family:'Cinzel',serif;margin-bottom:12px;">
            Bâtissez une civilisation depuis l'Âge de Pierre jusqu'à l'Âge Industriel.
          </p>
          <h3 class="section-title">Démarrage rapide</h3>
          <div class="info-row"><span class="label">1. Construire</span><span class="value">Cliquez ⚒️ Construire → choisissez un bâtiment → posez-le sur la carte</span></div>
          <div class="info-row"><span class="label">2. Population</span><span class="value">Construisez des Tentes et des Champs pour nourrir vos habitants</span></div>
          <div class="info-row"><span class="label">3. Progresser</span><span class="value">Lancez des recherches 🔬 pour débloquer de nouveaux bâtiments</span></div>
          <div class="info-row"><span class="label">4. Tour</span><span class="value">Cliquez ⏩ Fin de Tour pour avancer (ou attendez 30s)</span></div>
          <h3 class="section-title">Contrôles</h3>
          <div class="info-row"><span class="label">Navigation</span><span class="value">Clic-glisser pour déplacer, molette pour zoomer</span></div>
          <div class="info-row"><span class="label">Sélection</span><span class="value">Cliquez sur un bâtiment pour voir ses infos et l'améliorer</span></div>
          <div class="info-row"><span class="label">Annuler</span><span class="value">Échap pour annuler un placement</span></div>
          <h3 class="section-title">Terrains</h3>
          <div class="info-row"><span class="label">🟩 Herbe / Fertile</span><span class="value">Constructible — idéal pour vos bâtiments</span></div>
          <div class="info-row"><span class="label">🌲 Forêt</span><span class="value">Non constructible — source de bois (Scierie à proximité)</span></div>
          <div class="info-row"><span class="label">⛰️ Montagne</span><span class="value">Non constructible — source de pierre et de fer</span></div>
        </div>
      `,
      buttons: [
        { label: 'Commencer à jouer !', class: 'primary', close: true },
      ],
    });
    eventBus.emit('notification', { message: '🏛️ Bienvenue ! Lisez le tutoriel pour démarrer.', type: 'gold' });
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
      time
    );

    // Overlay de sélection bâtiment
    if (this.selectedBuilding) {
      this._renderSelectionRing(ctx, this.selectedBuilding, time);
    }

    this.camera.reset(ctx);

    // Particules d'or (coordonnées écran)
    for (const p of this._particles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.globalAlpha = p.life;
      ctx.fill();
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
    const cols = GRID_COLS;
    const rows = GRID_ROWS;
    mc.clearRect(0, 0, cols * ts, rows * ts);

    for (let col = 0; col < cols; col++) {
      for (let row = 0; row < rows; row++) {
        const tile = this.world.getTile(col, row);
        if (!tile) continue;
        mc.fillStyle = tile.terrain.color;
        mc.fillRect(col * ts, row * ts, ts, ts);
        if (tile.buildingId !== null) {
          mc.fillStyle = '#E8B84B';
          mc.fillRect(col * ts + 1, row * ts + 1, ts - 1, ts - 1);
        }
      }
    }

    // Viewport indicateur (position caméra sur la minimap)
    const camX = this.camera.x;
    const camY = this.camera.y;
    const camZoom = this.camera.zoom;
    const grid = this.world.grid;
    const vW = this.renderer.width / camZoom;
    const vH = this.renderer.height / camZoom;

    // Convertir coin haut-gauche et bas-droit du viewport en tiles
    const topLeft  = grid.screenToTile(camX, camY);
    const botRight = grid.screenToTile(camX + vW, camY + vH);

    mc.strokeStyle = 'rgba(232,184,75,0.8)';
    mc.lineWidth = 1;
    mc.strokeRect(
      topLeft.col * ts, topLeft.row * ts,
      (botRight.col - topLeft.col) * ts,
      (botRight.row - topLeft.row) * ts
    );
  }

  _renderSelectionRing(ctx, building, time) {
    const def = BUILDINGS[building.typeId];
    if (!def) return;
    // Le bâtiment lui-même gère le halo de sélection dans Building.render()
    // On peut ajouter un indicateur global ici si besoin
  }
}

// ────────────────────────────────────────────────────────────────────
// LANCEMENT
// ────────────────────────────────────────────────────────────────────
const game = new Game();
game.init();

// Exposer pour debug
window._game = game;
