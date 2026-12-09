export type ExitResult = 'desktop' | 'capacitor' | 'fullscreen' | 'browser';

interface KidDesktopBridge {
  isDesktop?: boolean;
  quitApp?: () => Promise<void>;
}

interface CapacitorGlobal {
  Plugins?: {
    App?: {
      exitApp?: () => Promise<void>;
    };
  };
}

/**
 * Exit the current host shell cleanly: Electron desktop -> Capacitor TV -> browser fullscreen -> fallback.
 */
export async function exitApplication(): Promise<ExitResult> {
  const win = window as unknown as {
    kidDesktop?: KidDesktopBridge;
    Capacitor?: CapacitorGlobal;
  };

  if (win.kidDesktop?.quitApp) {
    await win.kidDesktop.quitApp();
    return 'desktop';
  }

  if (win.Capacitor?.Plugins?.App?.exitApp) {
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

  return 'browser';
}
