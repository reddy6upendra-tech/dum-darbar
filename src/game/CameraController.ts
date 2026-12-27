import type { Container } from 'pixi.js';

export interface CameraBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export class CameraController {
  public static readonly MIN_ZOOM = 0.42;
  public static readonly MAX_ZOOM = 2.2;

  private container: Container;
  private x = 0;
  private y = -280;
  private zoom = 0.88;
  private targetX = 0;
  private targetY = -280;
  private targetZoom = 0.88;
  private viewportW = 1280;
  private viewportH = 720;
  private initializedViewport = false;
  private dragging = false;
  private pinching = false;
  private lastPx = 0;
  private lastPy = 0;
  private lastPinchMidX = 0;
  private lastPinchMidY = 0;
  private lastPinchDist = 0;
  private lastPinchEndAt = 0;
  private movedDist = 0;
  private bounds: CameraBounds = { minX: -720, maxX: 720, minY: -860, maxY: 80 };

  public setEmpireMode(expanded: boolean): void {
    this.bounds = expanded
      ? { minX: -1280, maxX: 820, minY: -1020, maxY: 120 }
      : { minX: -720, maxX: 720, minY: -860, maxY: 80 };
  }

  constructor(container: Container) {
    this.container = container;
  }

  public setViewport(w: number, h: number): void {
    this.viewportW = w;
    this.viewportH = h;
    // Ideal zoom for portrait phone, landscape phone, tablet, and desktop
    const isLandscapePhone = h < 520 && w > h;
    const idealZoom = isLandscapePhone ? 0.56 : w < 640 ? 0.62 : w < 1024 ? 0.76 : 0.92;
    if (!this.initializedViewport) {
      this.initializedViewport = true;
      this.zoom = idealZoom;
      this.targetZoom = idealZoom;
    } else {
      this.zoom = this.clampZoom(this.zoom);
      this.targetZoom = this.clampZoom(this.targetZoom);
    }
    this.applyImmediate();
  }

  public focusOnWorld(wx: number, wy: number, zoom?: number): void {
    this.targetX = this.clampX(-wx);
    this.targetY = this.clampY(-wy);
    if (zoom !== undefined) {
      this.targetZoom = this.clampZoom(zoom);
    }
  }

  public zoomBy(factor: number, focalPx?: number, focalPy?: number): void {
    const oldZoom = this.targetZoom;
    const newZoom = this.clampZoom(oldZoom * factor);
    if (focalPx !== undefined && focalPy !== undefined && oldZoom > 0) {
      const wx = (focalPx - this.viewportW / 2) / oldZoom - this.targetX;
      const wy = (focalPy - this.viewportH / 2) / oldZoom - this.targetY;
      this.targetX = this.clampX((focalPx - this.viewportW / 2) / newZoom - wx);
      this.targetY = this.clampY((focalPy - this.viewportH / 2) / newZoom - wy);
    }
    this.targetZoom = newZoom;
  }

  public onPointerDown(px: number, py: number): void {
    this.dragging = true;
    this.lastPx = px;
    this.lastPy = py;
    this.movedDist = 0;
  }

  public onPointerMove(px: number, py: number): boolean {
    if (!this.dragging || this.pinching) return false;
    const dx = px - this.lastPx;
    const dy = py - this.lastPy;
    this.lastPx = px;
    this.lastPy = py;
    this.movedDist += Math.hypot(dx, dy);

    this.targetX = this.clampX(this.targetX + dx / this.zoom);
    this.targetY = this.clampY(this.targetY + dy / this.zoom);
    return this.movedDist > 6;
  }

  public onPointerUp(): boolean {
    this.dragging = false;
    return !this.pinching && this.movedDist < 8;
  }

  public onPinchStart(midX: number, midY: number, dist: number): void {
    this.dragging = false;
    this.pinching = true;
    this.movedDist = 999;
    this.lastPinchMidX = midX;
    this.lastPinchMidY = midY;
    this.lastPinchDist = dist;
  }

  public onPinchMove(midX: number, midY: number, dist: number): void {
    if (!this.pinching) return;
    if (this.lastPinchDist < 8 || dist < 8) {
      this.lastPinchMidX = midX;
      this.lastPinchMidY = midY;
      this.lastPinchDist = dist;
      return;
    }

    const oldZoom = this.targetZoom;
    const wx = (this.lastPinchMidX - this.viewportW / 2) / oldZoom - this.targetX;
    const wy = (this.lastPinchMidY - this.viewportH / 2) / oldZoom - this.targetY;
    const ratio = Math.max(0.5, Math.min(2.0, dist / this.lastPinchDist));
    const newZoom = this.clampZoom(oldZoom * ratio);

    this.targetZoom = newZoom;
    this.targetX = this.clampX((midX - this.viewportW / 2) / newZoom - wx);
    this.targetY = this.clampY((midY - this.viewportH / 2) / newZoom - wy);

    this.lastPinchMidX = midX;
    this.lastPinchMidY = midY;
    this.lastPinchDist = dist;
  }

  public onPinchEnd(remainingPx?: number, remainingPy?: number): void {
    this.pinching = false;
    this.lastPinchEndAt = performance.now();
    this.movedDist = 999;
    if (remainingPx !== undefined && remainingPy !== undefined) {
      this.dragging = true;
      this.lastPx = remainingPx;
      this.lastPy = remainingPy;
    } else {
      this.dragging = false;
    }
  }

  public isPinching(): boolean {
    return this.pinching;
  }

  public wasRecentPinch(windowMs = 220): boolean {
    return this.pinching || (this.lastPinchEndAt > 0 && performance.now() - this.lastPinchEndAt < windowMs);
  }

  public update(dt: number): void {
    const smooth = 1 - Math.exp(-dt * (this.pinching ? 24 : 9));
    this.x += (this.targetX - this.x) * smooth;
    this.y += (this.targetY - this.y) * smooth;
    this.zoom += (this.targetZoom - this.zoom) * smooth;
    this.applyImmediate();
  }

  public getZoom(): number {
    return this.zoom;
  }

  public getTargetZoom(): number {
    return this.targetZoom;
  }

  public getTargetOffset(): { x: number; y: number } {
    return { x: this.targetX, y: this.targetY };
  }

  private clampZoom(z: number): number {
    return Math.max(CameraController.MIN_ZOOM, Math.min(CameraController.MAX_ZOOM, z));
  }

  private clampX(x: number): number {
    return Math.max(this.bounds.minX, Math.min(this.bounds.maxX, x));
  }

  private clampY(y: number): number {
    return Math.max(this.bounds.minY, Math.min(this.bounds.maxY, y));
  }

  private applyImmediate(): void {
    this.container.scale.set(this.zoom);
    this.container.position.set(
      this.viewportW / 2 + this.x * this.zoom,
      this.viewportH / 2 + this.y * this.zoom
    );
  }
}
