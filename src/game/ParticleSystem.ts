import { Container, Graphics, Text, TextStyle } from 'pixi.js';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  grow: number;
  kind: 'steam' | 'ember' | 'petal' | 'rain' | 'coin' | 'spark';
  color: number;
  targetX?: number;
  targetY?: number;
  startX?: number;
  startY?: number;
  gfx: Graphics;
}

interface FloatingCallout {
  textObj: Text;
  vy: number;
  life: number;
  maxLife: number;
}

export class ParticleSystem {
  public readonly container = new Container();
  public readonly calloutContainer = new Container();
  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private ambientTimer = 0;

  public spawnSteam(x: number, y: number, intensity = 1, saffronTint = false): void {
    const count = Math.round(intensity);
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      const color = saffronTint && Math.random() < 0.45 ? 0xf6d28b : 0xfff8ea;
      g.circle(0, 0, 10).fill({ color, alpha: 0.72 });
      g.position.set(x + (Math.random() - 0.5) * 26, y + (Math.random() - 0.5) * 8);
      this.container.addChild(g);
      this.particles.push({
        x: g.x,
        y: g.y,
        vx: (Math.random() - 0.5) * 14,
        vy: -24 - Math.random() * 24,
        life: 0,
        maxLife: 1.4 + Math.random() * 1.1,
        size: 0.65 + Math.random() * 0.55,
        grow: 0.85,
        kind: 'steam',
        color,
        gfx: g,
      });
    }
  }

  public spawnEmberBurst(x: number, y: number, count = 18): void {
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      const color = Math.random() < 0.5 ? 0xf6bc46 : 0xf15a24;
      g.circle(0, 0, 3 + Math.random() * 2.5).fill({ color, alpha: 0.95 });
      g.position.set(x + (Math.random() - 0.5) * 24, y);
      this.container.addChild(g);
      const angle = -Math.PI * (0.2 + Math.random() * 0.6);
      const speed = 50 + Math.random() * 90;
      this.particles.push({
        x: g.x,
        y: g.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.45,
        size: 1,
        grow: -0.6,
        kind: 'ember',
        color,
        gfx: g,
      });
    }
  }

  public spawnDumRevealBurst(x: number, y: number): void {
    this.spawnSteam(x, y - 16, 16, true);
    this.spawnEmberBurst(x, y - 12, 16);
    for (let i = 0; i < 14; i++) {
      const g = new Graphics();
      g.star(0, 0, 4, 7, 3).fill({ color: 0xf6bc46, alpha: 0.95 });
      g.position.set(x, y - 18);
      this.container.addChild(g);
      const a = (Math.PI * 2 * i) / 14;
      const sp = 55 + Math.random() * 65;
      this.particles.push({
        x,
        y: y - 18,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.65 - 25,
        life: 0,
        maxLife: 0.95,
        size: 1,
        grow: -0.5,
        kind: 'spark',
        color: 0xf6bc46,
        gfx: g,
      });
    }
  }

  public spawnCoinShower(x: number, y: number, count = 8): void {
    for (let i = 0; i < count; i++) {
      const g = new Graphics();
      g.circle(0, 0, 6.5).fill({ color: 0xf6bc46 }).stroke({ color: 0x8e6522, width: 1.5 });
      g.circle(0, 0, 3.2).fill({ color: 0xfff3c4, alpha: 0.7 });
      g.position.set(x, y - 20);
      this.container.addChild(g);
      const targetX = x - 180 + (Math.random() - 0.5) * 90;
      const targetY = y - 220;
      this.particles.push({
        x,
        y: y - 20,
        vx: 0,
        vy: 0,
        startX: x,
        startY: y - 20,
        targetX,
        targetY,
        life: -i * 0.045,
        maxLife: 0.78,
        size: 1,
        grow: -0.2,
        kind: 'coin',
        color: 0xf6bc46,
        gfx: g,
      });
    }
  }

  public spawnMarigoldRain(worldWidth = 1400): void {
    for (let i = 0; i < 36; i++) {
      const g = new Graphics();
      const color = i % 2 === 0 ? 0xf6a623 : 0xd94e2a;
      g.ellipse(0, 0, 6, 4).fill({ color, alpha: 0.9 });
      const x = (Math.random() - 0.5) * worldWidth;
      const y = -120 - Math.random() * 260;
      g.position.set(x, y);
      this.container.addChild(g);
      this.particles.push({
        x,
        y,
        vx: -18 + Math.random() * 36,
        vy: 60 + Math.random() * 55,
        life: 0,
        maxLife: 3.5 + Math.random() * 2.5,
        size: 1,
        grow: 0,
        kind: 'petal',
        color,
        gfx: g,
      });
    }
  }

  public spawnCallout(x: number, y: number, message: string, color = 0xf6bc46): void {
    const textObj = new Text({
      text: message,
      style: new TextStyle({
        fontFamily: 'Fraunces, Georgia, serif',
        fontSize: 22,
        fontWeight: '700',
        fill: color,
        stroke: { color: 0x2b1b12, width: 4 },
        dropShadow: { color: 0x1a0e07, alpha: 0.65, blur: 4, distance: 2 },
      }),
    });
    textObj.anchor.set(0.5);
    textObj.position.set(x, y - 48);
    this.calloutContainer.addChild(textObj);
    this.callouts.push({ textObj, vy: -38, life: 0, maxLife: 1.5 });
  }

  public update(dt: number, monsoonMode = false): void {
    // Gentle courtyard marigold petals & optional monsoon rain
    this.ambientTimer += dt;
    if (this.ambientTimer > (monsoonMode ? 0.08 : 1.15)) {
      this.ambientTimer = 0;
      if (monsoonMode) {
        const g = new Graphics();
        g.moveTo(0, 0).lineTo(-4, 18).stroke({ color: 0xd8eef7, width: 1.4, alpha: 0.48 });
        const x = (Math.random() - 0.5) * 1400;
        g.position.set(x, -160);
        this.container.addChild(g);
        this.particles.push({
          x,
          y: -160,
          vx: -90,
          vy: 520,
          life: 0,
          maxLife: 1.8,
          size: 1,
          grow: 0,
          kind: 'rain',
          color: 0xd8eef7,
          gfx: g,
        });
      } else {
        const g = new Graphics();
        const color = Math.random() < 0.6 ? 0xe89b25 : 0xd65f3b;
        g.ellipse(0, 0, 4.5, 3).fill({ color, alpha: 0.72 });
        const x = (Math.random() - 0.5) * 1100;
        g.position.set(x, -80);
        this.container.addChild(g);
        this.particles.push({
          x,
          y: -80,
          vx: 18 + Math.random() * 14,
          vy: 28 + Math.random() * 18,
          life: 0,
          maxLife: 6.5,
          size: 0.9,
          grow: 0,
          kind: 'petal',
          color,
          gfx: g,
        });
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life < 0) {
        p.gfx.visible = false;
        continue;
      }
      p.gfx.visible = true;
      const t = Math.min(1, p.life / p.maxLife);

      if (p.kind === 'coin' && p.startX !== undefined && p.startY !== undefined && p.targetX !== undefined && p.targetY !== undefined) {
        const ctrlX = (p.startX + p.targetX) / 2 + 55;
        const ctrlY = Math.min(p.startY, p.targetY) - 65;
        const u = 1 - t;
        p.gfx.x = u * u * p.startX + 2 * u * t * ctrlX + t * t * p.targetX;
        p.gfx.y = u * u * p.startY + 2 * u * t * ctrlY + t * t * p.targetY;
        p.gfx.scale.set(1 - t * 0.35);
        p.gfx.alpha = 1 - Math.pow(t, 2.5);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'ember') p.vy += 120 * dt;
        if (p.kind === 'steam') p.x += Math.sin(p.life * 3.5) * 14 * dt;
        if (p.kind === 'petal') {
          p.x += Math.sin(p.life * 2.1 + i) * 22 * dt;
          p.gfx.rotation += dt * 1.8;
        }
        p.gfx.position.set(p.x, p.y);
        p.gfx.scale.set(Math.max(0.1, p.size + p.grow * t));
        p.gfx.alpha = p.kind === 'rain' ? 0.45 : (1 - t) * (p.kind === 'steam' ? 0.6 : 0.95);
      }

      if (t >= 1) {
        this.container.removeChild(p.gfx);
        p.gfx.destroy();
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life += dt;
      const t = c.life / c.maxLife;
      c.textObj.y += c.vy * dt;
      c.vy *= 0.96;
      c.textObj.alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      if (t >= 1) {
        this.calloutContainer.removeChild(c.textObj);
        c.textObj.destroy();
        this.callouts.splice(i, 1);
      }
    }
  }
}
