export type ExitResult = 'desktop' | 'capacitor' | 'fullscreen' | 'browser';

export interface KidDesktopBridge {
  isDesktop?: boolean;
  quitApp?: () => Promise<void>;
  recognize?: (pcm: Int16Array) => Promise<string>;
  isAsrReady?: () => Promise<boolean>;
}

interface CapacitorAppPlugin {
  exitApp?: () => Promise<void>;
  addListener?: (
    eventName: 'backButton',
    listener: () => void
  ) => Promise<{ remove?: () => Promise<void> }> | { remove?: () => void };
}

interface HostWindow {
  kidDesktop?: KidDesktopBridge;
  Capacitor?: {
    Plugins?: {
      App?: CapacitorAppPlugin;
    };
  };
  close?: () => void;
}

/**
 * Exit the current host shell cleanly:
 * Electron desktop (`kidDesktop.quitApp`) -> Capacitor TV (`App.exitApp`) ->
 * browser fullscreen (`document.exitFullscreen`) -> browser fallback (`window.close`).
 */
export async function exitApplication(winOverride?: HostWindow): Promise<ExitResult> {
  const win =
    winOverride ??
    (typeof window !== 'undefined' ? (window as unknown as HostWindow) : undefined);

  if (win?.kidDesktop?.quitApp) {
    await win.kidDesktop.quitApp();
    return 'desktop';
  }

  if (win?.Capacitor?.Plugins?.App?.exitApp) {
    await win.Capacitor.Plugins.App.exitApp();
    return 'capacitor';
  }

  if (typeof document !== 'undefined' && document.fullscreenElement && document.exitFullscreen) {
    try {
      await document.exitFullscreen();
    } catch {
      /* ignore fullscreen exit error */
    }
    return 'fullscreen';
  }

  try {
    win?.close?.();
  } catch {
    /* ignore browser window.close restriction */
  }
  return 'browser';
}

/** Attach Android TV / Capacitor hardware back-button listener when available (no-op otherwise). */
export function registerTvBackButton(onBack: () => void): void {
  if (typeof window === 'undefined') return;
  const appPlugin = (window as unknown as HostWindow).Capacitor?.Plugins?.App;
  if (!appPlugin?.addListener) return;
  try {
    void appPlugin.addListener('backButton', onBack);
  } catch {
    /* ignore */
  }
}
