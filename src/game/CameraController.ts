import type { Container } from 'pixi.js';

export interface CameraBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export class CameraController {
  private container: Container;
  private x = 0;
  private y = -280;
  private zoom = 0.88;
  private targetX = 0;
  private targetY = -280;
  private targetZoom = 0.88;
  private viewportW = 1280;
  private viewportH = 720;
  private dragging = false;
  private lastPx = 0;
  private lastPy = 0;
  private movedDist = 0;
  private readonly bounds: CameraBounds = { minX: -720, maxX: 720, minY: -860, maxY: 80 };

  constructor(container: Container) {
    this.container = container;
  }

  public setViewport(w: number, h: number): void {
    this.viewportW = w;
    this.viewportH = h;
    // Ideal zoom for portrait phone, landscape phone, tablet, and desktop
    const isLandscapePhone = h < 520 && w > h;
    const idealZoom = isLandscapePhone ? 0.56 : w < 640 ? 0.62 : w < 1024 ? 0.76 : 0.92;
    this.zoom = Math.max(0.42, Math.min(1.85, this.zoom === 0.88 ? idealZoom : this.zoom));
    this.targetZoom = Math.max(0.42, Math.min(1.85, this.targetZoom === 0.88 ? idealZoom : this.targetZoom));
    this.applyImmediate();
  }

  public focusOnWorld(wx: number, wy: number, zoom?: number): void {
    this.targetX = Math.max(this.bounds.minX, Math.min(this.bounds.maxX, -wx));
    this.targetY = Math.max(this.bounds.minY, Math.min(this.bounds.maxY, -wy));
    if (zoom !== undefined) {
      this.targetZoom = Math.max(0.48, Math.min(1.85, zoom));
    }
  }

  public zoomBy(factor: number): void {
    this.targetZoom = Math.max(0.48, Math.min(1.85, this.targetZoom * factor));
  }

  public onPointerDown(px: number, py: number): void {
    this.dragging = true;
    this.lastPx = px;
    this.lastPy = py;
    this.movedDist = 0;
  }

  public onPointerMove(px: number, py: number): boolean {
    if (!this.dragging) return false;
    const dx = px - this.lastPx;
    const dy = py - this.lastPy;
    this.lastPx = px;
    this.lastPy = py;
    this.movedDist += Math.hypot(dx, dy);

    this.targetX = Math.max(this.bounds.minX, Math.min(this.bounds.maxX, this.targetX + dx / this.zoom));
    this.targetY = Math.max(this.bounds.minY, Math.min(this.bounds.maxY, this.targetY + dy / this.zoom));
    return this.movedDist > 6;
  }

  public onPointerUp(): boolean {
    this.dragging = false;
    return this.movedDist < 8;
  }

  public update(dt: number): void {
    const smooth = 1 - Math.exp(-dt * 9);
    this.x += (this.targetX - this.x) * smooth;
    this.y += (this.targetY - this.y) * smooth;
    this.zoom += (this.targetZoom - this.zoom) * smooth;
    this.applyImmediate();
  }

  public getZoom(): number {
    return this.zoom;
  }

  private applyImmediate(): void {
    this.container.scale.set(this.zoom);
    this.container.position.set(
      this.viewportW / 2 + this.x * this.zoom,
      this.viewportH / 2 + this.y * this.zoom
    );
  }
}
