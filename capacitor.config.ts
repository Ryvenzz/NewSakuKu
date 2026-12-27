import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ryvenzz.sakuku',
  appName: 'SakuKu',
  webDir: 'dist',
  android: {
    backgroundColor: '#EBF1EC',
    allowMixedContent: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
    },
  },
};

export default config;
