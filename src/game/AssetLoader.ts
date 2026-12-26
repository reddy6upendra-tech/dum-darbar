import { Assets, Texture } from 'pixi.js';

export interface AssetManifest {
  sprites: Record<string, string>;
  backdrops: Record<string, string>;
}

const loadedTextures = new Map<string, Texture>();
let manifestCache: AssetManifest | null = null;

export async function loadGameAssets(): Promise<AssetManifest> {
  if (manifestCache) return manifestCache;
  try {
    const res = await fetch('/assets/manifest.json', { cache: 'no-cache' });
    if (!res.ok) {
      manifestCache = { sprites: {}, backdrops: {} };
      return manifestCache;
    }
    manifestCache = (await res.json()) as AssetManifest;

    const entries = [
      ...Object.entries(manifestCache.sprites),
      ...Object.entries(manifestCache.backdrops),
    ];

    await Promise.allSettled(
      entries.map(async ([key, url]) => {
        const tex = await Assets.load<Texture>(url);
        loadedTextures.set(key, tex);
      })
    );
  } catch {
    manifestCache = { sprites: {}, backdrops: {} };
  }
  return manifestCache;
}

export function getLoadedTexture(key: string): Texture | null {
  return loadedTextures.get(key) ?? null;
}

export function resetAssetCache(): void {
  manifestCache = null;
}
