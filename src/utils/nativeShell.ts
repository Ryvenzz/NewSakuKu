import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { App as CapApp } from '@capacitor/app';

export function syncNativeStatusBar(isDark: boolean): void {
  // Sync dynamic web theme-color meta tag
  if (typeof document !== 'undefined') {
    const color = isDark ? '#16201A' : '#F7F9F5';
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
    void StatusBar.setOverlaysWebView({ overlay: false });
    void StatusBar.setBackgroundColor({ color: isDark ? '#16201A' : '#F7F9F5' });
    // Style.Dark = light icons on dark background; Style.Light = dark icons on light background
    void StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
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
