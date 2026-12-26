/**
 * Strict 2:1 Isometric projection helpers (single source of truth for rendering & hit-testing)
 */
export const TILE_WIDTH = 128;
export const TILE_HEIGHT = 64;
export const GRID_COLS = 12;
export const GRID_ROWS = 12;

export interface Point2D {
  x: number;
  y: number;
}

export interface GridCoord {
  gx: number;
  gy: number;
}

export function gridToScreen(gx: number, gy: number, elevation = 0): Point2D {
  return {
    x: (gx - gy) * (TILE_WIDTH / 2),
    y: (gx + gy) * (TILE_HEIGHT / 2) - elevation,
  };
}

export function screenToGrid(sx: number, sy: number): GridCoord {
  const halfW = TILE_WIDTH / 2;
  const halfH = TILE_HEIGHT / 2;
  return {
    gx: (sx / halfW + sy / halfH) / 2,
    gy: (sy / halfH - sx / halfW) / 2,
  };
}

export function depthSortKey(gx: number, gy: number, layerOffset = 0): number {
  return Math.round((gx + gy) * 100 + layerOffset);
}

export function clampGrid(gx: number, gy: number): GridCoord {
  return {
    gx: Math.max(0.5, Math.min(GRID_COLS - 0.5, gx)),
    gy: Math.max(0.5, Math.min(GRID_ROWS - 0.5, gy)),
  };
}
