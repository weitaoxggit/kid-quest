import type { QualityMode } from '../core/SaveStore';

export interface QualityConfig {
  tier: 'high' | 'tv';
  dpr: number;
  shadows: boolean;
  particleScale: number;
  cameraFps: number;
  lowPowerCam: boolean;
}

export interface QualityEnv {
  isCapacitor?: boolean;
  width?: number;
  measuredFps?: number;
  devicePixelRatio?: number;
}

/**
 * Resolve rendering and camera-polling quality tier from user override and runtime device signals.
 */
export function resolveQualityProfile(mode: QualityMode, env: QualityEnv = {}): QualityConfig {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent ?? '' : '';
  const hasCapacitor =
    typeof window !== 'undefined' && Boolean((window as unknown as { Capacitor?: unknown }).Capacitor);

  const isCap = env.isCapacitor ?? (hasCapacitor || /Android.*TV|SmartTV|AOSP/i.test(ua));

  const tier: 'high' | 'tv' =
    mode === 'tv'
      ? 'tv'
      : mode === 'high'
        ? 'high'
        : isCap || (env.measuredFps !== undefined && env.measuredFps < 26)
          ? 'tv'
          : 'high';

  if (tier === 'tv') {
    return {
      tier: 'tv',
      dpr: 0.85,
      shadows: false,
      particleScale: 0.4,
      cameraFps: 15,
      lowPowerCam: true,
    };
  }

  const rawDpr = env.devicePixelRatio ?? (typeof window !== 'undefined' ? window.devicePixelRatio : 1);
  return {
    tier: 'high',
    dpr: Math.min(2, Math.max(1, rawDpr || 1)),
    shadows: true,
    particleScale: 1,
    cameraFps: 30,
    lowPowerCam: false,
  };
}
