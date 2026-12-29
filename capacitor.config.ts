import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.resetbreathing.app',
  appName: 'Reset Breathing',
  webDir: 'dist',
  backgroundColor: '#050a13',
  android: {
    backgroundColor: '#050a13',
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
