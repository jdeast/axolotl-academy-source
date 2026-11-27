import type { CapacitorConfig } from '@capacitor/cli';

// Android wrapper (X-01). The APK is a shell: it loads the deployed web app from GitHub Pages and adds what Chrome
// cannot do, chiefly the tablet's own speech engine (src/platform/nativeSpeech.ts). So every `npm run deploy` reaches
// the app by itself: the service worker fetches the new version and switches while no module is open, and keeps it
// for offline use. A new APK is needed only when the native side changes (plugins, MainActivity, icons).
// The first launch needs internet; until then the bundled offline.html is shown.
const config: CapacitorConfig = {
  appId: 'app.axolotlacademy.family',
  appName: 'Axolotl Academy',
  webDir: 'dist',
  server: {
    url: 'https://jdeast.github.io/axolotl-academy-app/',
    errorPath: 'offline.html',
  },
  android: { backgroundColor: '#1b3a5c' },
};

export default config;
