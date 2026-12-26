import { Container, Graphics } from 'pixi.js';

interface GlowSpot {
  x: number;
  y: number;
  radius: number;
  color: number;
  baseAlpha: number;
  phase: number;
}

export class LightingLayer {
  /** Screen-space atmospheric tint (mount on app.stage) */
  public readonly tintContainer = new Container();
  /** World-space subtle additive fire/lantern halos (mount inside worldContainer!) */
  public readonly glowContainer = new Container();
  private tintOverlay = new Graphics();
  private glows: GlowSpot[] = [];
  private glowGraphics: Graphics[] = [];
  private time = 0;

  constructor() {
    this.glowContainer.blendMode = 'add';
    this.tintContainer.addChild(this.tintOverlay);
  }

  public setGlowSpots(spots: GlowSpot[]): void {
    this.glows = spots;
    for (const g of this.glowGraphics) {
      this.glowContainer.removeChild(g);
      g.destroy();
    }
    this.glowGraphics = spots.map((s) => {
      const g = new Graphics();
      const r = s.radius * 0.48; // Tight, grounded studio glow (no bloated neon orbs!)
      g.circle(0, 0, r).fill({ color: s.color, alpha: 0.1 });
      g.circle(0, 0, r * 0.58).fill({ color: s.color, alpha: 0.14 });
      g.circle(0, 0, r * 0.28).fill({ color: 0xffdea0, alpha: 0.2 });
      g.position.set(s.x, s.y);
      this.glowContainer.addChild(g);
      return g;
    });
  }

  public update(dt: number, options: { isRush: boolean; festivalTheme?: string; viewW: number; viewH: number }): void {
    this.time += dt;
    const isEvening = options.festivalTheme === 'ramzan' || options.isRush;
    const isMonsoon = options.festivalTheme === 'monsoon';

    this.tintOverlay.clear();
    if (options.festivalTheme === 'ramzan') {
      this.tintOverlay.rect(0, 0, options.viewW, options.viewH).fill({ color: 0x1e2440, alpha: 0.18 });
    } else if (isMonsoon) {
      this.tintOverlay.rect(0, 0, options.viewW, options.viewH).fill({ color: 0x1f3a47, alpha: 0.16 });
    } else if (options.isRush) {
      this.tintOverlay.rect(0, 0, options.viewW, options.viewH).fill({ color: 0x5c260a, alpha: 0.08 });
    } else {
      this.tintOverlay.rect(0, 0, options.viewW, options.viewH).fill({ color: 0xf6b95e, alpha: 0.03 });
    }

    const boost = isEvening ? 1.15 : isMonsoon ? 0.95 : 0.65;
    for (let i = 0; i < this.glows.length; i++) {
      const s = this.glows[i];
      const g = this.glowGraphics[i];
      const flicker = 0.9 + Math.sin(this.time * 4.2 + s.phase) * 0.07 + Math.cos(this.time * 8.1 + s.phase) * 0.03;
      g.alpha = Math.min(0.65, s.baseAlpha * boost * flicker);
      g.scale.set(0.96 + flicker * 0.05);
    }
  }
}
