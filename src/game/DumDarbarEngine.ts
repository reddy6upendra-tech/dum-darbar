import {
  Application,
  Container,
  Graphics,
  Sprite,
  Text,
  TextStyle,
} from 'pixi.js';
import {
  ARCHETYPE_META,
  BRANCH_SLOTS,
  DECOR_PRESETS,
  EMBLEM_META,
  RECIPE_EMOJI,
  ROLE_INFO,
  SECTOR_INFO,
} from '../lib/constants';
import type {
  BranchSummary,
  CookingJob,
  CustomerOrder,
  FarmPlot,
  Festival,
  PresenceChef,
  SectorKey,
  Shop,
  ShopEquipment,
} from '../lib/types';
import type { EngineEvent } from '../state/useShopStore';
import { getLoadedTexture, loadGameAssets } from './AssetLoader';
import { CameraController } from './CameraController';
import {
  depthSortKey,
  GRID_COLS,
  GRID_ROWS,
  gridToScreen,
  screenToGrid,
  TILE_HEIGHT,
  TILE_WIDTH,
} from './IsoMath';
import { LightingLayer } from './LightingLayer';
import { ParticleSystem } from './ParticleSystem';

export interface EngineCallbacks {
  onSelectHandiSlot: (slot: number, screenX?: number, screenY?: number) => void;
  onSelectPantry: () => void;
  onSelectFarm: (plotIndex: number, screenX?: number, screenY?: number) => void;
  onSelectOrder: (order: CustomerOrder) => void;
  onSelectDelivery: () => void;
  onSelectUpgrades: () => void;
  onSelectBranch?: (slot: number) => void;
  onMoveChef: (gx: number, gy: number) => void;
}

export interface EngineSnapshot {
  shop: Shop | null;
  equipment: ShopEquipment[];
  jobs: CookingJob[];
  plots: FarmPlot[];
  orders: CustomerOrder[];
  branches?: BranchSummary[];
  onlineChefs: PresenceChef[];
  festival: Festival | null;
  myPlayerId: string | null;
  heroMode?: boolean;
}

interface ChefVisual {
  container: Container;
  body: Container;
  spriteWrap: Container;
  ring: Graphics;
  carryWrap: Container;
  carryText: Text;
  emoteWrap: Container;
  emoteText: Text;
  gx: number;
  gy: number;
  targetGx: number;
  targetGy: number;
  color: number;
  phase: number;
  dustTimer: number;
}

export const HANDI_COORDS: Array<{ gx: number; gy: number }> = [
  { gx: 4.0, gy: 3.6 },
  { gx: 5.2, gy: 3.6 },
  { gx: 6.4, gy: 3.6 },
  { gx: 4.0, gy: 4.9 },
  { gx: 5.2, gy: 4.9 },
  { gx: 6.4, gy: 4.9 },
  { gx: 8.1, gy: 3.7 }, // Irani Chai Samovar
  { gx: 8.1, gy: 5.1 }, // Double ka Meetha
];

export const ORDER_TABLE_COORDS: Array<{ gx: number; gy: number }> = [
  { gx: 4.4, gy: 7.4 },
  { gx: 5.9, gy: 7.4 },
  { gx: 7.4, gy: 7.4 },
  { gx: 4.4, gy: 8.9 },
  { gx: 5.9, gy: 8.9 },
  { gx: 9.4, gy: 5.9 }, // Takeaway / Scooter bay
];

export const FARM_COORDS: Array<{ gx: number; gy: number }> = [
  { gx: 1.5, gy: 7.4 },
  { gx: 2.7, gy: 7.4 },
  { gx: 1.5, gy: 8.6 },
  { gx: 2.7, gy: 8.6 },
  { gx: 1.5, gy: 9.8 },
  { gx: 2.7, gy: 9.8 },
];

interface DiegeticRingRef {
  slot: number;
  x: number;
  y: number;
  active: boolean;
  ready: boolean;
  arcGfx?: Graphics;
  labelText?: Text;
}

export class DumDarbarEngine {
  private app: Application;
  private host: HTMLElement;
  private callbacks: EngineCallbacks;
  private heroMode: boolean;

  private backdropLayer = new Container();
  private worldContainer = new Container();
  private groundLayer = new Container();
  private walkLineLayer = new Container();
  private shadowLayer = new Container();
  private depthLayer = new Container();
  private lighting = new LightingLayer();
  private particles = new ParticleSystem();
  private camera: CameraController;

  private snapshot: EngineSnapshot = {
    shop: null,
    equipment: [],
    jobs: [],
    plots: [],
    orders: [],
    onlineChefs: [],
    festival: null,
    myPlayerId: null,
  };

  private chefVisuals = new Map<string, ChefVisual>();
  private chotuVisual: ChefVisual | null = null;
  private lastTierRendered = 0;
  private lastRugKey = '';
  private stationNodes: DiegeticRingRef[] = [];
  private steamTimer = 0;
  private ringTickTimer = 0;
  private elapsed = 0;
  private destroyed = false;
  private resizeObserver: ResizeObserver | null = null;
  private rebuildPending = false;
  private lastEventTs = 0;
  private scooterPhase = 0;
  private scooterSprite: Container | null = null;
  private pinchedInGesture = false;
  private cleanupInputs: (() => void) | null = null;

  constructor(host: HTMLElement, callbacks: EngineCallbacks, heroMode = false) {
    this.host = host;
    this.callbacks = callbacks;
    this.heroMode = heroMode;
    this.app = new Application();
    this.depthLayer.sortableChildren = true;
    this.camera = new CameraController(this.worldContainer);
  }

  public async init(): Promise<void> {
    await loadGameAssets();
    if (this.destroyed) return;

    const rect = this.host.getBoundingClientRect();
    const w = Math.round(rect.width) || this.host.clientWidth || window.innerWidth;
    const h = Math.round(rect.height) || this.host.clientHeight || window.innerHeight;

    await this.app.init({
      width: w,
      height: h,
      backgroundColor: 0x2b1b12,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }

    this.host.innerHTML = '';
    this.host.appendChild(this.app.canvas);
    this.app.canvas.style.display = 'block';
    this.app.canvas.style.touchAction = 'none';

    this.worldContainer.addChild(this.groundLayer);
    this.worldContainer.addChild(this.walkLineLayer);
    this.worldContainer.addChild(this.shadowLayer);
    this.worldContainer.addChild(this.depthLayer);
    this.worldContainer.addChild(this.lighting.glowContainer);
    this.worldContainer.addChild(this.particles.container);
    this.worldContainer.addChild(this.particles.calloutContainer);

    this.app.stage.addChild(this.backdropLayer);
    this.app.stage.addChild(this.worldContainer);
    this.app.stage.addChild(this.lighting.tintContainer);

    this.camera.setViewport(w, h);
    const center = gridToScreen(5.6, 5.4);
    this.camera.focusOnWorld(center.x, center.y - 32, heroModeZoom(w, this.heroMode));

    this.buildBackdrop(w, h);
    this.buildGround();
    this.rebuildWorld();

    if (!this.heroMode) {
      this.bindInputs();
    }

    this.resizeObserver = new ResizeObserver(() => {
      if (this.destroyed) return;
      const r = this.host.getBoundingClientRect();
      const nw = Math.round(r.width) || this.host.clientWidth || 320;
      const nh = Math.round(r.height) || this.host.clientHeight || 240;
      this.app.renderer.resize(nw, nh);
      this.camera.setViewport(nw, nh);
      this.buildBackdrop(nw, nh);
    });
    this.resizeObserver.observe(this.host);

    this.app.ticker.add((ticker) => {
      this.tick(Math.min(0.05, ticker.deltaMS / 1000));
    });
  }

  public destroy(): void {
    this.destroyed = true;
    this.cleanupInputs?.();
    this.cleanupInputs = null;
    this.resizeObserver?.disconnect();
    try {
      this.app.destroy(true, { children: true });
    } catch {
      // safe teardown
    }
  }

  public updateSnapshot(snap: EngineSnapshot): void {
    this.snapshot = snap;
    this.rebuildPending = true;
  }

  public focusSector(sector: SectorKey): void {
    const info = SECTOR_INFO[sector];
    const p = gridToScreen(info.gx, info.gy);
    this.camera.focusOnWorld(p.x, p.y - 25, info.zoom);
  }

  public zoomBy(factor: number): void {
    this.camera.zoomBy(factor);
  }

  public handleEvent(evt: EngineEvent | null): void {
    if (!evt || evt.timestamp <= this.lastEventTs) return;
    this.lastEventTs = evt.timestamp;

    if (evt.type === 'fan_burst' && evt.slot !== undefined) {
      const c = HANDI_COORDS[evt.slot];
      if (c) {
        const p = gridToScreen(c.gx, c.gy);
        this.particles.spawnEmberBurst(p.x, p.y - 24, 22);
        this.particles.spawnCallout(p.x, p.y - 14, '🔥 Woosh!', 0xf6bc46);
      }
    } else if (evt.type === 'parda_sealed' && evt.slot !== undefined) {
      const c = HANDI_COORDS[evt.slot];
      if (c) {
        const p = gridToScreen(c.gx, c.gy);
        this.particles.spawnSteam(p.x, p.y - 22, 8, false);
        this.particles.spawnCallout(p.x, p.y - 16, 'Sealed!', 0xfbf3e4);
      }
    } else if (evt.type === 'dum_reveal' && evt.slot !== undefined) {
      const c = HANDI_COORDS[evt.slot];
      if (c) {
        const p = gridToScreen(c.gx, c.gy);
        this.particles.spawnDumRevealBurst(p.x, p.y - 18);
        this.particles.spawnCallout(p.x, p.y - 22, 'Khushboo! ✨', 0xf6bc46);
      }
    } else if (evt.type === 'order_served' && evt.slot !== undefined) {
      const c = ORDER_TABLE_COORDS[Math.min(5, evt.slot)];
      if (c) {
        const p = gridToScreen(c.gx, c.gy);
        this.particles.spawnCoinShower(p.x, p.y, 9);
        this.particles.spawnCallout(p.x, p.y - 6, `+₹${evt.amount ?? 0}`, 0xffe27a);
        if (evt.slot === 5) this.scooterPhase = 1;
      }
    } else if (evt.type === 'tier_up' || evt.type === 'upgrade') {
      this.particles.spawnMarigoldRain(1200);
      const center = gridToScreen(5.2, 2.2);
      this.particles.spawnCallout(center.x, center.y - 70, 'SHANDAAR! ✨', 0xf6bc46);
    }
  }

  private shouldIgnoreTap(): boolean {
    return this.pinchedInGesture || this.camera.wasRecentPinch();
  }

  private bindInputs(): void {
    const canvas = this.app.canvas;
    const activePointers = new Map<number, { x: number; y: number }>();

    const toLocal = (e: PointerEvent | WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const getPinchMetrics = () => {
      const pts = Array.from(activePointers.values());
      const p1 = pts[0];
      const p2 = pts[1];
      return {
        midX: (p1.x + p2.x) / 2,
        midY: (p1.y + p2.y) / 2,
        dist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
      };
    };

    const onDown = (e: PointerEvent) => {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore unsupported capture
      }
      const pt = toLocal(e);
      activePointers.set(e.pointerId, pt);

      if (activePointers.size === 1) {
        this.pinchedInGesture = false;
        this.camera.onPointerDown(pt.x, pt.y);
      } else if (activePointers.size === 2) {
        this.pinchedInGesture = true;
        const { midX, midY, dist } = getPinchMetrics();
        this.camera.onPinchStart(midX, midY, dist);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!activePointers.has(e.pointerId)) return;
      const pt = toLocal(e);
      activePointers.set(e.pointerId, pt);

      if (activePointers.size >= 2) {
        const { midX, midY, dist } = getPinchMetrics();
        this.camera.onPinchMove(midX, midY, dist);
      } else if (!this.pinchedInGesture) {
        this.camera.onPointerMove(pt.x, pt.y);
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!activePointers.has(e.pointerId)) return;
      activePointers.delete(e.pointerId);

      if (activePointers.size >= 2) {
        const { midX, midY, dist } = getPinchMetrics();
        this.camera.onPinchStart(midX, midY, dist);
        return;
      }

      if (activePointers.size === 1 && this.pinchedInGesture) {
        const remaining = activePointers.values().next().value!;
        this.camera.onPinchEnd(remaining.x, remaining.y);
        return;
      }

      if (this.pinchedInGesture) {
        this.camera.onPinchEnd();
        this.pinchedInGesture = false;
        return;
      }

      const wasTap = this.camera.onPointerUp();
      if (wasTap && e.type !== 'pointercancel' && e.button === 0 && !this.camera.wasRecentPinch()) {
        const pt = toLocal(e);
        const sx = (pt.x - this.worldContainer.x) / this.worldContainer.scale.x;
        const sy = (pt.y - this.worldContainer.y) / this.worldContainer.scale.y;
        const g = screenToGrid(sx, sy);
        if (g.gx >= 0.5 && g.gx <= GRID_COLS - 0.5 && g.gy >= 0.5 && g.gy <= GRID_ROWS - 0.5) {
          this.callbacks.onMoveChef(Number(g.gx.toFixed(2)), Number(g.gy.toFixed(2)));
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const pt = toLocal(e);
      this.camera.zoomBy(e.deltaY > 0 ? 0.9 : 1.1, pt.x, pt.y);
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    this.cleanupInputs = () => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }

  private buildBackdrop(w: number, h: number): void {
    this.backdropLayer.removeChildren().forEach((c) => c.destroy());
    const heroTex = getLoadedTexture('charminar_hero');
    if (heroTex) {
      const sp = new Sprite(heroTex);
      const scale = Math.max(w / heroTex.width, h / heroTex.height);
      sp.scale.set(scale);
      sp.anchor.set(0.5, 0.35);
      sp.position.set(w / 2, h * 0.35);
      sp.alpha = this.heroMode ? 0.95 : 0.45;
      this.backdropLayer.addChild(sp);
    } else {
      const g = new Graphics();
      g.rect(0, 0, w, h).fill({ color: 0x3b2419 });
      g.rect(0, 0, w, h * 0.48).fill({ color: 0x8f4c2f, alpha: 0.45 });
      this.backdropLayer.addChild(g);
    }
  }

  private buildGround(): void {
    this.groundLayer.removeChildren().forEach((c) => c.destroy());
    const tier = this.snapshot.shop?.tier ?? (this.heroMode ? 3 : 1);

    const cTop = gridToScreen(0, 0);
    const cRight = gridToScreen(GRID_COLS, 0);
    const cBot = gridToScreen(GRID_COLS, GRID_ROWS);
    const cLeft = gridToScreen(0, GRID_ROWS);

    // Rich carved sandstone courtyard plinth rim
    const rim = new Graphics();
    rim.poly([cLeft.x, cLeft.y, cBot.x, cBot.y, cBot.x, cBot.y + 38, cLeft.x, cLeft.y + 38]).fill({ color: 0x733f24 });
    rim.poly([cBot.x, cBot.y, cRight.x, cRight.y, cRight.x, cRight.y + 38, cBot.x, cBot.y + 38]).fill({ color: 0x4f2a17 });
    // Decorative brass trim band
    rim.moveTo(cLeft.x, cLeft.y + 6).lineTo(cBot.x, cBot.y + 6).lineTo(cRight.x, cRight.y + 6)
      .stroke({ color: 0xc59643, width: 3, alpha: 0.7 });
    this.groundLayer.addChild(rim);

    // Textured hand-painted courtyard tiles with grain speckles & bevels
    for (let gy = 0; gy < GRID_ROWS; gy++) {
      for (let gx = 0; gx < GRID_COLS; gx++) {
        const p = gridToScreen(gx, gy);
        const tile = new Graphics();
        const seed = (gx * 37 + gy * 17) % 11;

        const isKitchen = gx >= 3 && gx <= 8 && gy >= 2 && gy <= 5;
        const isDining = gx >= 3 && gx <= 8 && gy >= 6 && gy <= 9;
        const isFarm = gx >= 0 && gx <= 3 && gy >= 6 && gy <= 10;
        const isRoad = gx >= 9 || gy >= 10;
        const rugPreset = DECOR_PRESETS.rug.find((r) => r.key === (this.snapshot.shop?.decor?.rug ?? 'royal_teal')) ?? DECOR_PRESETS.rug[0];

        let fill = (gx + gy) % 2 === 0 ? 0xe7d1ac : 0xdcc196;
        let stroke = 0xb99362;

        if (isRoad) {
          fill = (gx + gy) % 2 === 0 ? 0x9b836a : 0x8d755c;
          stroke = 0x6f5a46;
        } else if (isFarm) {
          fill = (gx + gy) % 2 === 0 ? 0x608547 : 0x55783f;
          stroke = 0x3b5629;
        } else if (isDining && (tier >= 3 || rugPreset.key !== 'royal_teal')) {
          fill = (gx + gy) % 2 === 0 ? 0xf7edd9 : rugPreset.colorNum;
          stroke = 0xb4945e;
        } else if (isKitchen) {
          fill = (gx + gy) % 2 === 0 ? 0xdcb388 : 0xd1a475;
          stroke = 0xa97646;
        }

        tile
          .poly([p.x, p.y, p.x + TILE_WIDTH / 2, p.y + TILE_HEIGHT / 2, p.x, p.y + TILE_HEIGHT, p.x - TILE_WIDTH / 2, p.y + TILE_HEIGHT / 2])
          .fill({ color: fill })
          .stroke({ color: stroke, width: 1.1, alpha: 0.6 });

        // Top-left sunlit highlight bevel
        tile
          .moveTo(p.x - TILE_WIDTH / 2 + 8, p.y + TILE_HEIGHT / 2)
          .lineTo(p.x, p.y + 4)
          .lineTo(p.x + TILE_WIDTH / 2 - 8, p.y + TILE_HEIGHT / 2)
          .stroke({ color: 0xfff6e3, width: 1.2, alpha: isFarm ? 0.14 : 0.25 });

        // Subtle organic surface texture flecks (no flat plastic feel!)
        if (seed > 4) {
          tile.circle(p.x + (seed - 7) * 5, p.y + TILE_HEIGHT * 0.5 + (seed % 3 - 1) * 5, 2.2)
            .fill({ color: isFarm ? 0x3e5d2c : 0x6e4b2c, alpha: 0.16 });
          tile.circle(p.x - (seed - 4) * 6, p.y + TILE_HEIGHT * 0.45 + 4, 1.5)
            .fill({ color: 0xfff6e3, alpha: 0.18 });
        }

        this.groundLayer.addChild(tile);
      }
    }

    // Back scalloped Deccan courtyard wall
    const wall = new Graphics();
    wall.poly([cTop.x, cTop.y, cRight.x, cRight.y, cRight.x, cRight.y - 30, cTop.x, cTop.y - 30])
      .fill({ color: 0xbd5433 })
      .stroke({ color: 0x3d2012, width: 2.2 });
    wall.poly([cTop.x, cTop.y, cLeft.x, cLeft.y, cLeft.x, cLeft.y - 30, cTop.x, cTop.y - 30])
      .fill({ color: 0x9c4226 })
      .stroke({ color: 0x3d2012, width: 2.2 });
    wall.moveTo(cLeft.x, cLeft.y - 30).lineTo(cTop.x, cTop.y - 30).lineTo(cRight.x, cRight.y - 30)
      .stroke({ color: 0xf6e9d2, width: 4 });
    this.groundLayer.addChild(wall);
  }

  private getEquipLevel(key: string): number {
    return this.snapshot.equipment.find((e) => e.equipment_key === key)?.level ?? 1;
  }

  private rebuildWorld(): void {
    this.depthLayer.removeChildren().forEach((c) => {
      if (![...this.chefVisuals.values()].some((v) => v.container === c) && c !== this.chotuVisual?.container) {
        c.destroy({ children: true });
      }
    });
    this.shadowLayer.removeChildren().forEach((c) => c.destroy());
    this.stationNodes = [];

    const tier = this.snapshot.shop?.tier ?? (this.heroMode ? 3 : 1);
    const rugKey = this.snapshot.shop?.decor?.rug ?? 'royal_teal';
    if (tier !== this.lastTierRendered || rugKey !== this.lastRugKey) {
      this.lastTierRendered = tier;
      this.lastRugKey = rugKey;
      this.buildGround();
    }

    const showBranches = !this.heroMode && (tier >= 4 || (this.snapshot.branches?.length ?? 0) > 0);
    this.camera.setEmpireMode(showBranches);

    const glowSpots: Array<{ x: number; y: number; radius: number; color: number; baseAlpha: number; phase: number }> = [];

    this.placeShopBuilding(tier, glowSpots);
    this.placeDecorTrees();
    this.placePantryVault();
    if (showBranches) {
      this.placeAdjacentBranches(tier, glowSpots);
    }

    const unlockedHandis = this.heroMode ? 4 : Math.min(6, 1 + this.getEquipLevel('handi_slots'));
    HANDI_COORDS.forEach((coord, slot) => {
      if (slot < 6 && slot >= unlockedHandis) {
        this.placeLockedSlot(coord.gx, coord.gy);
        return;
      }
      const job = this.snapshot.jobs.find((j) => j.station_slot === slot);
      this.placeCookingStation(slot, coord.gx, coord.gy, job, glowSpots);
    });

    const unlockedPlots = this.heroMode ? 4 : Math.min(6, 2 + this.getEquipLevel('farm_planters'));
    FARM_COORDS.forEach((coord, idx) => {
      const plot = this.snapshot.plots.find((p) => p.plot_index === idx);
      this.placeFarmPlot(idx, coord.gx, coord.gy, plot, idx < unlockedPlots);
    });

    const diningSlots = this.heroMode ? 3 : Math.min(6, 2 + this.getEquipLevel('dining_tables'));
    ORDER_TABLE_COORDS.slice(0, 5).forEach((coord, slot) => {
      if (slot >= diningSlots) return;
      const order = this.snapshot.orders.find((o) => o.table_slot === slot);
      this.placeDiningTable(coord.gx, coord.gy, order);
    });

    const takeawayOrder = this.snapshot.orders.find((o) => o.table_slot === 5 || o.order_type === 'takeaway');
    this.placeDeliveryBay(9.5, 5.2, takeawayOrder, glowSpots);

    this.syncChefAvatars();
    this.lighting.setGlowSpots(glowSpots);
  }

  private addShadow(x: number, y: number, rx: number, ry: number, alpha = 0.2): void {
    const sh = new Graphics();
    sh.ellipse(x, y, rx, ry).fill({ color: 0x2b1b12, alpha });
    this.shadowLayer.addChild(sh);
  }

  private placeShopBuilding(
    tier: number,
    glowSpots: Array<{ x: number; y: number; radius: number; color: number; baseAlpha: number; phase: number }>
  ): void {
    const gx = 5.4;
    const gy = 1.65;
    const p = gridToScreen(gx, gy);
    const wrap = new Container();
    wrap.position.set(p.x, p.y);
    wrap.zIndex = depthSortKey(gx, gy, 30);

    const spriteKey =
      tier >= 5
        ? 'shop_tier5_palace'
        : tier >= 3
        ? 'shop_tier3_courtyard'
        : 'shop_tier1_cart';
    const tex = getLoadedTexture(spriteKey) ?? getLoadedTexture('shop_tier3_courtyard') ?? getLoadedTexture('shop_tier1_cart');

    if (tex) {
      const sp = new Sprite(tex);
      const targetH = tier >= 8 ? 388 : tier >= 5 ? 360 : tier >= 3 ? 320 : 255;
      const scale = targetH / tex.height;
      sp.scale.set(scale);
      sp.anchor.set(0.5, 0.88);
      const awningPreset = DECOR_PRESETS.awning.find((a) => a.key === (this.snapshot.shop?.decor?.awning ?? 'saffron'));
      if (awningPreset) sp.tint = awningPreset.tint;
      wrap.addChild(sp);
      this.addShadow(p.x, p.y + 8, targetH * 0.44, targetH * 0.16, 0.24);
    }

    if (!this.heroMode) {
      wrap.eventMode = 'static';
      wrap.cursor = 'pointer';
      wrap.on('pointertap', () => {
        if (this.shouldIgnoreTap()) return;
        this.callbacks.onSelectUpgrades();
      });
    }

    const lanternPreset = DECOR_PRESETS.lantern.find((l) => l.key === (this.snapshot.shop?.decor?.lantern ?? 'gold')) ?? DECOR_PRESETS.lantern[0];
    this.depthLayer.addChild(wrap);
    glowSpots.push(
      { x: p.x - 42, y: p.y - 78, radius: 90, color: lanternPreset.colorNum, baseAlpha: 0.48, phase: 0.3 },
      { x: p.x + 48, y: p.y - 72, radius: 90, color: lanternPreset.colorNum, baseAlpha: 0.45, phase: 1.8 }
    );
  }

  private placeAdjacentBranches(
    parentTier: number,
    glowSpots: Array<{ x: number; y: number; radius: number; color: number; baseAlpha: number; phase: number }>
  ): void {
    // Connecting ornate Deccan archway gate between main shop & adjacent East Plaza
    const archPos = gridToScreen(11.6, 4.6);
    const archTex = getLoadedTexture('prop_archway_gate');
    if (archTex) {
      const aw = new Container();
      aw.position.set(archPos.x, archPos.y);
      aw.zIndex = depthSortKey(11.6, 4.6, 20);
      const sp = new Sprite(archTex);
      sp.scale.set(175 / archTex.height);
      sp.anchor.set(0.5, 0.85);
      aw.addChild(sp);
      this.depthLayer.addChild(aw);
      glowSpots.push({ x: archPos.x, y: archPos.y - 68, radius: 75, color: 0xf6bc46, baseAlpha: 0.42, phase: 1.1 });
    }

    const branches = this.snapshot.branches ?? [];
    for (const def of BRANCH_SLOTS) {
      const branch = branches.find((b) => b.branch_slot === def.slot);
      const unlocked = parentTier >= def.minTier;
      const p = gridToScreen(def.gx, def.gy);
      const wrap = new Container();
      wrap.position.set(p.x, p.y);
      wrap.zIndex = depthSortKey(def.gx, def.gy, 22);

      if (branch) {
        const bKey = branch.tier >= 5 ? 'shop_tier5_palace' : branch.tier >= 3 ? 'shop_tier3_courtyard' : 'shop_tier1_cart';
        const bTex = getLoadedTexture(bKey) ?? getLoadedTexture('shop_tier3_courtyard');
        if (bTex) {
          const sp = new Sprite(bTex);
          sp.scale.set(220 / bTex.height);
          sp.anchor.set(0.5, 0.88);
          wrap.addChild(sp);
        }
        const badge = new Container();
        badge.position.set(0, -165);
        const bg = new Graphics();
        bg.roundRect(-84, -22, 168, 40, 12)
          .fill({ color: 0x2b1b12, alpha: 0.92 })
          .stroke({ color: 0xf6bc46, width: 2 });
        const title = new Text({
          text: `${EMBLEM_META[branch.emblem]?.emoji ?? '👑'} ${branch.name.slice(0, 16)}`,
          style: new TextStyle({
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: 12,
            fontWeight: '800',
            fill: 0xffe27a,
          }),
        });
        title.anchor.set(0.5, 0.5);
        title.y = -6;
        const sub = new Text({
          text: `T${branch.tier} · ${branch.plates_served}p · ${branch.handover_status === 'handed_over' ? 'Handed Over' : 'Visit / Handover'}`,
          style: new TextStyle({
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: 9,
            fontWeight: '700',
            fill: 0xfbf3e4,
          }),
        });
        sub.anchor.set(0.5, 0.5);
        sub.y = 9;
        badge.addChild(bg, title, sub);
        wrap.addChild(badge);
        glowSpots.push({ x: p.x, y: p.y - 60, radius: 95, color: 0xf6bc46, baseAlpha: 0.42, phase: def.slot * 1.2 });
      } else {
        const plotTex = getLoadedTexture('prop_sister_plot');
        if (plotTex) {
          const sp = new Sprite(plotTex);
          sp.scale.set(220 / plotTex.width);
          sp.anchor.set(0.5, 0.65);
          sp.alpha = unlocked ? 1 : 0.55;
          wrap.addChild(sp);
        }
        const b = this.makeCircleBadge(unlocked ? '+ Branch' : `🔒 T${def.minTier}`, unlocked ? 0x225a45 : 0x4e2f1e, unlocked ? 26 : 20);
        b.position.set(0, -48);
        wrap.addChild(b);
      }

      wrap.eventMode = 'static';
      wrap.cursor = 'pointer';
      wrap.on('pointertap', () => {
        if (this.shouldIgnoreTap()) return;
        this.callbacks.onSelectBranch?.(def.slot);
      });
      this.depthLayer.addChild(wrap);
    }
  }

  private placeDecorTrees(): void {
    const spots = [
      { gx: 0.9, gy: 1.7, s: 124 },
      { gx: 10.6, gy: 1.5, s: 132 },
      { gx: 1.0, gy: 5.5, s: 112 },
      { gx: 10.6, gy: 9.1, s: 118 },
    ];
    const tex = getLoadedTexture('prop_bougainvillea_tree');
    for (const s of spots) {
      const p = gridToScreen(s.gx, s.gy);
      const wrap = new Container();
      wrap.position.set(p.x, p.y);
      wrap.zIndex = depthSortKey(s.gx, s.gy, 10);
      if (tex) {
        const sp = new Sprite(tex);
        sp.scale.set(s.s / tex.height);
        sp.anchor.set(0.5, 0.9);
        wrap.addChild(sp);
      }
      this.addShadow(p.x, p.y + 4, 30, 12, 0.2);
      this.depthLayer.addChild(wrap);
    }
  }

  private placePantryVault(): void {
    const gx = 1.9;
    const gy = 3.9;
    const p = gridToScreen(gx, gy);
    const wrap = new Container();
    wrap.position.set(p.x, p.y);
    wrap.zIndex = depthSortKey(gx, gy, 15);

    const tex = getLoadedTexture('prop_pantry_rack');
    if (tex) {
      const sp = new Sprite(tex);
      sp.scale.set(148 / tex.height);
      sp.anchor.set(0.5, 0.86);
      wrap.addChild(sp);
    }

    if (!this.heroMode) {
      wrap.eventMode = 'static';
      wrap.cursor = 'pointer';
      wrap.on('pointertap', () => {
        if (this.shouldIgnoreTap()) return;
        this.callbacks.onSelectPantry();
      });
    }
    this.addShadow(p.x, p.y + 6, 54, 20, 0.22);
    this.depthLayer.addChild(wrap);
  }

  private placeLockedSlot(gx: number, gy: number): void {
    const p = gridToScreen(gx, gy);
    const wrap = new Container();
    wrap.position.set(p.x, p.y);
    wrap.zIndex = depthSortKey(gx, gy, 5);
    const g = new Graphics();
    g.ellipse(0, -4, 30, 15).fill({ color: 0x4e2f1e, alpha: 0.2 }).stroke({ color: 0xc59643, width: 1.5, alpha: 0.45 });
    wrap.addChild(g);
    if (!this.heroMode) {
      const badge = this.makeCircleBadge('🔒', 0x4e2f1e, 14);
      badge.position.set(0, -14);
      wrap.addChild(badge);
      wrap.eventMode = 'static';
      wrap.cursor = 'pointer';
      wrap.on('pointertap', () => {
        if (this.shouldIgnoreTap()) return;
        this.callbacks.onSelectUpgrades();
      });
    }
    this.depthLayer.addChild(wrap);
  }

  private placeCookingStation(
    slot: number,
    gx: number,
    gy: number,
    job: CookingJob | undefined,
    glowSpots: Array<{ x: number; y: number; radius: number; color: number; baseAlpha: number; phase: number }>
  ): void {
    const p = gridToScreen(gx, gy);
    const wrap = new Container();
    wrap.position.set(p.x, p.y);
    wrap.zIndex = depthSortKey(gx, gy, 18);

    // Subtle friend claim ring under station if a crewmate is working near it!
    const claimingChef = this.snapshot.onlineChefs.find((c) => c.claimSlot === slot);
    if (claimingChef && !this.heroMode) {
      const claimRing = new Graphics();
      claimRing.ellipse(0, 0, 44, 22).stroke({ color: ROLE_INFO[claimingChef.role].apronHex, width: 3, alpha: 0.85 });
      wrap.addChild(claimRing);
    }

    const isChai = slot === 6;
    const isDessert = slot === 7;
    const tex = isChai
      ? getLoadedTexture('station_chai_samovar')
      : getLoadedTexture('station_bhatti_handi');

    if (tex) {
      const sp = new Sprite(tex);
      sp.scale.set((isChai ? 108 : isDessert ? 84 : 102) / tex.height);
      sp.anchor.set(0.5, 0.83);
      if (isDessert) sp.tint = 0xffe4ad; // Warm golden brass sweet-deg tint (no flat vector box!)
      wrap.addChild(sp);
    }

    let active = false;
    let ready = false;
    let arcGfx: Graphics | undefined;
    let labelText: Text | undefined;

    if (!this.heroMode) {
      if (!job) {
        const b = this.makeCircleBadge(isChai ? '🫖' : isDessert ? '🍮' : '+', 0x4e2f1e, 15);
        b.position.set(0, -82);
        wrap.addChild(b);
      } else if (job.stage === 'seal_needed') {
        const emoji = RECIPE_EMOJI[job.recipe_key] ?? '🍲';
        const b = this.makeCircleBadge(`${emoji}🫓`, 0xc75d3b, 20);
        b.position.set(0, -86);
        wrap.addChild(b);
      } else if (job.stage === 'dum') {
        const emoji = RECIPE_EMOJI[job.recipe_key] ?? '🍲';
        const secs = job.completes_at ? Math.max(0, Math.ceil((new Date(job.completes_at).getTime() - Date.now()) / 1000)) : 0;
        const ringWrap = new Container();
        ringWrap.position.set(0, -88);
        const bg = new Graphics();
        bg.circle(0, 0, 22).fill({ color: 0x2b1b12, alpha: 0.92 }).stroke({ color: 0x5c3c28, width: 3 });
        arcGfx = new Graphics();
        labelText = new Text({
          text: secs <= 0 ? `${emoji}✓` : `${emoji}\n${secs}s`,
          style: new TextStyle({
            fontFamily: 'Plus Jakarta Sans, sans-serif',
            fontSize: 10,
            lineHeight: 11,
            align: 'center',
            fontWeight: '800',
            fill: 0xfbf3e4,
          }),
        });
        labelText.anchor.set(0.5);
        ringWrap.addChild(bg, arcGfx, labelText);
        wrap.addChild(ringWrap);
        active = secs > 0;
        ready = secs <= 0;
      } else if (job.stage === 'ready') {
        const emoji = RECIPE_EMOJI[job.recipe_key] ?? '🍲';
        const b = this.makeCircleBadge(`${emoji}${job.portions_left}`, 0x225a45, 21);
        b.position.set(0, -88);
        wrap.addChild(b);
        ready = true;
      } else if (job.stage === 'burnt') {
        const b = this.makeCircleBadge('✕', 0x7f1d1d, 16);
        b.position.set(0, -84);
        wrap.addChild(b);
      }
    }

    if (active || ready) {
      glowSpots.push({ x: p.x, y: p.y - 24, radius: ready ? 90 : 75, color: ready ? 0xf6bc46 : 0xff7020, baseAlpha: 0.58, phase: slot * 1.1 });
    }

    this.stationNodes.push({ slot, x: p.x, y: p.y - 46, active, ready, arcGfx, labelText });
    this.addShadow(p.x, p.y + 4, 34, 14, 0.24);

    if (!this.heroMode) {
      wrap.eventMode = 'static';
      wrap.cursor = 'pointer';
      wrap.on('pointertap', (e) => {
        if (this.shouldIgnoreTap()) return;
        this.callbacks.onSelectHandiSlot(slot, e.global.x, e.global.y);
      });
    }
    this.depthLayer.addChild(wrap);
  }

  private placeFarmPlot(idx: number, gx: number, gy: number, plot: FarmPlot | undefined, unlocked: boolean): void {
    const p = gridToScreen(gx, gy);
    const wrap = new Container();
    wrap.position.set(p.x, p.y);
    wrap.zIndex = depthSortKey(gx, gy, 8);

    const tex = getLoadedTexture('prop_farm_bed');
    const now = Date.now();
    const hasCrop = unlocked && plot?.crop_key;
    const isReady = hasCrop && plot?.completes_at ? new Date(plot.completes_at).getTime() <= now : false;

    if (tex) {
      const sp = new Sprite(tex);
      sp.scale.set(110 / tex.height);
      sp.anchor.set(0.5, 0.72);
      sp.alpha = unlocked ? (hasCrop ? 1 : 0.72) : 0.35;
      if (hasCrop && !isReady) sp.tint = 0xdbe7d5;
      wrap.addChild(sp);
    }

    if (unlocked && !this.heroMode) {
      if (!hasCrop) {
        const b = this.makeCircleBadge('+', 0x4e2f1e, 13);
        b.position.set(0, -34);
        wrap.addChild(b);
      } else if (isReady) {
        const b = this.makeCircleBadge('✨', 0x225a45, 16);
        b.position.set(0, -38);
        wrap.addChild(b);
      }
      wrap.eventMode = 'static';
      wrap.cursor = 'pointer';
      wrap.on('pointertap', (e) => {
        if (this.shouldIgnoreTap()) return;
        this.callbacks.onSelectFarm(idx, e.global.x, e.global.y);
      });
    }

    this.depthLayer.addChild(wrap);
  }

  private placeDiningTable(gx: number, gy: number, order: CustomerOrder | undefined): void {
    const p = gridToScreen(gx, gy);
    const wrap = new Container();
    wrap.position.set(p.x, p.y);
    wrap.zIndex = depthSortKey(gx, gy, 16);

    const tableTex = getLoadedTexture('prop_dining_table');
    if (tableTex) {
      const tsp = new Sprite(tableTex);
      tsp.scale.set(108 / tableTex.height);
      tsp.anchor.set(0.5, 0.72);
      wrap.addChild(tsp);
    }

    if (order) {
      const custTex = getLoadedTexture('char_customer_sprite');
      if (custTex) {
        const csp = new Sprite(custTex);
        csp.scale.set(78 / custTex.height);
        csp.anchor.set(0.5, 0.92);
        csp.position.set(-28, -4);
        const arch = ARCHETYPE_META[order.customer_archetype];
        if (order.customer_archetype === 'nizam_vip') csp.tint = 0xffe9b5;
        else if (order.customer_archetype === 'critic') csp.tint = 0xf2d9ff;
        else if (order.customer_archetype === 'foodie') csp.tint = 0xffe0d6;
        wrap.addChild(csp);

        if (!this.heroMode) {
          const dishKey = order.items[0]?.recipe_key ?? 'chicken_dum';
          const badge = this.makeCircleBadge(RECIPE_EMOJI[dishKey] ?? '🍲', arch.colorHex, 16);
          badge.position.set(-28, -88);
          wrap.addChild(badge);
        }
      }

      if (!this.heroMode) {
        wrap.eventMode = 'static';
        wrap.cursor = 'pointer';
        wrap.on('pointertap', () => {
          if (this.shouldIgnoreTap()) return;
          this.callbacks.onSelectOrder(order);
        });
      }
    }

    this.addShadow(p.x, p.y + 6, 44, 18, 0.2);
    this.depthLayer.addChild(wrap);
  }

  private placeDeliveryBay(
    gx: number,
    gy: number,
    takeaway: CustomerOrder | undefined,
    glowSpots: Array<{ x: number; y: number; radius: number; color: number; baseAlpha: number; phase: number }>
  ): void {
    const p = gridToScreen(gx, gy);
    const wrap = new Container();
    wrap.position.set(p.x, p.y);
    wrap.zIndex = depthSortKey(gx, gy, 15);

    const scooter = new Container();
    const scooterTex = getLoadedTexture('station_scooter_bay');
    if (scooterTex) {
      const sp = new Sprite(scooterTex);
      sp.scale.set(112 / scooterTex.height);
      sp.anchor.set(0.5, 0.85);
      scooter.addChild(sp);
    }
    wrap.addChild(scooter);
    this.scooterSprite = scooter;

    if (!this.heroMode && takeaway) {
      const b = this.makeCircleBadge('🛵', 0xc75d3b, 17);
      b.position.set(0, -96);
      wrap.addChild(b);
      wrap.eventMode = 'static';
      wrap.cursor = 'pointer';
      wrap.on('pointertap', () => {
        if (this.shouldIgnoreTap()) return;
        this.callbacks.onSelectOrder(takeaway);
      });
    } else if (!this.heroMode) {
      wrap.eventMode = 'static';
      wrap.cursor = 'pointer';
      wrap.on('pointertap', () => {
        if (this.shouldIgnoreTap()) return;
        this.callbacks.onSelectDelivery();
      });
    }

    this.addShadow(p.x, p.y + 8, 48, 18, 0.22);
    this.depthLayer.addChild(wrap);
    glowSpots.push({ x: p.x, y: p.y - 34, radius: 70, color: 0xf6bc46, baseAlpha: 0.35, phase: 2.5 });
  }

  private syncChefAvatars(): void {
    const activeIds = new Set<string>();
    const chefs: PresenceChef[] = this.heroMode
      ? [
          { playerId: 'demo1', displayName: 'Kabir', avatarVariant: 1, role: 'owner', gx: 4.8, gy: 4.6 },
          { playerId: 'demo2', displayName: 'Zoya', avatarVariant: 2, role: 'dum_master', gx: 6.4, gy: 5.5 },
        ]
      : this.snapshot.onlineChefs;

    for (const chef of chefs) {
      activeIds.add(chef.playerId);
      let vis = this.chefVisuals.get(chef.playerId);
      if (!vis) {
        vis = this.createChefVisual(chef.displayName, ROLE_INFO[chef.role].apronHex, chef.gx, chef.gy);
        this.chefVisuals.set(chef.playerId, vis);
      }
      if (vis.container.parent !== this.depthLayer) {
        this.depthLayer.addChild(vis.container);
      }
      vis.targetGx = chef.gx;
      vis.targetGy = chef.gy;

      if (chef.carrying) {
        vis.carryText.text = chef.carrying;
        vis.carryWrap.visible = true;
      } else {
        vis.carryWrap.visible = false;
      }

      if (chef.emote && chef.emoteAt && Date.now() - chef.emoteAt < 5000) {
        vis.emoteText.text = chef.emote;
        vis.emoteWrap.visible = true;
      } else {
        vis.emoteWrap.visible = false;
      }
    }

    for (const [id, vis] of this.chefVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.depthLayer.removeChild(vis.container);
        vis.container.destroy({ children: true });
        this.chefVisuals.delete(id);
      }
    }

    const chotuActive =
      !this.heroMode &&
      ((this.snapshot.shop?.chotu_perm_level ?? 0) >= 1 ||
        Boolean(this.snapshot.shop?.chotu_until && new Date(this.snapshot.shop.chotu_until).getTime() > Date.now()));
    if (chotuActive) {
      if (!this.chotuVisual) {
        this.chotuVisual = this.createChefVisual('Chotu', 0x8e6522, 5.2, 4.2);
      }
      if (this.chotuVisual.container.parent !== this.depthLayer) {
        this.depthLayer.addChild(this.chotuVisual.container);
      }
    } else if (this.chotuVisual) {
      this.depthLayer.removeChild(this.chotuVisual.container);
      this.chotuVisual.container.destroy({ children: true });
      this.chotuVisual = null;
    }
  }

  private createChefVisual(name: string, roleColor: number, gx: number, gy: number): ChefVisual {
    const container = new Container();
    const ring = new Graphics();
    ring.ellipse(0, 2, 22, 10).fill({ color: 0x2b1b12, alpha: 0.22 }).stroke({ color: roleColor, width: 2.5, alpha: 0.9 });
    container.addChild(ring);

    const body = new Container();
    const spriteWrap = new Container();
    const chefTex = getLoadedTexture('char_chef_sprite');
    if (chefTex) {
      const sp = new Sprite(chefTex);
      sp.scale.set(92 / chefTex.height);
      sp.anchor.set(0.5, 0.93);
      spriteWrap.addChild(sp);
    }
    body.addChild(spriteWrap);
    container.addChild(body);

    if (!this.heroMode) {
      const tag = new Text({
        text: name,
        style: new TextStyle({
          fontFamily: 'Plus Jakarta Sans, sans-serif',
          fontSize: 10,
          fontWeight: '800',
          fill: 0xfbf3e4,
          stroke: { color: 0x2b1b12, width: 3 },
        }),
      });
      tag.anchor.set(0.5);
      tag.position.set(0, 18);
      container.addChild(tag);
    }

    const carryWrap = new Container();
    carryWrap.position.set(0, -104);
    carryWrap.visible = false;
    const carryText = new Text({ text: '', style: new TextStyle({ fontSize: 18 }) });
    carryText.anchor.set(0.5);
    carryWrap.addChild(carryText);
    container.addChild(carryWrap);

    const emoteWrap = new Container();
    emoteWrap.position.set(0, -112);
    emoteWrap.visible = false;
    const ebg = new Graphics();
    ebg.roundRect(-58, -14, 116, 26, 13).fill({ color: 0xfbf3e4 }).stroke({ color: 0xe89b25, width: 2 });
    const emoteText = new Text({
      text: '',
      style: new TextStyle({ fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 10.5, fontWeight: '700', fill: 0x2b1b12 }),
    });
    emoteText.anchor.set(0.5);
    emoteWrap.addChild(ebg, emoteText);
    container.addChild(emoteWrap);

    const p = gridToScreen(gx, gy);
    container.position.set(p.x, p.y);
    container.zIndex = depthSortKey(gx, gy, 24);
    return {
      container,
      body,
      spriteWrap,
      ring,
      carryWrap,
      carryText,
      emoteWrap,
      emoteText,
      gx,
      gy,
      targetGx: gx,
      targetGy: gy,
      color: roleColor,
      phase: Math.random() * 6,
      dustTimer: 0,
    };
  }

  private makeCircleBadge(label: string, bgColor: number, radius = 16): Container {
    const c = new Container();
    const g = new Graphics();
    g.circle(0, 0, radius)
      .fill({ color: bgColor, alpha: 0.94 })
      .stroke({ color: 0xf6bc46, width: 2 });
    const t = new Text({
      text: label,
      style: new TextStyle({
        fontFamily: 'Plus Jakarta Sans, sans-serif',
        fontSize: radius >= 16 ? 13 : 11,
        fontWeight: '800',
        fill: 0xfbf3e4,
      }),
    });
    t.anchor.set(0.5);
    c.addChild(g, t);
    return c;
  }

  private tick(dt: number): void {
    this.elapsed += dt;
    if (this.rebuildPending) {
      this.rebuildPending = false;
      this.rebuildWorld();
    }

    if (this.heroMode) {
      const center = gridToScreen(5.5 + Math.sin(this.elapsed * 0.22) * 0.55, 5.1 + Math.cos(this.elapsed * 0.16) * 0.3);
      this.camera.focusOnWorld(center.x, center.y - 30);
    }

    this.camera.update(dt);

    // Draw soft dashed brass target walk-lines for moving co-op crewmates!
    this.walkLineLayer.removeChildren().forEach((c) => c.destroy());
    for (const vis of this.chefVisuals.values()) {
      const dx = vis.targetGx - vis.gx;
      const dy = vis.targetGy - vis.gy;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.08) {
        const speed = 2.8;
        vis.gx += (dx / dist) * Math.min(dist, speed * dt);
        vis.gy += (dy / dist) * Math.min(dist, speed * dt);
        vis.body.y = -Math.abs(Math.sin(this.elapsed * 12 + vis.phase)) * 7;
        vis.spriteWrap.scale.x = dx - dy < 0 ? 1 : -1;

        // Soft walk target line
        const from = gridToScreen(vis.gx, vis.gy);
        const to = gridToScreen(vis.targetGx, vis.targetGy);
        const line = new Graphics();
        line.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: vis.color, width: 2.5, alpha: 0.45 });
        line.circle(to.x, to.y, 6).stroke({ color: vis.color, width: 2, alpha: 0.55 });
        this.walkLineLayer.addChild(line);

        // Subtle footstep dust puff
        vis.dustTimer += dt;
        if (vis.dustTimer > 0.18) {
          vis.dustTimer = 0;
          this.particles.spawnSteam(from.x, from.y, 1, false);
        }
      } else {
        vis.body.y = Math.sin(this.elapsed * 2.4 + vis.phase) * 1.5;
      }
      const p = gridToScreen(vis.gx, vis.gy);
      vis.container.position.set(p.x, p.y);
      vis.container.zIndex = depthSortKey(vis.gx, vis.gy, 24);
    }

    if (this.chotuVisual) {
      const idx = Math.floor(this.elapsed / 3.2) % 3;
      const c = HANDI_COORDS[idx];
      this.chotuVisual.targetGx = c.gx;
      this.chotuVisual.targetGy = c.gy + 0.6;
      const dx = this.chotuVisual.targetGx - this.chotuVisual.gx;
      const dy = this.chotuVisual.targetGy - this.chotuVisual.gy;
      this.chotuVisual.gx += dx * dt * 2.2;
      this.chotuVisual.gy += dy * dt * 2.2;
      this.chotuVisual.body.y = -Math.abs(Math.sin(this.elapsed * 8)) * 4;
      const cp = gridToScreen(this.chotuVisual.gx, this.chotuVisual.gy);
      this.chotuVisual.container.position.set(cp.x, cp.y);
      this.chotuVisual.container.zIndex = depthSortKey(this.chotuVisual.gx, this.chotuVisual.gy, 24);
    }

    if (this.scooterSprite && this.scooterPhase > 0) {
      this.scooterPhase = Math.max(0, this.scooterPhase - dt * 0.65);
      const wave = Math.sin((1 - this.scooterPhase) * Math.PI);
      this.scooterSprite.x = wave * 110;
      this.scooterSprite.y = wave * 55;
    }

    // Live radial arc countdown rings on active dum handis!
    this.ringTickTimer += dt;
    if (!this.heroMode && this.ringTickTimer >= 0.25) {
      this.ringTickTimer = 0;
      const nowMs = Date.now();
      for (const st of this.stationNodes) {
        if (!st.arcGfx || !st.labelText) continue;
        const job = this.snapshot.jobs.find((j) => j.station_slot === st.slot);
        if (job?.stage === 'dum' && job.completes_at) {
          const endMs = new Date(job.completes_at).getTime();
          const startMs = new Date(job.started_at).getTime();
          const total = Math.max(1000, endMs - startMs);
          const left = Math.max(0, endMs - nowMs);
          const pct = Math.min(1, Math.max(0, 1 - left / total));
          const secs = Math.ceil(left / 1000);
          const emoji = RECIPE_EMOJI[job.recipe_key] ?? '🍲';
          st.labelText.text = secs <= 0 ? `${emoji}✓` : `${emoji}\n${secs}s`;
          st.arcGfx.clear();
          st.arcGfx
            .arc(0, 0, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct)
            .stroke({ color: secs <= 0 ? 0x4ade80 : 0xf6bc46, width: 3.5 });
          st.ready = secs <= 0;
          st.active = secs > 0;
        }
      }
    }

    this.steamTimer += dt;
    if (this.steamTimer > 0.45) {
      this.steamTimer = 0;
      for (const st of this.stationNodes) {
        if (st.active || st.ready || this.heroMode) {
          this.particles.spawnSteam(st.x, st.y, st.ready ? 2 : 1, st.ready);
        }
      }
    }

    const isRush = Boolean(
      this.snapshot.shop?.active_rush_until && new Date(this.snapshot.shop.active_rush_until).getTime() > Date.now()
    );
    const festTheme = this.snapshot.festival?.theme_key;
    this.particles.update(dt, festTheme === 'monsoon');
    this.lighting.update(dt, {
      isRush,
      festivalTheme: festTheme,
      viewW: this.app.screen.width,
      viewH: this.app.screen.height,
    });
  }
}

function heroModeZoom(w: number, hero: boolean): number {
  if (hero) return w < 640 ? 0.56 : 0.78;
  return w < 640 ? 0.65 : w < 1024 ? 0.8 : 0.96;
}
