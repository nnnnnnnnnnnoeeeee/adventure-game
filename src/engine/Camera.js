/**
 * Camera — Pan, zoom, limites monde
 */
export class Camera {
  constructor(canvasWidth, canvasHeight) {
    this.x = 0;
    this.y = 0;
    this.zoom = 1.0;
    this.minZoom = 0.08;
    this.maxZoom = 2.5;
    this.canvasWidth = canvasWidth;
    this.canvasHeight = canvasHeight;

    // Limites du monde (mises à jour via updateBounds après génération)
    this.worldMinX = -6000;
    this.worldMinY = -400;
    this.worldMaxX = 6000;
    this.worldMaxY = 7000;
  }

  /** Recalcule les limites du monde selon la taille de la grille */
  updateBounds(gridCols, gridRows, tileW = 128, tileH = 64, offsetY = 200) {
    const hw = tileW / 2;
    const hh = tileH / 2;
    const pad = 400;
    this.worldMinX = -(gridRows * hw) - pad;
    this.worldMaxX =  (gridCols * hw) + pad;
    this.worldMinY = offsetY - pad;
    this.worldMaxY = (gridCols + gridRows) * hh + offsetY + pad;
    // Zoom minimum pour voir toute la carte
    this.minZoom = Math.min(0.12, this.canvasWidth / (this.worldMaxX - this.worldMinX) * 0.9);
  }

  resize(w, h) {
    this.canvasWidth = w;
    this.canvasHeight = h;
  }

  pan(dx, dy) {
    this.x = Math.max(this.worldMinX, Math.min(this.worldMaxX - this.canvasWidth / this.zoom, this.x - dx / this.zoom));
    this.y = Math.max(this.worldMinY, Math.min(this.worldMaxY - this.canvasHeight / this.zoom, this.y - dy / this.zoom));
  }

  zoomAt(mouseX, mouseY, delta) {
    const zoomFactor = delta > 0 ? 1.15 : 0.87;
    const newZoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom * zoomFactor));

    // Zoom centré sur la position souris
    const worldMouseX = mouseX / this.zoom + this.x;
    const worldMouseY = mouseY / this.zoom + this.y;
    this.zoom = newZoom;
    this.x = worldMouseX - mouseX / this.zoom;
    this.y = worldMouseY - mouseY / this.zoom;

    this.clamp();
  }

  clamp() {
    this.x = Math.max(this.worldMinX, Math.min(this.worldMaxX, this.x));
    this.y = Math.max(this.worldMinY, Math.min(this.worldMaxY, this.y));
  }

  apply(ctx) {
    ctx.setTransform(this.zoom, 0, 0, this.zoom, -this.x * this.zoom, -this.y * this.zoom);
  }

  reset(ctx) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  screenToWorld(sx, sy) {
    return {
      x: sx / this.zoom + this.x,
      y: sy / this.zoom + this.y,
    };
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.x) * this.zoom,
      y: (wy - this.y) * this.zoom,
    };
  }

  /** Centre la caméra sur des coords monde */
  centerOn(worldX, worldY) {
    this.x = worldX - this.canvasWidth / this.zoom / 2;
    this.y = worldY - this.canvasHeight / this.zoom / 2;
    this.clamp();
  }
}
