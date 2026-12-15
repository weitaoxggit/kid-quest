import { Assets, Texture } from 'pixi.js';

interface ManifestFile {
  version: number;
  assets: Record<string, string>;
}

const textureCache = new Map<string, Texture>();

function joinUrl(baseUrl: string, rel: string): string {
  const b = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${b}${rel.replace(/^\/+/, '')}`;
}

/** Load every offline v5 texture defined in public/assets/v5/manifest.json. */
export async function loadAllV5Assets(
  baseUrl: string,
  onProgress?: (ratio: number) => void
): Promise<void> {
  const manifestUrl = joinUrl(baseUrl, 'assets/v5/manifest.json');
  const res = await fetch(manifestUrl);
  if (!res.ok) {
    throw new Error(`Failed to load v5 asset manifest (${res.status}): ${manifestUrl}`);
  }
  const manifest = (await res.json()) as ManifestFile;
  const entries = Object.entries(manifest.assets);
  const total = Math.max(1, entries.length);
  let loaded = 0;

  // Load in batches of 8 for fast parallel decoding without stalling UI
  const batchSize = 8;
  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async ([alias, relPath]) => {
        if (textureCache.has(alias)) {
          loaded += 1;
          onProgress?.(loaded / total);
          return;
        }
        const url = joinUrl(baseUrl, relPath);
        const tex = await Assets.load<Texture>(url);
        textureCache.set(alias, tex);
        loaded += 1;
        onProgress?.(loaded / total);
      })
    );
  }
}

export function getTex(alias: string): Texture {
  return textureCache.get(alias) ?? Texture.EMPTY;
}

export function hasTex(alias: string): boolean {
  return textureCache.has(alias);
}
