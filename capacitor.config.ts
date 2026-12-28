import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ryvenzz.sakuku',
  appName: 'SakuKu',
  webDir: 'dist',
  server: {
    url: 'https://ryvenzz.github.io/NewSakuKu/',
    cleartext: false,
    errorPath: 'offline.html',
  },
  android: {
    backgroundColor: '#EBF1EC',
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
  },
};

export default config;
