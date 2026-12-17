import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.fieldops.ionic',
  appName: 'FieldOps',
  // Vite's build output. `cap sync` copies it into the native project.
  webDir: 'dist',
  android: {
    // The app is served from https://localhost inside the WebView. The dev API is plain
    // http://10.0.2.2:4000, which the WebView would block as "mixed content".
    // Dev only: a production API is HTTPS, and this should be false.
    allowMixedContent: true,
  },
};

export default config;
