import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.f7developer.abyssalrig',
  appName: 'Abyssal Rig',
  webDir: 'dist',
  backgroundColor: '#07060C',
  android: {
    allowMixedContent: false,
    backgroundColor: '#07060C',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
    },
  },
};

export default config;
