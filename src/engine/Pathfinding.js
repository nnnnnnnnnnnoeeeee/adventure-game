/**
 * Pathfinding — Algorithme A* optimisé pour la grille isométrique
 */
import { GRID_COLS, GRID_ROWS } from '../world/IsometricGrid.js';

export class Pathfinding {
    /**
     * Trouve un chemin de (startX, startY) vers (endX, endY)
     * @param {number} startCol 
     * @param {number} startRow 
     * @param {number} endCol 
     * @param {number} endRow 
     * @param {World} world 
     * @returns {Array<{col, row}>} Tableau des cases du chemin, ou vide si inaccessible
     */
    static findPath(startCol, startRow, endCol, endRow, world, owner = 'player') {
        if (!world.grid.isValid(endCol, endRow) || !this.isWalkable(endCol, endRow, world, owner)) {
            return [];
        }

        // Si on est déjà à destination
        if (startCol === endCol && startRow === endRow) {
            return [{ col: endCol, row: endRow }];
        }

        const openSet = []; // file de priorité (min-heap basique ou tableau trié)
        const closedSet = new Set();
        const gScore = new Map();
        const fScore = new Map();
        const cameFrom = new Map();

        const startNode = `${startCol},${startRow}`;

        gScore.set(startNode, 0);
        fScore.set(startNode, this.heuristic(startCol, startRow, endCol, endRow));

        openSet.push({ col: startCol, row: startRow, f: fScore.get(startNode) });

        let iterations = 0;
        const MAX_ITERATIONS = 2000; // Sécurité pour pas freez

        while (openSet.length > 0) {
            iterations++;
            if (iterations > MAX_ITERATIONS) break; // limite atteinte (trop complexe)

            // Trouver le noeud avec le score f le plus bas
            // (Possibilité d'optimisation avec une vraie PriorityQueue)
            let minIndex = 0;
            for (let i = 1; i < openSet.length; i++) {
                if (openSet[i].f < openSet[minIndex].f) {
                    minIndex = i;
                }
            }

            const current = openSet.splice(minIndex, 1)[0];
            const currentNodeStr = `${current.col},${current.row}`;

            // Si on a atteint la cible
            if (current.col === endCol && current.row === endRow) {
                return this.reconstructPath(cameFrom, currentNodeStr);
            }

            closedSet.add(currentNodeStr);

            const neighbors = this.getNeighbors(current.col, current.row, world, owner);

            for (const neighbor of neighbors) {
                const neighborStr = `${neighbor.col},${neighbor.row}`;

                if (closedSet.has(neighborStr)) continue;

                const tentativeG = gScore.get(currentNodeStr) + 1; // distance de 1 entre chaque tuile orthogonale

                if (!gScore.has(neighborStr) || tentativeG < gScore.get(neighborStr)) {
                    cameFrom.set(neighborStr, current);
                    gScore.set(neighborStr, tentativeG);
                    const f = tentativeG + this.heuristic(neighbor.col, neighbor.row, endCol, endRow);
                    fScore.set(neighborStr, f);

                    if (!openSet.some(n => n.col === neighbor.col && n.row === neighbor.row)) {
                        openSet.push({ col: neighbor.col, row: neighbor.row, f });
                    }
                }
            }
        }

        return []; // Pas de chemin trouvé
    }

    static reconstructPath(cameFrom, currentStr) {
        const path = [];
        let curr = currentStr;

        while (cameFrom.has(curr)) {
            const node = cameFrom.get(curr);
            // Les clés sont des "col,row", on extrait juste
            const parts = curr.split(',');
            path.unshift({ col: parseInt(parts[0]), row: parseInt(parts[1]) });
            curr = `${node.col},${node.row}`;
        }

        return path;
    }

    static heuristic(col1, row1, col2, row2) {
        // Distance de Manhattan car on se déplace principalement en cases orthogonales ou diagonales
        return Math.abs(col1 - col2) + Math.abs(row1 - row2);
    }

    static getNeighbors(col, row, world, owner = 'player') {
        const neighbors = [];
        // 8 directions (haut, bas, gauche, droite, et diagonales)
        const dirs = [
            { dc: 0, dr: -1 }, { dc: 1, dr: 0 }, { dc: 0, dr: 1 }, { dc: -1, dr: 0 },
            { dc: 1, dr: -1 }, { dc: 1, dr: 1 }, { dc: -1, dr: 1 }, { dc: -1, dr: -1 }
        ];

        for (const dir of dirs) {
            const nc = col + dir.dc;
            const nr = row + dir.dr;
            if (world.grid.isValid(nc, nr) && this.isWalkable(nc, nr, world, owner)) {
                // En diagonale, éviter de "couper" un coin si les deux cases adjacentes sont bloquées
                if (Math.abs(dir.dc) === 1 && Math.abs(dir.dr) === 1) {
                    const adj1 = this.isWalkable(col + dir.dc, row, world, owner);
                    const adj2 = this.isWalkable(col, row + dir.dr, world, owner);
                    if (!adj1 || !adj2) continue; // Blocage diagonal
                }
                neighbors.push({ col: nc, row: nr });
            }
        }
        return neighbors;
    }

    static isWalkable(col, row, world, owner = 'player') {
        const tile = world.getTile(col, row);
        if (!tile) return false;

        // Vérification des collisions avec le terrain (eau, montagnes bloquent)
        if (tile.terrain.id === 'water' || tile.terrain.id === 'mountain') {
            return false;
        }

        // Vérification des collisions avec les bâtiments
        if (tile.buildingId !== null) {
            const building = world.buildings.get(tile.buildingId);
            if (building) {
                // Les murs laissent passer les alliés, mais bloquent les ennemis
                if (building.typeId === 'walls') {
                    return building.owner === owner;
                }
                // Pour les autres bâtiments, ils bloquent de toute façon
                return false;
            }
            return false;
        }

        // TODO check unit collisions eventually (though soft collision is usually better)
        return true;
    }
}
