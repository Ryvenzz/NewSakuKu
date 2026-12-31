import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';

const AUTH_CALLBACK_PREFIX = 'com.ryvenzz.sakuku://auth-callback';

export function syncNativeSafeAreaInsets(): void {
  if (typeof document === 'undefined' || Capacitor.getPlatform() !== 'android') return;
  try {
    void StatusBar.getInfo().then((info) => {
      if (info && info.visible && typeof info.height === 'number' && info.height > 0) {
        const safeTop = Math.min(Math.ceil(info.height) + 2, 72);
        document.documentElement.style.setProperty('--native-status-bar-height', `${safeTop}px`);
      }
    }).catch(() => {
      /* ignore StatusBar.getInfo errors on unsupported devices */
    });
  } catch {
    /* ignore status bar plugin errors on unsupported devices */
  }
}

export function syncNativeStatusBar(isDark: boolean): void {
  // Sync dynamic web theme-color meta tag
  if (typeof document !== 'undefined') {
    const color = isDark ? '#1C2320' : '#F7F9F5';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = color;
  }

  if (!Capacitor.isNativePlatform()) return;
  try {
    void StatusBar.setBackgroundColor({ color: isDark ? '#1C2320' : '#F7F9F5' });
    // Style.Dark = light icons on dark background; Style.Light = dark icons on light background
    void StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    syncNativeSafeAreaInsets();
  } catch {
    /* ignore status bar plugin errors on unsupported devices */
  }
}

export function registerAndroidBackHandler(onBack: () => boolean): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let removed = false;
  let cleanup: (() => void) | null = null;

  void CapApp.addListener('backButton', () => {
    const handled = onBack();
    if (!handled) {
      void CapApp.exitApp();
    }
  }).then((handle) => {
    if (removed) {
      void handle.remove();
    } else {
      cleanup = () => {
        void handle.remove();
      };
    }
  });

  return () => {
    removed = true;
    cleanup?.();
  };
}

export async function openExternalAuthUrl(url: string): Promise<void> {
  await Browser.open({ url, presentationStyle: 'popover' });
}

export async function closeExternalBrowser(): Promise<void> {
  try {
    await Browser.close();
  } catch {
    /* ignore when browser is already closed */
  }
}

export function registerNativeAuthCallback(onCallbackUrl: (url: string) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  let removed = false;
  let lastHandledUrl = '';
  let cleanup: (() => void) | null = null;

  const dispatchIfAuthCallback = (url?: string | null) => {
    if (!url || !url.startsWith(AUTH_CALLBACK_PREFIX) || url === lastHandledUrl) return;
    lastHandledUrl = url;
    onCallbackUrl(url);
  };

  void CapApp.addListener('appUrlOpen', ({ url }) => {
    dispatchIfAuthCallback(url);
  }).then((handle) => {
    if (removed) {
      void handle.remove();
    } else {
      cleanup = () => {
        void handle.remove();
      };
    }
  });

  void CapApp.getLaunchUrl().then((launch) => {
    if (!removed) dispatchIfAuthCallback(launch?.url);
  });

  return () => {
    removed = true;
    cleanup?.();
  };
}
