# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

ÆTHER EMPIRE is a 2D isometric turn-based civilization strategy game built in vanilla JavaScript (ES6 modules) with no framework dependencies. Runs in browser using the HTML5 Canvas 2D API.

## Commands

```bash
npm run dev      # Vite dev server on port 3000 (recommended for development)
npm start        # Serve static files on port 3000
npm run preview  # http-server preview on port 3000
```

No build step is required — the game runs directly in the browser. No linting or test setup exists.

## Architecture

The game follows a layered engine architecture centered on a global EventBus for decoupled communication between all systems.

**Entry point:** `src/main.js` — the `Game` class instantiates and wires together every subsystem.

**Layers:**

- `src/engine/` — Core engine primitives: `GameLoop` (RAF + 30s tick intervals), `Renderer` (Canvas 2D), `Camera` (pan/zoom + coordinate transforms), `InputManager`, `EventBus` (global pub/sub)
- `src/world/` — `World` (40×40 tile grid, building manager), `IsometricGrid` (iso math, tile↔screen coords), `Tile`, `TerrainGenerator`
- `src/entities/` — `Building`, `Unit` classes with placement, upgrade, and rendering logic
- `src/systems/` — Independent game logic modules: `ResourceSystem`, `PopulationSystem`, `ResearchSystem`, `CombatSystem`, `DiplomacySystem`, `QuestSystem`, `SaveSystem` (localStorage)
- `src/data/` — Pure data definitions: `buildings.js` (~30 buildings across 5 eras), `units.js`, `technologies.js` (20 techs), `quests.js`
- `src/ui/` — DOM-based panels: `HUD`, `BuildMenu`, `TechTree` (SVG), `InfoPanel`, `CombatUI`, `QuestsPanel`, `NotificationSystem`, `Modal`
- `src/ai/` — `AIPlayer` — 3 AI civilizations (Builder, Military, Commercial) with diplomacy

**EventBus pattern:** Systems emit events (`tick`, `resources:updated`, `population:updated`, `combat:started`, `research:completed`, `age:advanced`) — UI and AI subscribe rather than polling.

**Rendering:** Painter's algorithm sorts tiles by `(col + row)` ascending, then draws buildings on top. Particle effects (gold, smoke) are managed in the main game loop update.

**Progression:** 5 eras (Stone → Bronze → Iron → Medieval → Industrial). Era advancement requires meeting population + tech count thresholds. Technologies unlock buildings/units via the `unlocks` array in `src/data/technologies.js`.

**Save/load:** Full game state serialized to `localStorage` via `SaveSystem`.
